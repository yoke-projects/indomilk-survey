import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    Box, Typography, Button, TextField, Paper, IconButton, Checkbox,
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
    Chip, CircularProgress, Alert, Grid, InputAdornment, Dialog,
    DialogTitle, DialogContent, DialogActions,
    LinearProgress, Tooltip, Pagination, Collapse, Select, MenuItem, FormControl, Popover
} from '@mui/material';
import {
    Upload, Download, Trash2, Eye, Edit, Save,
    CloudUpload, X, Check, Info, ChevronLeft, ChevronRight,
    Filter, RotateCcw, ChevronDown, ChevronUp,
    Columns3, Search as SearchIcon, Truck, TrendingUp,
    CheckCircle, AlertTriangle, XCircle, DollarSign, Gift
} from 'lucide-react';
import { ref, onValue, push, set, remove, update } from 'firebase/database';
import { db } from '../firebase';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import {
    PO_KIRIM_COLUMNS, buildPOKirimMapping, normalizeHeader,
    calculateAllTotalsKirim, parseTanggal, formatTanggal, getNamaBulan,
    formatCurrency, hitungServiceLevel, getStatusTerkirim,
    EDIT_KIRIM_FIELDS, EDIT_KOMPENSASI_FIELDS
} from '../utils/poKirimColumns';

const ROWS_PER_PAGE = 25;
const STORAGE_KEY = 'indomilk_po_kirim_visible_columns';
const ALL_KEYS = PO_KIRIM_COLUMNS.map(c => c.key);

const EMPTY_FILTER = {
    nomorPO: '', namaSekolah: '', namaKantin: '', area: '',
    namaPersonil: '', statusTerkirim: '', statusKompensasi: '',
    bulan: '', tahun: '', tanggalDari: '', tanggalSampai: ''
};

const getCurrentUser = () => {
    try {
        const saved = localStorage.getItem('indomilk_current_user');
        return saved ? JSON.parse(saved) : null;
    } catch { return null; }
};

const PillButton = ({ icon: Icon, label, badge, onClick, color = 'default', endIcon: EndIcon }) => {
    const colorMap = {
        default: { border: '#d1d5db', color: '#374151', bg: 'white', hover: '#f9fafb' },
        primary: { border: '#3b82f6', color: '#3b82f6', bg: 'rgba(59,130,246,0.04)', hover: 'rgba(59,130,246,0.08)' },
    };
    const c = colorMap[color];
    return (
        <Button onClick={onClick} variant="outlined" size="small"
            startIcon={Icon ? <Icon size={15} /> : null}
            endIcon={EndIcon ? <EndIcon size={14} /> : null}
            sx={{ borderRadius: 999, borderColor: c.border, color: c.color, bgcolor: c.bg, px: 1.5, py: 0.6, fontSize: '0.82rem', fontWeight: 500, '&:hover': { bgcolor: c.hover, borderColor: c.color } }}>
            {label}
            {badge !== undefined && badge > 0 && (
                <Box sx={{ ml: 0.5, minWidth: 18, height: 18, borderRadius: 999, bgcolor: '#3b82f6', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700, px: 0.5 }}>{badge}</Box>
            )}
        </Button>
    );
};

const SortIcon = () => (
    <Box component="svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 4, display: 'inline-block', verticalAlign: 'middle' }}>
        <path d="m7 15 5 5 5-5" /><path d="m7 9 5-5 5 5" />
    </Box>
);

export default function POKirim() {
    const [poOrderData, setPoOrderData] = useState([]);
    const [poKirimData, setPoKirimData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
    const [previewData, setPreviewData] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadError, setUploadError] = useState('');
    const fileInputRef = useRef(null);
    const [detailOpen, setDetailOpen] = useState(false);
    const [selectedRow, setSelectedRow] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [page, setPage] = useState(1);
    const [filterOpen, setFilterOpen] = useState(true);
    const [filterDraft, setFilterDraft] = useState({ ...EMPTY_FILTER });
    const [activeFilter, setActiveFilter] = useState({ ...EMPTY_FILTER });

    // ===== EDIT STATE =====
    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [editLoading, setEditLoading] = useState(false);
    const [editFormData, setEditFormData] = useState({});
    const [editOriginalId, setEditOriginalId] = useState('');
    const [editTab, setEditTab] = useState('pengiriman');
    const [editSelectedFields, setEditSelectedFields] = useState({});
    const [editNotification, setEditNotification] = useState(null);

    const [visibleKeys, setVisibleKeys] = useState(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) { const parsed = JSON.parse(saved); if (Array.isArray(parsed)) return ALL_KEYS.filter(k => parsed.includes(k)); }
        } catch { /* ignore */ }
        return ALL_KEYS;
    });
    const [columnAnchor, setColumnAnchor] = useState(null);
    const [columnSearch, setColumnSearch] = useState('');
    const columnOpen = Boolean(columnAnchor);

    useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(visibleKeys)); } catch { /* ignore */ } }, [visibleKeys]);

    const visibleColumns = useMemo(() => PO_KIRIM_COLUMNS.filter(c => visibleKeys.includes(c.key)), [visibleKeys]);
    const toggleColumn = (key) => setVisibleKeys(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
    const selectAllColumns = () => setVisibleKeys([...ALL_KEYS]);
    const clearAllColumns = () => setVisibleKeys([]);
    const closeColumnPopover = () => { setColumnAnchor(null); setColumnSearch(''); };

    const filteredColumnList = useMemo(() => {
        if (!columnSearch) return PO_KIRIM_COLUMNS;
        const q = columnSearch.toLowerCase();
        return PO_KIRIM_COLUMNS.filter(c => c.label.toLowerCase().includes(q));
    }, [columnSearch]);

    // ===== LOAD DATA =====
    useEffect(() => {
        const unsub1 = onValue(ref(db, 'po_data'), (snap) => {
            const d = snap.val();
            setPoOrderData(d ? Object.keys(d).map(k => ({ id: k, ...d[k] })) : []);
        }, (err) => { console.error(err); });

        const unsub2 = onValue(ref(db, 'po_kirim_data'), (snap) => {
            const d = snap.val();
            setPoKirimData(d ? Object.keys(d).map(k => ({ id: k, ...d[k] })) : []);
            setLoading(false);
        }, (err) => { console.error(err); setError('Gagal memuat PO Kirim.'); setLoading(false); });

        return () => { unsub1(); unsub2(); };
    }, []);

    const poOrderMap = useMemo(() => {
        const map = {};
        poOrderData.forEach(po => {
            const key = (po.nomorPO || '').toUpperCase().trim();
            if (key) map[key] = po;
        });
        return map;
    }, [poOrderData]);

    // ===== MERGED DATA: PO Kirim + Service Level =====
    const mergedData = useMemo(() => {
        return poKirimData.map(k => {
            const orderKey = (k.nomorPO || '').toUpperCase().trim();
            const order = poOrderMap[orderKey] || {};
            const qtyOrderUHT = Number(order.totalUHT) || 0;
            const qtyOrderBotol = Number(order.totalBotolCair) || 0;
            const qtyOrderYogurt = Number(order.totalYogurt) || 0;
            const qtyOrderTotal = qtyOrderUHT + qtyOrderBotol + qtyOrderYogurt;
            const qtyTerkirimUHT = Number(k.totalUHT) || 0;
            const qtyTerkirimBotol = Number(k.totalBotolCair) || 0;
            const qtyTerkirimYogurt = Number(k.totalYogurt) || 0;
            const qtyTerkirimTotal = qtyTerkirimUHT + qtyTerkirimBotol + qtyTerkirimYogurt;
            const slUHT = hitungServiceLevel(qtyOrderUHT, qtyTerkirimUHT);
            const slBotol = hitungServiceLevel(qtyOrderBotol, qtyTerkirimBotol);
            const slYogurt = hitungServiceLevel(qtyOrderYogurt, qtyTerkirimYogurt);
            const slTotal = hitungServiceLevel(qtyOrderTotal, qtyTerkirimTotal);
            const status = getStatusTerkirim(slTotal);
            return {
                ...k,
                qtyOrderUHT, qtyOrderBotol, qtyOrderYogurt, qtyOrderTotal,
                qtyTerkirimUHT, qtyTerkirimBotol, qtyTerkirimYogurt, qtyTerkirimTotal,
                serviceLevelUHT: slUHT, serviceLevelBotol: slBotol, serviceLevelYogurt: slYogurt,
                serviceLevelTotal: slTotal,
                statusLabel: status.label, statusColor: status.color, statusBg: status.bg,
            };
        }).sort((a, b) => {
            const da = parseTanggal(a.tanggalPODatang) || new Date(0);
            const db2 = parseTanggal(b.tanggalPODatang) || new Date(0);
            return db2 - da;
        });
    }, [poKirimData, poOrderMap]);

    const handleFilterChange = useCallback((field, value) => { setFilterDraft(prev => ({ ...prev, [field]: value })); }, []);
    const handleApplyFilter = useCallback(() => { setActiveFilter({ ...filterDraft }); setPage(1); }, [filterDraft]);
    const handleResetFilter = useCallback(() => { setFilterDraft({ ...EMPTY_FILTER }); setActiveFilter({ ...EMPTY_FILTER }); setPage(1); }, []);

    const activeFilterCount = useMemo(() =>
        Object.values(activeFilter).filter(v => v !== '' && v !== null && v !== undefined).length,
    [activeFilter]);

    const filteredData = useMemo(() => {
        return mergedData.filter(d => {
            const f = activeFilter;
            if (f.nomorPO && !(d.nomorPO || '').toLowerCase().includes(f.nomorPO.toLowerCase())) return false;
            if (f.namaSekolah && !(d.namaSekolah || '').toLowerCase().includes(f.namaSekolah.toLowerCase())) return false;
            if (f.namaKantin && !(d.namaKantin || '').toLowerCase().includes(f.namaKantin.toLowerCase())) return false;
            if (f.area && !(d.area || '').toLowerCase().includes(f.area.toLowerCase())) return false;
            if (f.namaPersonil && !(d.namaPersonil || '').toLowerCase().includes(f.namaPersonil.toLowerCase())) return false;
            if (f.statusTerkirim && d.statusLabel !== f.statusTerkirim) return false;
            if (f.statusKompensasi === 'sudah' && !d.kompensasiDiberikan) return false;
            if (f.statusKompensasi === 'belum' && d.kompensasiDiberikan) return false;
            if (f.bulan && d.bulan !== f.bulan) return false;
            if (f.tahun && String(d.tahun) !== String(f.tahun)) return false;
            if (f.tanggalDari) {
                const dari = parseTanggal(f.tanggalDari);
                const tgl = parseTanggal(d.tanggalPODatang);
                if (!tgl || !dari || tgl < dari) return false;
            }
            if (f.tanggalSampai) {
                const sampai = parseTanggal(f.tanggalSampai);
                const tgl = parseTanggal(d.tanggalPODatang);
                if (!tgl || !sampai || tgl > sampai) return false;
            }
            return true;
        });
    }, [mergedData, activeFilter]);

    const totalPages = Math.ceil(filteredData.length / ROWS_PER_PAGE) || 1;
    const paginatedData = filteredData.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);

    const stats = useMemo(() => {
        const total = filteredData.length;
        const excellent = filteredData.filter(d => d.serviceLevelTotal >= 95).length;
        const good = filteredData.filter(d => d.serviceLevelTotal >= 80 && d.serviceLevelTotal < 95).length;
        const warning = filteredData.filter(d => d.serviceLevelTotal >= 60 && d.serviceLevelTotal < 80).length;
        const critical = filteredData.filter(d => d.serviceLevelTotal < 60).length;
        const avgSL = total > 0 ? Math.round(filteredData.reduce((sum, d) => sum + d.serviceLevelTotal, 0) / total) : 0;
        const totalNominal = filteredData.reduce((sum, d) => sum + (Number(d.nominalInvoice) || 0), 0);
        const sudahKompensasi = filteredData.filter(d => d.kompensasiDiberikan).length;
        return { total, excellent, good, warning, critical, avgSL, totalNominal, sudahKompensasi };
    }, [filteredData]);

    // ===== UPLOAD =====
    const handleDownloadTemplate = () => {
        const headers = PO_KIRIM_COLUMNS.map(c => c.excel);
        const ws = XLSX.utils.aoa_to_sheet([headers]);
        ws['!cols'] = PO_KIRIM_COLUMNS.map(c => ({ wch: Math.max(15, c.excel.length + 2) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Template PO Kirim');
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), 'Template_PO_Kirim_Indomilk.xlsx');
    };

    const handleFileSelect = (e) => {
        const file = e.target.files[0]; if (!file) return;
        setUploadError(''); setPreviewData([]);
        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const workbook = XLSX.read(new Uint8Array(evt.target.result), { type: 'array' });
                const jsonData = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '' });
                if (jsonData.length === 0) { setUploadError('File Excel kosong.'); return; }
                const mapping = buildPOKirimMapping();
                const mappedData = jsonData.map((row) => {
                    const mapped = {};
                    Object.keys(row).forEach(header => { const key = mapping[normalizeHeader(header)]; if (key) mapped[key] = row[header]; });
                    const totals = calculateAllTotalsKirim(mapped);
                    Object.assign(mapped, totals);
                    if (mapped.kompensasiDiberikan !== undefined) {
                        const v = String(mapped.kompensasiDiberikan).toLowerCase().trim();
                        mapped.kompensasiDiberikan = (v === 'ya' || v === 'true' || v === '1');
                    }
                    if (mapped.tanggal) {
                        const d = parseTanggal(mapped.tanggal);
                        if (d) { if (!mapped.bulan) mapped.bulan = getNamaBulan(d); if (!mapped.tahun) mapped.tahun = d.getFullYear(); }
                    }
                    if (!mapped.timestamp) mapped.timestamp = new Date().toISOString();
                    return mapped;
                });
                setPreviewData(mappedData);
            } catch { setUploadError('Gagal membaca file Excel.'); }
        };
        reader.readAsArrayBuffer(file);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleSaveToFirebase = async () => {
        if (previewData.length === 0) return;
        setUploading(true); setUploadProgress(0); setUploadError('');
        const currentUser = getCurrentUser();
        try {
            const kirimRef = ref(db, 'po_kirim_data');
            for (let i = 0; i < previewData.length; i++) {
                const dataWithUser = {
                    ...previewData[i],
                    namaCreatorKirim: currentUser?.nama || '',
                    useridCreatorKirim: currentUser?.userid || '',
                    createdAt: new Date().toISOString(),
                };
                await set(push(kirimRef), dataWithUser);
                setUploadProgress(Math.round(((i + 1) / previewData.length) * 100));
            }
            setUploadDialogOpen(false); setPreviewData([]); setPage(1);
        } catch (err) { setUploadError('Gagal menyimpan: ' + err.message); }
        finally { setUploading(false); }
    };

    const handleDelete = async (id) => {
        if (window.confirm('Yakin ingin menghapus data pengiriman ini?')) {
            try { await remove(ref(db, `po_kirim_data/${id}`)); } catch { alert('Gagal menghapus data.'); }
        }
    };

    // ===== EDIT HANDLERS =====
    const openEditDialog = (row) => {
        setEditOriginalId(row.id);
        setEditFormData({
            ...row,
            kompensasiDiberikan: row.kompensasiDiberikan || false,
            jenisKompensasi: row.jenisKompensasi || '',
            jumlahKompensasi: row.jumlahKompensasi || 0,
            fotoKompensasi: row.fotoKompensasi || '',
            catatanKompensasi: row.catatanKompensasi || '',
        });
        const allFields = {};
        [...EDIT_KIRIM_FIELDS, ...EDIT_KOMPENSASI_FIELDS].forEach(f => { allFields[f.key] = false; });
        allFields.kompensasiDiberikan = true;
        setEditSelectedFields(allFields);
        setEditTab('pengiriman');
        setEditNotification(null);
        setEditDialogOpen(true);
    };

    const handleEditFormChange = (field, value) => {
        setEditFormData(prev => ({ ...prev, [field]: value }));
    };

    const toggleEditField = (fieldKey) => {
        setEditSelectedFields(prev => ({ ...prev, [fieldKey]: !prev[fieldKey] }));
    };

    const selectAllFieldsInTab = (tabKey) => {
        const fields = tabKey === 'pengiriman' ? EDIT_KIRIM_FIELDS : EDIT_KOMPENSASI_FIELDS;
        const newSelected = { ...editSelectedFields };
        fields.forEach(f => { newSelected[f.key] = true; });
        if (tabKey === 'kompensasi') newSelected.kompensasiDiberikan = true;
        setEditSelectedFields(newSelected);
    };

    const clearAllFieldsInTab = (tabKey) => {
        const fields = tabKey === 'pengiriman' ? EDIT_KIRIM_FIELDS : EDIT_KOMPENSASI_FIELDS;
        const newSelected = { ...editSelectedFields };
        fields.forEach(f => { newSelected[f.key] = false; });
        setEditSelectedFields(newSelected);
    };

    const handleSaveEdit = async () => {
        const selectedCount = Object.values(editSelectedFields).filter(Boolean).length;
        if (selectedCount === 0) {
            setEditNotification({ type: 'error', message: 'Pilih minimal 1 kolom untuk diupdate!' });
            setTimeout(() => setEditNotification(null), 3000);
            return;
        }
        const currentUser = getCurrentUser();
        setEditLoading(true);
        try {
            const kirimKeys = EDIT_KIRIM_FIELDS.map(f => f.key);
            const kompensasiKeys = EDIT_KOMPENSASI_FIELDS.map(f => f.key);
            const payload = {};

            Object.keys(editSelectedFields).forEach(key => {
                if (!editSelectedFields[key]) return;
                const val = editFormData[key];
                if (kirimKeys.includes(key)) {
                    payload[key] = (key === 'nominalInvoice' || key.startsWith('total') || key.startsWith('uht') || key.startsWith('botol') || key.startsWith('yogurt') || key === 'jumlahKompensasi') ? Number(val) || 0 : val;
                } else if (kompensasiKeys.includes(key)) {
                    payload[key] = key === 'jumlahKompensasi' ? Number(val) || 0 : val;
                } else if (key === 'kompensasiDiberikan') {
                    payload.kompensasiDiberikan = !!val;
                }
            });

            // Recalculate totals if qty fields updated
            const qtyKeys = EDIT_KIRIM_FIELDS.filter(f => f.group === 'qty').map(f => f.key);
            if (qtyKeys.some(k => editSelectedFields[k])) {
                const merged = { ...editFormData, ...payload };
                const totals = calculateAllTotalsKirim(merged);
                Object.assign(payload, totals);
            }

            // Auto-fill kompensator
            if (payload.kompensasiDiberikan !== undefined || kompensasiKeys.some(k => editSelectedFields[k])) {
                payload.namaKompensator = currentUser?.nama || '';
                payload.useridKompensator = currentUser?.userid || '';
            }

            payload.updatedAt = new Date().toISOString();
            await update(ref(db, `po_kirim_data/${editOriginalId}`), payload);
            setEditNotification({ type: 'success', message: 'Data berhasil diupdate!' });
            setTimeout(() => {
                setEditDialogOpen(false);
                setEditNotification(null);
            }, 1200);
        } catch (err) {
            console.error(err);
            setEditNotification({ type: 'error', message: 'Gagal mengupdate: ' + err.message });
        } finally {
            setEditLoading(false);
        }
    };

    // ===== EXPORT =====
    const handleExport = () => {
        if (filteredData.length === 0) { alert('Tidak ada data untuk di-export.'); return; }
        const exportData = filteredData.map(d => {
            const row = {};
            PO_KIRIM_COLUMNS.forEach(col => {
                if (col.key === 'kompensasiDiberikan') row[col.excel] = d.kompensasiDiberikan ? 'Ya' : 'Tidak';
                else row[col.excel] = d[col.key] ?? '';
            });
            row['Qty Order Total'] = d.qtyOrderTotal;
            row['Qty Terkirim Total'] = d.qtyTerkirimTotal;
            row['Service Level Total (%)'] = d.serviceLevelTotal;
            row['Status Service Level'] = d.statusLabel;
            return row;
        });
        const ws = XLSX.utils.json_to_sheet(exportData);
        ws['!cols'] = Object.keys(exportData[0]).map(k => ({ wch: Math.max(12, k.length + 2) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'PO Kirim');
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), `PO_Kirim_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    // ===== RENDER HELPERS =====
    const formatDate = (dateStr) => { if (!dateStr) return '-'; const parsed = parseTanggal(dateStr); return parsed ? formatTanggal(parsed) : dateStr; };

    const renderCellValue = (col, value, row) => {
        if (value === null || value === undefined || value === '') {
            if (col.type === 'number') return <span style={{ color: '#cbd5e1', fontSize: '0.75rem' }}>0</span>;
            return <span style={{ color: '#cbd5e1', fontSize: '0.75rem' }}>-</span>;
        }

        if (col.key === 'kompensasiDiberikan') {
            return <Chip label={value ? 'Sudah' : 'Belum'} size="small" color={value ? 'success' : 'default'} sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999 }} />;
        }

        if (col.type === 'url' && typeof value === 'string' && value.startsWith('http')) {
            return (
                <Box component="img" src={value} alt={col.label} onClick={() => setImagePreview(value)}
                    sx={{ width: 40, height: 40, objectFit: 'cover', borderRadius: '6px', cursor: 'pointer', border: '1px solid #e5e7eb', '&:hover': { opacity: 0.8, transform: 'scale(1.15)' }, transition: 'all 0.2s', display: 'block' }}
                    onError={(e) => { e.target.style.display = 'none'; }} />
            );
        }

        if (col.type === 'currency') return <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#10b981' }}>{formatCurrency(value)}</span>;
        if (col.type === 'date') return <span style={{ fontSize: '0.75rem' }}>{formatDate(value)}</span>;
        if (col.type === 'datetime') return <span style={{ fontSize: '0.72rem' }}>{value}</span>;
        if (col.type === 'number') {
            const num = Number(value);
            return <span style={{ fontSize: '0.75rem', fontWeight: num > 0 ? 600 : 400, color: num > 0 ? '#374151' : '#9ca3af' }}>{num.toLocaleString('en-US')}</span>;
        }
        const strVal = String(value);
        if (strVal.length > 28) return <Tooltip title={strVal} arrow placement="top"><span style={{ cursor: 'help', fontSize: '0.75rem' }}>{strVal.substring(0, 28)}...</span></Tooltip>;
        return <span style={{ fontSize: '0.75rem' }}>{strVal}</span>;
    };

    const colMinWidth = (col) => {
        if (col.type === 'url') return 60;
        if (col.type === 'date') return 100;
        if (col.type === 'datetime') return 140;
        return col.width || 100;
    };

    const fieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 999, bgcolor: 'background.paper' } };

    // ===== RENDER EDIT FIELD =====
    const renderEditField = (field) => {
        const isSelected = editSelectedFields[field.key];
        const value = editFormData[field.key];
        const isDisabled = !isSelected;

        const renderInput = () => {
            if (field.type === 'select') {
                return (
                    <FormControl fullWidth size="small">
                        <TextField select value={value} onChange={(e) => handleEditFormChange(field.key, e.target.value)} disabled={isDisabled}
                            sx={{ '& .MuiInputBase-root': { borderRadius: 2, bgcolor: isDisabled ? '#f3f4f6' : 'white' } }}
                            slotProps={{ select: { native: true } }}>
                            {field.options.map((opt, i) => <option key={i} value={opt}>{opt || '-- Pilih --'}</option>)}
                        </TextField>
                    </FormControl>
                );
            }
            if (field.type === 'date') {
                return <TextField fullWidth size="small" type="date" value={value} onChange={(e) => handleEditFormChange(field.key, e.target.value)} disabled={isDisabled}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ '& .MuiInputBase-root': { borderRadius: 2, bgcolor: isDisabled ? '#f3f4f6' : 'white' } }} />;
            }
            if (field.type === 'number') {
                return <TextField fullWidth size="small" type="number" value={value} onChange={(e) => handleEditFormChange(field.key, e.target.value)} disabled={isDisabled}
                    inputProps={{ min: 0 }}
                    sx={{ '& .MuiInputBase-root': { borderRadius: 2, bgcolor: isDisabled ? '#f3f4f6' : 'white' } }} />;
            }
            return <TextField fullWidth size="small" value={value} onChange={(e) => handleEditFormChange(field.key, e.target.value)} disabled={isDisabled}
                placeholder={field.key.startsWith('foto') ? 'https://...' : ''}
                sx={{ '& .MuiInputBase-root': { borderRadius: 2, bgcolor: isDisabled ? '#f3f4f6' : 'white' } }} />;
        };

        return (
            <Grid size={{ xs: 12, sm: 6 }} key={field.key}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5 }}>
                    <Checkbox checked={isSelected} onChange={() => toggleEditField(field.key)} size="small"
                        sx={{ p: 0.25, color: '#f59e0b', '&.Mui-checked': { color: '#f59e0b' } }} />
                    <Typography sx={{ fontSize: '0.75rem', fontWeight: 600, color: isSelected ? '#111827' : '#9ca3af' }}>{field.label}</Typography>
                </Box>
                {renderInput()}
            </Grid>
        );
    };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <Box sx={{ textAlign: 'center' }}>
                    <CircularProgress size={40} sx={{ color: '#3b82f6' }} />
                    <Typography sx={{ mt: 2, color: '#6b7280', fontSize: '0.85rem' }}>Memuat data PO Kirim...</Typography>
                </Box>
            </Box>
        );
    }

    return (
        <Box sx={{ width: '100%', maxWidth: '100%' }}>
            <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontSize: '0.78rem', color: '#6b7280' }}>Home &gt; <span style={{ color: '#111827', fontWeight: 500 }}>PO Kirim</span></Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2.5, flexWrap: 'wrap', gap: 1.5 }}>
                <Box>
                    <Typography variant="h4" sx={{ color: '#111827', display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Truck size={28} color="#3b82f6" /> PO Kirim & Service Level
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#6b7280', mt: 0.5 }}>
                        Tracking pengiriman actual vs order + Service Level + Kompensasi
                    </Typography>
                </Box>
            </Box>

            {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

            <Paper sx={{ p: 3, mb: 2, bgcolor: 'white', borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                    <Button variant="outlined" size="small" startIcon={<Download size={15} />} onClick={handleDownloadTemplate} sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>Template</Button>
                    <Button variant="outlined" size="small" startIcon={<Download size={15} />} onClick={handleExport} disabled={filteredData.length === 0} sx={{ borderColor: '#10b981', color: '#10b981', bgcolor: 'rgba(16,185,129,0.04)', '&:hover': { bgcolor: 'rgba(16,185,129,0.08)' }, borderRadius: 999, px: 2 }}>Export</Button>
                    <Button variant="contained" size="small" startIcon={<Upload size={16} />} onClick={() => setUploadDialogOpen(true)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2 }}>Upload Excel</Button>
                    <Button variant="outlined" size="small" startIcon={<Columns3 size={15} />} endIcon={<ChevronDown size={14} />} onClick={(e) => setColumnAnchor(e.currentTarget)} sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>Kolom ({visibleKeys.length}/{PO_KIRIM_COLUMNS.length})</Button>
                </Box>

                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5, alignItems: 'center' }}>
                    <PillButton icon={Filter} label="Filter" badge={activeFilterCount} color="primary" onClick={() => setFilterOpen(!filterOpen)} endIcon={filterOpen ? ChevronUp : ChevronDown} />
                </Box>

                {activeFilterCount > 0 && (
                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mb: 1.5 }}>
                        {Object.entries(activeFilter).map(([key, value]) => {
                            if (!value) return null;
                            const labelMap = { nomorPO: 'No. PO', namaSekolah: 'Sekolah', namaKantin: 'Kantin', area: 'Area', namaPersonil: 'Personil', statusTerkirim: 'Status SL', statusKompensasi: 'Kompensasi', bulan: 'Bulan', tahun: 'Tahun', tanggalDari: 'Dari', tanggalSampai: 'Sampai' };
                            return <Chip key={key} label={`${labelMap[key] || key}: ${value}`} size="small" onDelete={() => handleFilterChange(key, '')} sx={{ bgcolor: 'rgba(59,130,246,0.08)', color: '#3b82f6', fontWeight: 500, fontSize: '0.72rem', height: 26, borderRadius: 999, border: '1px solid rgba(59,130,246,0.2)' }} />;
                        })}
                    </Box>
                )}

                <Collapse in={filterOpen}>
                    <Box sx={{ pt: 2, borderTop: '1px solid', borderColor: 'divider', mt: 1 }}>
                        <Grid container spacing={1.5}>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="No. PO" value={filterDraft.nomorPO} onChange={(e) => handleFilterChange('nomorPO', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Nama Sekolah" value={filterDraft.namaSekolah} onChange={(e) => handleFilterChange('namaSekolah', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Nama Kantin" value={filterDraft.namaKantin} onChange={(e) => handleFilterChange('namaKantin', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Area" value={filterDraft.area} onChange={(e) => handleFilterChange('area', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Nama Personil" value={filterDraft.namaPersonil} onChange={(e) => handleFilterChange('namaPersonil', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                                <FormControl fullWidth size="small"><Select value={filterDraft.statusTerkirim} onChange={(e) => handleFilterChange('statusTerkirim', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled>Status Service Level</MenuItem><MenuItem value="Excellent">Excellent (=95%)</MenuItem><MenuItem value="Good">Good (80-94%)</MenuItem><MenuItem value="Warning">Warning (60-79%)</MenuItem><MenuItem value="Critical">Critical (&lt;60%)</MenuItem></Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                                <FormControl fullWidth size="small"><Select value={filterDraft.statusKompensasi} onChange={(e) => handleFilterChange('statusKompensasi', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled>Status Kompensasi</MenuItem><MenuItem value="sudah">Sudah Diberikan</MenuItem><MenuItem value="belum">Belum Diberikan</MenuItem></Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><FormControl fullWidth size="small"><Select value={filterDraft.bulan} onChange={(e) => handleFilterChange('bulan', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled>Bulan</MenuItem>{['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'].map(m => <MenuItem key={m} value={m}>{m}</MenuItem>)}</Select></FormControl></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><FormControl fullWidth size="small"><Select value={filterDraft.tahun} onChange={(e) => handleFilterChange('tahun', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled>Tahun</MenuItem>{[2024,2025,2026,2027].map(y => <MenuItem key={y} value={y}>{y}</MenuItem>)}</Select></FormControl></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" type="date" value={filterDraft.tanggalDari} onChange={(e) => handleFilterChange('tanggalDari', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" type="date" value={filterDraft.tanggalSampai} onChange={(e) => handleFilterChange('tanggalSampai', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={fieldStyle} /></Grid>
                            <Grid size={12}><Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', pt: 1 }}><Button variant="outlined" size="small" startIcon={<RotateCcw size={14} />} onClick={handleResetFilter} sx={{ borderColor: '#ef4444', color: '#ef4444', borderRadius: 999 }}>Reset</Button><Button variant="contained" size="small" startIcon={<Check size={14} />} onClick={handleApplyFilter} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2.5 }}>Terapkan Filter</Button></Box></Grid>
                        </Grid>
                    </Box>
                </Collapse>
            </Paper>

            {/* SCORECARDS */}
            <Grid container spacing={2} sx={{ mb: 2.5 }}>
                {[
                    { label: 'Total Kirim', value: stats.total, color: '#3b82f6', icon: Truck, desc: 'Semua pengiriman' },
                    { label: 'Excellent', value: stats.excellent, color: '#10b981', icon: CheckCircle, desc: '=95% SL' },
                    { label: 'Good', value: stats.good, color: '#3b82f6', icon: TrendingUp, desc: '80-94% SL' },
                    { label: 'Warning', value: stats.warning, color: '#f59e0b', icon: AlertTriangle, desc: '60-79% SL' },
                    { label: 'Critical', value: stats.critical, color: '#ef4444', icon: XCircle, desc: '<60% SL' },
                    { label: 'Avg Service Level', value: `${stats.avgSL}%`, color: '#8b5cf6', icon: TrendingUp, desc: 'Rata-rata SL' },
                    { label: 'Total Nominal', value: formatCurrency(stats.totalNominal), color: '#10b981', icon: DollarSign, desc: 'Sum invoice' },
                    { label: 'Sudah Kompensasi', value: stats.sudahKompensasi, color: '#f97316', icon: Gift, desc: 'Kompensasi diberikan' },
                ].map((card) => {
                    const Icon = card.icon;
                    return (
                        <Grid size={{ xs: 6, sm: 6, md: 3 }} key={card.label}>
                            <Paper sx={{ p: 2, position: 'relative', overflow: 'hidden', width: '100%', height: '100%', border: '1px solid #e5e7eb', borderRadius: 2 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Box sx={{ minWidth: 0, flex: 1 }}>
                                        <Typography sx={{ fontSize: '0.68rem', fontWeight: 500, color: '#6b7280', mb: 0.4 }}>{card.label}</Typography>
                                        <Typography sx={{ fontSize: card.label === 'Total Nominal' ? '1.15rem' : '1.5rem', fontWeight: 700, color: card.color, lineHeight: 1, letterSpacing: '-0.02em' }}>{card.value}</Typography>
                                        <Typography sx={{ fontSize: '0.62rem', color: '#9ca3af', mt: 0.5 }}>{card.desc}</Typography>
                                    </Box>
                                    <Box sx={{ width: 40, height: 40, borderRadius: 2, flexShrink: 0, background: `${card.color}10`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon size={20} color={card.color} strokeWidth={2} /></Box>
                                </Box>
                            </Paper>
                        </Grid>
                    );
                })}
            </Grid>

            {/* TABLE */}
            <Paper sx={{ overflow: 'hidden', width: '100%', border: '1px solid #e5e7eb', borderRadius: 2, bgcolor: 'white' }}>
                <TableContainer sx={{ maxHeight: 'calc(100vh - 380px)', overflowX: 'auto', overflowY: 'auto', '&::-webkit-scrollbar': { height: 8, width: 8 }, '&::-webkit-scrollbar-thumb': { background: '#cbd5e1', borderRadius: 8 } }}>
                    <Table stickyHeader size="small" sx={{ width: '100%', tableLayout: 'auto', '& .MuiTableCell-root': { fontSize: '0.75rem', padding: '10px 14px', whiteSpace: 'nowrap', borderBottom: '1px solid #e5e7eb' } }}>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', position: 'sticky', left: 0, zIndex: 4, minWidth: 50, textAlign: 'center' }}>No</TableCell>
                                {visibleColumns.map((col) => (
                                    <TableCell key={col.key} sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', padding: '10px 14px', minWidth: colMinWidth(col), whiteSpace: 'normal', lineHeight: 1.3 }}>
                                        {col.label} <SortIcon />
                                    </TableCell>
                                ))}
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', textAlign: 'center', minWidth: 130 }}>Service Level</TableCell>
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', textAlign: 'center', position: 'sticky', right: 0, zIndex: 4, minWidth: 110 }}>Aksi</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {paginatedData.length > 0 ? paginatedData.map((d, idx) => (
                                <TableRow key={d.id} hover sx={{ '&:hover': { bgcolor: '#f9fafb' } }}>
                                    <TableCell sx={{ position: 'sticky', left: 0, zIndex: 2, background: 'white', fontWeight: 600, color: '#6b7280', textAlign: 'center' }}>{(page - 1) * ROWS_PER_PAGE + idx + 1}</TableCell>
                                    {visibleColumns.map((col) => (
                                        <TableCell key={col.key}>{renderCellValue(col, d[col.key], d)}</TableCell>
                                    ))}
                                    <TableCell align="center">
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            <Box sx={{ flex: 1, height: 8, bgcolor: '#e5e7eb', borderRadius: 4, overflow: 'hidden', minWidth: 50 }}>
                                                <Box sx={{ height: '100%', width: `${Math.min(d.serviceLevelTotal, 100)}%`, bgcolor: d.statusColor, borderRadius: 4 }} />
                                            </Box>
                                            <Chip label={`${d.serviceLevelTotal}%`} size="small" sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700, bgcolor: d.statusBg, color: d.statusColor, borderRadius: 999 }} />
                                        </Box>
                                    </TableCell>
                                    <TableCell align="center" sx={{ position: 'sticky', right: 0, zIndex: 2, background: 'white', padding: '6px' }}>
                                        <Tooltip title="Edit"><IconButton size="small" onClick={() => openEditDialog(d)} sx={{ color: '#f59e0b', padding: '4px' }}><Edit size={16} /></IconButton></Tooltip>
                                        <Tooltip title="Detail"><IconButton size="small" onClick={() => { setSelectedRow(d); setDetailOpen(true); }} sx={{ color: '#3b82f6', padding: '4px' }}><Eye size={16} /></IconButton></Tooltip>
                                        <Tooltip title="Hapus"><IconButton size="small" onClick={() => handleDelete(d.id)} sx={{ color: '#ef4444', padding: '4px' }}><Trash2 size={16} /></IconButton></Tooltip>
                                    </TableCell>
                                </TableRow>
                            )) : (
                                <TableRow><TableCell colSpan={visibleColumns.length + 3} align="center" sx={{ py: 8, color: '#9ca3af', fontSize: '0.85rem' }}>Tidak ada data pengiriman. Upload file Excel untuk memulai.</TableCell></TableRow>
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 2.5, py: 1.5, borderTop: '1px solid', borderColor: 'divider', flexWrap: 'wrap', gap: 1 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.78rem' }}>Menampilkan {filteredData.length === 0 ? 0 : (page - 1) * ROWS_PER_PAGE + 1}-{Math.min(page * ROWS_PER_PAGE, filteredData.length)} dari {filteredData.length} data</Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <IconButton size="small" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}><ChevronLeft size={18} /></IconButton>
                        <Pagination count={totalPages} page={page} onChange={(e, v) => setPage(v)} size="small" color="primary" />
                        <IconButton size="small" disabled={page === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}><ChevronRight size={18} /></IconButton>
                    </Box>
                </Box>
            </Paper>

            <Box sx={{ mt: 1.25, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="caption" color="text.secondary">Halaman {page} dari {totalPages}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Info size={13} /> Kolom: {visibleKeys.length}/{PO_KIRIM_COLUMNS.length} | Filter aktif: {activeFilterCount}</Typography>
            </Box>

            {/* EDIT DIALOG */}
            <Dialog open={editDialogOpen} onClose={() => !editLoading && setEditDialogOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#f59e0b', color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Edit size={20} /> Edit Data Kirim & Kompensasi</Box>
                    <IconButton size="small" onClick={() => setEditDialogOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers>
                    {editNotification && <Alert severity={editNotification.type} sx={{ mb: 2 }}>{editNotification.message}</Alert>}

                    <Box sx={{ p: 1.5, bgcolor: '#f9fafb', borderRadius: 2, mb: 2 }}>
                        <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#111827' }}>{editFormData.nomorPO || '-'} - {editFormData.namaSekolah || '-'}</Typography>
                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>{editFormData.namaKantin || '-'} | {editFormData.area || '-'}</Typography>
                    </Box>

                    <Alert severity="info" sx={{ mb: 2, fontSize: '0.78rem' }}>
                        <strong>Cara Edit:</strong> Centang kolom yang ingin diupdate. Total Qty akan dihitung ulang otomatis.
                    </Alert>

                    <Box sx={{ display: 'flex', gap: 0.5, mb: 2, borderBottom: '1px solid #e5e7eb', pb: 1, flexWrap: 'wrap' }}>
                        <Button onClick={() => setEditTab('pengiriman')} size="small"
                            sx={{ borderRadius: 2, bgcolor: editTab === 'pengiriman' ? '#3b82f6' : '#f3f4f6', color: editTab === 'pengiriman' ? 'white' : '#374151', fontWeight: 600, fontSize: '0.78rem', '&:hover': { bgcolor: editTab === 'pengiriman' ? '#2563eb' : '#e5e7eb' } }}>
                            Data Pengiriman
                        </Button>
                        <Button onClick={() => setEditTab('kompensasi')} size="small"
                            sx={{ borderRadius: 2, bgcolor: editTab === 'kompensasi' ? '#f97316' : '#f3f4f6', color: editTab === 'kompensasi' ? 'white' : '#374151', fontWeight: 600, fontSize: '0.78rem', '&:hover': { bgcolor: editTab === 'kompensasi' ? '#ea580c' : '#e5e7eb' } }}>
                            Data Kompensasi
                        </Button>
                        <Box sx={{ ml: 'auto', display: 'flex', gap: 0.5 }}>
                            <Button size="small" variant="text" onClick={() => selectAllFieldsInTab(editTab)} sx={{ fontSize: '0.7rem', color: '#00796B', px: 1 }}>Centang Semua</Button>
                            <Button size="small" variant="text" onClick={() => clearAllFieldsInTab(editTab)} sx={{ fontSize: '0.7rem', color: '#dc2626', px: 1 }}>Hapus Semua</Button>
                        </Box>
                    </Box>

                    {editTab === 'pengiriman' && (
                        <Grid container spacing={1.5}>
                            {EDIT_KIRIM_FIELDS.map(renderEditField)}
                        </Grid>
                    )}

                    {editTab === 'kompensasi' && (
                        <>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                                <Checkbox checked={editFormData.kompensasiDiberikan}
                                    onChange={(e) => handleEditFormChange('kompensasiDiberikan', e.target.checked)}
                                    sx={{ color: '#10b981', '&.Mui-checked': { color: '#10b981' } }} />
                                <Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>Kompensasi Diberikan ke Kantin</Typography>
                            </Box>
                            <Grid container spacing={1.5}>
                                {EDIT_KOMPENSASI_FIELDS.map(renderEditField)}
                            </Grid>
                        </>
                    )}
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    <Button onClick={() => setEditDialogOpen(false)} disabled={editLoading} sx={{ borderRadius: 999, color: '#6b7280' }}>Batal</Button>
                    <Button variant="contained" onClick={handleSaveEdit} disabled={editLoading}
                        startIcon={editLoading ? <CircularProgress size={16} /> : <Save size={16} />}
                        sx={{ bgcolor: '#f59e0b', '&:hover': { bgcolor: '#d97706' }, borderRadius: 999, px: 2.5 }}>
                        {editLoading ? 'Menyimpan...' : `Simpan (${Object.values(editSelectedFields).filter(Boolean).length} kolom)`}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* DETAIL DIALOG */}
            <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Truck size={20} /> Detail Pengiriman</Box>
                    <IconButton size="small" onClick={() => setDetailOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers sx={{ p: 0, maxHeight: 600, overflow: 'auto' }}>
                    {selectedRow && (
                        <Box sx={{ p: 2 }}>
                            <Typography sx={{ fontWeight: 700, fontSize: '1rem', color: '#111827', mb: 0.5 }}>{selectedRow.nomorPO || '-'}</Typography>
                            <Typography sx={{ fontSize: '0.82rem', color: '#6b7280', mb: 2 }}>
                                {selectedRow.namaSekolah} - {selectedRow.namaKantin} | {selectedRow.area}
                            </Typography>

                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#3b82f6', mb: 1, mt: 2 }}>Informasi Pengiriman</Typography>
                            <Grid container spacing={1.5}>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Tgl PO Datang</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{formatDate(selectedRow.tanggalPODatang)}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Tgl Faktur Terbit</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{formatDate(selectedRow.tglFakturTerbit)}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Nominal Invoice</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#10b981' }}>{formatCurrency(selectedRow.nominalInvoice)}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Status Service Level</Typography><Chip label={`${selectedRow.statusLabel} (${selectedRow.serviceLevelTotal}%)`} size="small" sx={{ mt: 0.5, height: 24, fontWeight: 600, borderRadius: 999, bgcolor: selectedRow.statusBg, color: selectedRow.statusColor }} /></Grid>
                            </Grid>

                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#10b981', mb: 1, mt: 3 }}>?? Perbandingan Qty Order vs Terkirim</Typography>
                            <Paper sx={{ p: 2, bgcolor: '#f9fafb', borderRadius: 2, border: '1px solid #e5e7eb' }}>
                                <Table size="small">
                                    <TableHead>
                                        <TableRow>
                                            <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600 }}>Produk</TableCell>
                                            <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600 }}>Qty Order</TableCell>
                                            <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600 }}>Qty Terkirim</TableCell>
                                            <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600 }}>Selisih</TableCell>
                                            <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600 }}>Service Level</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {[
                                            { label: 'UHT', order: selectedRow.qtyOrderUHT, kirim: selectedRow.qtyTerkirimUHT, sl: selectedRow.serviceLevelUHT },
                                            { label: 'Botol Cair', order: selectedRow.qtyOrderBotol, kirim: selectedRow.qtyTerkirimBotol, sl: selectedRow.serviceLevelBotol },
                                            { label: 'Yogurt', order: selectedRow.qtyOrderYogurt, kirim: selectedRow.qtyTerkirimYogurt, sl: selectedRow.serviceLevelYogurt },
                                            { label: 'TOTAL', order: selectedRow.qtyOrderTotal, kirim: selectedRow.qtyTerkirimTotal, sl: selectedRow.serviceLevelTotal, bold: true },
                                        ].map((row, idx) => {
                                            const status = getStatusTerkirim(row.sl);
                                            const selisih = row.kirim - row.order;
                                            return (
                                                <TableRow key={idx} sx={{ bgcolor: row.bold ? '#f9fafb' : 'transparent' }}>
                                                    <TableCell sx={{ fontWeight: row.bold ? 700 : 500 }}>{row.label}</TableCell>
                                                    <TableCell sx={{ fontWeight: 600 }}>{row.order}</TableCell>
                                                    <TableCell sx={{ fontWeight: 600 }}>{row.kirim}</TableCell>
                                                    <TableCell sx={{ color: selisih >= 0 ? '#10b981' : '#ef4444', fontWeight: 600 }}>{selisih >= 0 ? '+' : ''}{selisih}</TableCell>
                                                    <TableCell>
                                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                            <Box sx={{ flex: 1, height: 8, bgcolor: '#e5e7eb', borderRadius: 4, overflow: 'hidden' }}>
                                                                <Box sx={{ height: '100%', width: `${Math.min(row.sl, 100)}%`, bgcolor: status.color, borderRadius: 4 }} />
                                                            </Box>
                                                            <Typography sx={{ fontSize: '0.82rem', fontWeight: 700, color: status.color, minWidth: 50 }}>{row.sl}%</Typography>
                                                        </Box>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </Paper>

                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#f97316', mb: 1, mt: 3, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <Gift size={16} /> Kompensasi Kantin
                            </Typography>
                            <Paper sx={{ p: 2, bgcolor: selectedRow.kompensasiDiberikan ? '#f0fdf4' : '#fef3c7', border: `1px solid ${selectedRow.kompensasiDiberikan ? '#bbf7d0' : '#fde68a'}`, borderRadius: 2 }}>
                                <Grid container spacing={1.5}>
                                    <Grid size={{ xs: 12, sm: 6 }}>
                                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Status</Typography>
                                        <Chip label={selectedRow.kompensasiDiberikan ? 'Sudah Diberikan' : 'Belum Diberikan'} size="small" color={selectedRow.kompensasiDiberikan ? 'success' : 'warning'} sx={{ mt: 0.5, height: 24, fontWeight: 600, borderRadius: 999 }} />
                                    </Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}>
                                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Pemberi Kompensasi</Typography>
                                        <Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedRow.namaKompensator || '-'}</Typography>
                                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>ID: {selectedRow.useridKompensator || '-'}</Typography>
                                    </Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Jenis</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedRow.jenisKompensasi || '-'}</Typography></Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Jumlah</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedRow.jumlahKompensasi || 0}</Typography></Grid>
                                    <Grid size={12}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Catatan</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedRow.catatanKompensasi || '-'}</Typography></Grid>
                                    {selectedRow.fotoKompensasi && selectedRow.fotoKompensasi.startsWith('http') && (
                                        <Grid size={12}>
                                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Foto Dokumentasi</Typography>
                                            <Box component="img" src={selectedRow.fotoKompensasi} alt="Kompensasi" onClick={() => setImagePreview(selectedRow.fotoKompensasi)} sx={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.9 } }} onError={(e) => { e.target.style.display = 'none'; }} />
                                        </Grid>
                                    )}
                                </Grid>
                            </Paper>

                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#8b5cf6', mb: 1, mt: 3 }}>?? Dokumentasi Pengiriman</Typography>
                            <Grid container spacing={1.5}>
                                {[
                                    { label: 'Foto Surat Jalan', key: 'fotoSuratJalan' },
                                    { label: 'Foto Invoice', key: 'fotoInvoice' },
                                    { label: 'Foto Bukti Pembayaran', key: 'fotoBuktiPembayaran' },
                                    { label: 'Foto Barang Diantar', key: 'fotoBarangPODiantar' },
                                ].map(item => selectedRow[item.key] && selectedRow[item.key].startsWith('http') && (
                                    <Grid size={{ xs: 12, sm: 6 }} key={item.key}>
                                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>{item.label}</Typography>
                                        <Box component="img" src={selectedRow[item.key]} alt={item.label} onClick={() => setImagePreview(selectedRow[item.key])} sx={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.9 } }} onError={(e) => { e.target.style.display = 'none'; }} />
                                    </Grid>
                                ))}
                            </Grid>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    <Button onClick={() => { setDetailOpen(false); openEditDialog(selectedRow); }} sx={{ borderRadius: 999, color: '#f59e0b' }}>Edit</Button>
                    <Button variant="contained" onClick={() => setDetailOpen(false)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999 }}>Tutup</Button>
                </DialogActions>
            </Dialog>

            {/* UPLOAD DIALOG */}
            <Dialog open={uploadDialogOpen} onClose={() => !uploading && setUploadDialogOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}><CloudUpload size={20} /> Upload Data Pengiriman</DialogTitle>
                <DialogContent dividers>
                    {uploadError && <Alert severity="error" sx={{ mb: 1.5 }}>{uploadError}</Alert>}
                    {!previewData.length && !uploading && (
                        <Box>
                            <Alert severity="info" sx={{ mb: 1.5 }}><strong>Panduan:</strong> Download template ({PO_KIRIM_COLUMNS.length} kolom) -&gt; Isi data pengiriman -&gt; Upload. Service Level dihitung otomatis berdasarkan No. PO.</Alert>
                            <Box onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const file = e.dataTransfer.files[0]; if (file && fileInputRef.current) { const dt = new DataTransfer(); dt.items.add(file); fileInputRef.current.files = dt.files; fileInputRef.current.dispatchEvent(new Event('change', { bubbles: true })); } }} onClick={() => fileInputRef.current?.click()} sx={{ border: '2px dashed', borderColor: '#3b82f6', borderRadius: 2, p: 4, textAlign: 'center', bgcolor: 'rgba(59,130,246,0.03)', cursor: 'pointer', '&:hover': { bgcolor: 'rgba(59,130,246,0.06)' } }}>
                                <CloudUpload size={44} color="#3b82f6" style={{ marginBottom: 8 }} />
                                <Typography variant="subtitle1" gutterBottom>Klik atau drag file Excel</Typography>
                                <Typography variant="caption" color="text.secondary">Format: .xlsx</Typography>
                                <input ref={fileInputRef} type="file" accept=".xlsx,.xls" style={{ display: 'none' }} onChange={handleFileSelect} />
                            </Box>
                        </Box>
                    )}
                    {previewData.length > 0 && !uploading && (
                        <Box>
                            <Alert severity="success" sx={{ mb: 1.5 }}><strong>{previewData.length} data</strong> berhasil dibaca. Service Level akan dihitung otomatis.</Alert>
                            <TableContainer sx={{ maxHeight: 250, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
                                <Table size="small" stickyHeader>
                                    <TableHead><TableRow>{['#', 'No. PO', 'Sekolah', 'Qty Order', 'Qty Kirim', 'Service Level'].map(h => <TableCell key={h} sx={{ bgcolor: '#f9fafb', fontWeight: 600 }}>{h}</TableCell>)}</TableRow></TableHead>
                                    <TableBody>{previewData.slice(0, 20).map((row, idx) => {
                                        const orderKey = (row.nomorPO || '').toUpperCase().trim();
                                        const order = poOrderMap[orderKey] || {};
                                        const qtyOrder = (Number(order.totalUHT) || 0) + (Number(order.totalBotolCair) || 0) + (Number(order.totalYogurt) || 0);
                                        const totals = calculateAllTotalsKirim(row);
                                        const qtyKirim = totals.totalQty;
                                        const sl = hitungServiceLevel(qtyOrder, qtyKirim);
                                        const status = getStatusTerkirim(sl);
                                        return (
                                            <TableRow key={idx}>
                                                <TableCell>{idx + 1}</TableCell>
                                                <TableCell sx={{ fontWeight: 600, color: '#3b82f6' }}>{row.nomorPO || '-'}</TableCell>
                                                <TableCell>{row.namaSekolah || '-'}</TableCell>
                                                <TableCell>{qtyOrder}</TableCell>
                                                <TableCell>{qtyKirim}</TableCell>
                                                <TableCell><Chip label={`${sl}% - ${status.label}`} size="small" sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700, bgcolor: status.bg, color: status.color }} /></TableCell>
                                            </TableRow>
                                        );
                                    })}</TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}
                    {uploading && (<Box sx={{ py: 3 }}><Typography variant="subtitle1" align="center" gutterBottom>Menyimpan data ke Firebase...</Typography><LinearProgress variant="determinate" value={uploadProgress} sx={{ my: 2, height: 8, borderRadius: 4 }} /><Typography variant="caption" color="text.secondary" align="center" display="block">{uploadProgress}% - Mohon tunggu</Typography></Box>)}
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}><Button onClick={() => setUploadDialogOpen(false)} disabled={uploading} sx={{ borderRadius: 999 }}>Batal</Button>{previewData.length > 0 && !uploading && <Button variant="contained" onClick={handleSaveToFirebase} startIcon={<Check size={16} />} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999 }}>Simpan {previewData.length} Data</Button>}</DialogActions>
            </Dialog>

            {/* COLUMN TOGGLE POPOVER */}
            <Popover open={columnOpen} anchorEl={columnAnchor} onClose={closeColumnPopover} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { width: 340, maxHeight: 560, display: 'flex', flexDirection: 'column', borderRadius: 2, boxShadow: '0 12px 40px rgba(15,23,42,0.12)', border: '1px solid #e5e7eb' } } }}>
                <Box sx={{ p: 1.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: '#3b82f6', color: 'white' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontWeight: 600, fontSize: '0.85rem' }}>Tampilkan Kolom</Typography><IconButton size="small" onClick={closeColumnPopover} sx={{ color: 'white', width: 24, height: 24 }}><X size={16} /></IconButton></Box>
                    <Typography sx={{ fontSize: '0.68rem', opacity: 0.9, mt: 0.25 }}>{visibleKeys.length} dari {PO_KIRIM_COLUMNS.length} kolom aktif</Typography>
                </Box>
                <Box sx={{ p: 1, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', gap: 0.5 }}><Button size="small" variant="text" onClick={selectAllColumns} sx={{ fontSize: '0.7rem', color: '#3b82f6', minWidth: 0, px: 1 }}>Tampilkan Semua</Button><Button size="small" variant="text" onClick={clearAllColumns} sx={{ fontSize: '0.7rem', color: '#ef4444', minWidth: 0, px: 1 }}>Sembunyikan Semua</Button></Box>
                <Box sx={{ p: 1, borderBottom: '1px solid', borderColor: 'divider' }}><TextField fullWidth size="small" placeholder="Cari kolom..." value={columnSearch} onChange={(e) => setColumnSearch(e.target.value)} slotProps={{ input: { startAdornment: (<InputAdornment position="start"><SearchIcon size={14} color="#9ca3af" /></InputAdornment>) } }} sx={{ '& .MuiInputBase-root': { fontSize: '0.78rem', borderRadius: 999 } }} /></Box>
                <Box sx={{ flex: 1, overflowY: 'auto' }}>
                    {filteredColumnList.map((col) => {
                        const isChecked = visibleKeys.includes(col.key);
                        return (
                            <Box key={col.key} onClick={() => toggleColumn(col.key)} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.25, py: 0.75, cursor: 'pointer', borderBottom: '1px solid', borderColor: 'rgba(229,231,235,0.6)', bgcolor: isChecked ? 'rgba(59,130,246,0.04)' : 'transparent', '&:hover': { bgcolor: 'rgba(59,130,246,0.08)' } }}>
                                <input type="checkbox" checked={isChecked} onChange={() => toggleColumn(col.key)} style={{ accentColor: '#3b82f6' }} />
                                <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontSize: '0.75rem', fontWeight: isChecked ? 600 : 400, color: isChecked ? '#111827' : '#6b7280', lineHeight: 1.3 }} noWrap>{col.label}</Typography></Box>
                            </Box>
                        );
                    })}
                </Box>
                <Box sx={{ p: 1.25, borderTop: '1px solid', borderColor: 'divider', bgcolor: '#f9fafb' }}><Button fullWidth variant="contained" size="small" onClick={closeColumnPopover} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, fontSize: '0.78rem', borderRadius: 999 }}>Selesai</Button></Box>
            </Popover>

            {/* IMAGE PREVIEW */}
            <Dialog open={!!imagePreview} onClose={() => setImagePreview(null)} maxWidth="lg">
                <IconButton onClick={() => setImagePreview(null)} sx={{ position: 'absolute', right: 8, top: 8, bgcolor: 'rgba(0,0,0,0.5)', color: 'white', zIndex: 1 }}><X size={20} /></IconButton>
                <Box component="img" src={imagePreview} sx={{ display: 'block', maxWidth: '90vw', maxHeight: '90vh' }} />
            </Dialog>
        </Box>
    );
}