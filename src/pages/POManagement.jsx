import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    Box, Typography, Button, TextField, Paper, IconButton, Checkbox,
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
    Chip, CircularProgress, Alert, Grid, InputAdornment, Dialog,
    DialogTitle, DialogContent, DialogActions, Drawer,
    LinearProgress, Tooltip, Pagination, Collapse, Select, MenuItem, FormControl, Popover
} from '@mui/material';
import {
    Upload, Download, Trash2, Eye, ShoppingCart, Edit,
    CloudUpload, X, Check, Info, ChevronLeft, ChevronRight,
    Filter, RotateCcw, ChevronDown, ChevronUp,
    DollarSign, Columns3, Search as SearchIcon, Truck, Clock, Lock, Plus, Save,
    Image as ImageIcon, Boxes, FileDown, Store, Users, CalendarDays,
    MapPin, Building2, User, BadgeCheck, FileText, Calendar, ArrowDownUp
} from 'lucide-react';
import { ref, onValue, push, set, remove, update } from 'firebase/database';
import { db } from '../firebase';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';
import {
    PO_COLUMNS, calculateAllTotals, buildPOMapping, normalizeHeader,
    formatCurrency, formatTanggal, parseTanggal, parseInputDate, getNamaBulan
} from '../utils/poColumns';

const ROWS_PER_PAGE = 25;
const STORAGE_KEY = 'indomilk_po_visible_columns';
const ALL_PO_KEYS = PO_COLUMNS.map(c => c.key);

const EMPTY_FILTER = {
    namaKantin: '', namaSekolah: '', area: '', namaPersonil: '', userid: '',
    role: '', nomorPO: '', bulan: '', tahun: '',
    tanggalDari: '', tanggalSampai: '', status: ''
};

const EMPTY_FORM = {
    nomorPO: '', tanggalPembuatanPO: '', namaSekolah: '', namaKantin: '',
    area: '', userid: '', namaPersonil: '', role: '',
    uhtCokelat: 0, uhtCokelatLess: 0, uhtStroberi: 0, uhtVanila: 0, uhtFullCream: 0,
    botolStroberi: 0, botolCokelat: 0, botolMelon: 0,
    yogurtOriginal: 0, yogurtBlueberry: 0, yogurtStrawberry: 0,
    estimasiPengiriman: '', fotoSuratPO: '',
};

const FILTER_CATEGORIES = [
    { key: 'outlet', label: 'Outlet', icon: Store, fields: ['namaKantin', 'namaSekolah', 'area'] },
    { key: 'employee', label: 'Employee', icon: Users, fields: ['namaPersonil', 'userid', 'role'] },
    { key: 'po', label: 'PO', icon: ShoppingCart, fields: ['nomorPO', 'status'] },
    { key: 'time', label: 'Time', icon: CalendarDays, fields: ['tahun', 'bulan', 'tanggalDari', 'tanggalSampai'] },
];

const TOTAL_COLUMNS = [
    { header: 'TOTAL UHT', keys: ['uhtCokelat', 'uhtCokelatLess', 'uhtStroberi', 'uhtVanila', 'uhtFullCream'] },
    { header: 'TOTAL BOTOL CAIR', keys: ['botolStroberi', 'botolCokelat', 'botolMelon'] },
    { header: 'TOTAL YOGURT', keys: ['yogurtOriginal', 'yogurtBlueberry', 'yogurtStrawberry'] },
];

const sumKeys = (row, keys) => keys.reduce((s, k) => s + (Number(row[k]) || 0), 0);

const getCurrentUser = () => {
    try {
        const saved = localStorage.getItem('indomilk_current_user');
        return saved ? JSON.parse(saved) : null;
    } catch { return null; }
};

const pad2 = (n) => String(n).padStart(2, '0');
const toDMY = (value) => {
    if (value === null || value === undefined || value === '') return '';
    const isSerial = (typeof value === 'number') ||
        (typeof value === 'string' && /^\d{5}(.\d+)?$/.test(value.trim()));
    if (isSerial) {
        const serial = Number(value);
        if (!isNaN(serial) && serial >= 25569 && serial < 60000) {
            const ms = Math.round((serial - 25569) * 86400 * 1000);
            const d = new Date(ms);
            if (!isNaN(d)) return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
        }
    }
    // ✅ BENAR (slash di-escape dengan \)
if (typeof value === 'string' && /^\d{2}\/\d{2}\/\d{4}$/.test(value.trim())) return value.trim();
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value.trim())) {
        const [y, m, d] = value.trim().split('T')[0].split('-');
        return `${d}/${m}/${y}`;
    }
    const parsed = parseTanggal(value);
    if (parsed && !isNaN(parsed)) return `${pad2(parsed.getDate())}/${pad2(parsed.getMonth() + 1)}/${parsed.getFullYear()}`;
    return String(value);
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

// ===== Sort Arrow Component =====
const SortArrow = ({ columnKey, sortConfig }) => {
    if (sortConfig.key !== columnKey) return <SortIcon />;
    return sortConfig.direction === 'desc' ? (
        <Box component="svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 4, display: 'inline-block', verticalAlign: 'middle' }}>
            <path d="m7 15 5 5 5-5" />
        </Box>
    ) : (
        <Box component="svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 4, display: 'inline-block', verticalAlign: 'middle' }}>
            <path d="m7 9 5-5 5 5" />
        </Box>
    );
};

export default function POManagement() {
    const currentUser = useMemo(() => getCurrentUser(), []);
    const isViewer = currentUser?.role === 'Viewer';
    const [poData, setPoData] = useState([]);
    const [poKirimData, setPoKirimData] = useState([]);
    const [daftarPersonil, setDaftarPersonil] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
    const [previewData, setPreviewData] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadError, setUploadError] = useState('');
    const fileInputRef = useRef(null);
    const [detailOpen, setDetailOpen] = useState(false);
    const [selectedPO, setSelectedPO] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [page, setPage] = useState(1);
    const [filterOpen, setFilterOpen] = useState(false);
    const [filterCategory, setFilterCategory] = useState('outlet');
    const [filterDraft, setFilterDraft] = useState({ ...EMPTY_FILTER });
    const [activeFilter, setActiveFilter] = useState({ ...EMPTY_FILTER });

    // ===== SORTING STATE =====
    const [sortConfig, setSortConfig] = useState({ key: 'tanggalPembuatanPO', direction: 'desc' });

    const [visibleKeys, setVisibleKeys] = useState(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) { const parsed = JSON.parse(saved); if (Array.isArray(parsed)) return ALL_PO_KEYS.filter(k => parsed.includes(k)); }
        } catch { /* ignore */ }
        return ALL_PO_KEYS;
    });
    const [columnAnchor, setColumnAnchor] = useState(null);
    const [columnSearch, setColumnSearch] = useState('');
    const columnOpen = Boolean(columnAnchor);
    const [addDialogOpen, setAddDialogOpen] = useState(false);
    const [addLoading, setAddLoading] = useState(false);
    const [addForm, setAddForm] = useState(EMPTY_FORM);
    const [addError, setAddError] = useState('');
    const [addTotals, setAddTotals] = useState({ totalUHT: 0, totalBotolCair: 0, totalYogurt: 0, totalQty: 0 });
    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [editLoading, setEditLoading] = useState(false);
    const [editForm, setEditForm] = useState(EMPTY_FORM);
    const [editId, setEditId] = useState('');
    const [editError, setEditError] = useState('');
    const [editTotals, setEditTotals] = useState({ totalUHT: 0, totalBotolCair: 0, totalYogurt: 0, totalQty: 0 });
    const [confirmExportOpen, setConfirmExportOpen] = useState(false);
    const [confirmExportInfo, setConfirmExportInfo] = useState({ count: 0, isFiltered: false });
    const [exportLoading, setExportLoading] = useState(false);
    const [exportProgress, setExportProgress] = useState(0);
    const [exportDone, setExportDone] = useState(false);
    const [filterAppliedDialog, setFilterAppliedDialog] = useState(false);
    const [filterAppliedInfo, setFilterAppliedInfo] = useState({ count: 0, filters: [] });

    useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(visibleKeys)); } catch { /* ignore */ } }, [visibleKeys]);

    const visibleColumns = useMemo(() => PO_COLUMNS.filter(c => visibleKeys.includes(c.key)), [visibleKeys]);
    const toggleColumn = (key) => setVisibleKeys(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
    const selectAllColumns = () => setVisibleKeys([...ALL_PO_KEYS]);
    const clearAllColumns = () => setVisibleKeys([]);
    const closeColumnPopover = () => { setColumnAnchor(null); setColumnSearch(''); };
    const filteredColumnList = useMemo(() => {
        if (!columnSearch) return PO_COLUMNS;
        const q = columnSearch.toLowerCase();
        return PO_COLUMNS.filter(c => c.label.toLowerCase().includes(q) || c.excel.toLowerCase().includes(q));
    }, [columnSearch]);

    // ===== LOAD DATA =====
    useEffect(() => {
        const unsub1 = onValue(ref(db, 'po_data'), (snap) => {
            const d = snap.val();
            setPoData(d ? Object.keys(d).map(k => ({ id: k, ...d[k] })) : []);
        }, (err) => { console.error(err); setError('Gagal memuat data PO.'); });
        const unsub2 = onValue(ref(db, 'po_kirim_data'), (snap) => {
            const d = snap.val();
            setPoKirimData(d ? Object.keys(d).map(k => ({ id: k, ...d[k] })) : []);
        }, (err) => { console.error(err); });
        const unsub3 = onValue(ref(db, 'data_personil'), (snap) => {
            const d = snap.val();
            if (d) {
                const list = Object.keys(d).map(key => ({ id: key, ...d[key] }));
                list.sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));
                setDaftarPersonil(list);
            } else { setDaftarPersonil([]); }
            setLoading(false);
        }, (err) => { console.error(err); setLoading(false); });
        return () => { unsub1(); unsub2(); unsub3(); };
    }, []);

    const poKirimMap = useMemo(() => {
        const map = {};
        poKirimData.forEach(k => {
            const key = (k.nomorPO || '').toUpperCase().trim();
            if (key && !map[key]) map[key] = k;
        });
        return map;
    }, [poKirimData]);

    const handleFilterChange = useCallback((field, value) => { setFilterDraft(prev => ({ ...prev, [field]: value })); }, []);
    const handleApplyFilter = useCallback(() => {
        const finalFilter = { ...filterDraft };
        if (finalFilter.tanggalDari) { const d = parseInputDate(finalFilter.tanggalDari); if (d) finalFilter.tanggalDari = formatTanggal(d); }
        if (finalFilter.tanggalSampai) { const d = parseInputDate(finalFilter.tanggalSampai); if (d) finalFilter.tanggalSampai = formatTanggal(d); }
        setActiveFilter(finalFilter); setPage(1);
        const activeFilters = Object.entries(finalFilter).filter(([_, v]) => v !== '' && v !== null && v !== undefined);
        const labelMap = { namaKantin: 'Kantin', namaSekolah: 'Sekolah', area: 'Area', namaPersonil: 'Personil', userid: 'User ID', role: 'Role', nomorPO: 'No. PO', bulan: 'Bulan', tahun: 'Tahun', tanggalDari: 'Dari', tanggalSampai: 'Sampai', status: 'Status' };
        const filterList = activeFilters.map(([k, v]) => `${labelMap[k] || k}: ${v}`);
        setFilterAppliedInfo({ count: activeFilters.length, filters: filterList });
        setFilterAppliedDialog(true);
    }, [filterDraft]);
    const handleResetFilter = useCallback(() => {
        setFilterDraft({ ...EMPTY_FILTER }); setActiveFilter({ ...EMPTY_FILTER }); setPage(1);
        toast('🔄 Filter direset', { icon: '🔄' });
    }, []);

    // ===== SORTING HANDLER =====
    const handleSort = (key) => {
        setSortConfig(prev => {
            if (prev.key === key) {
                return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
            }
            return { key, direction: 'desc' };
        });
    };

    const activeFilterCount = useMemo(() => Object.values(activeFilter).filter(v => v !== '' && v !== null && v !== undefined).length, [activeFilter]);
    const categoryFilterCount = useMemo(() => {
        const counts = {};
        FILTER_CATEGORIES.forEach(cat => {
            counts[cat.key] = cat.fields.filter(f => activeFilter[f] !== '' && activeFilter[f] !== null && activeFilter[f] !== undefined).length;
        });
        return counts;
    }, [activeFilter]);

    const filteredPO = useMemo(() => {
        return poData.filter(p => {
            const f = activeFilter;
            const kirim = poKirimMap[(p.nomorPO || '').toUpperCase().trim()];
            if (f.namaKantin && !(p.namaKantin || '').toLowerCase().includes(f.namaKantin.toLowerCase())) return false;
            if (f.namaSekolah && !(p.namaSekolah || '').toLowerCase().includes(f.namaSekolah.toLowerCase())) return false;
            if (f.area && !(p.area || '').toLowerCase().includes(f.area.toLowerCase())) return false;
            if (f.namaPersonil && !(p.namaPersonil || '').toLowerCase().includes(f.namaPersonil.toLowerCase())) return false;
            if (f.userid && !(p.userid || '').toLowerCase().includes(f.userid.toLowerCase())) return false;
            if (f.nomorPO && !(p.nomorPO || '').toLowerCase().includes(f.nomorPO.toLowerCase())) return false;
            if (f.role && p.role !== f.role) return false;
            if (f.bulan && p.bulan !== f.bulan) return false;
            if (f.tahun && String(p.tahun) !== String(f.tahun)) return false;
            if (f.status === 'sudah' && !kirim) return false;
            if (f.status === 'belum' && kirim) return false;
            if (f.tanggalDari) { const dari = parseTanggal(f.tanggalDari); const tgl = parseTanggal(p.tanggalPembuatanPO); if (!tgl || !dari || tgl < dari) return false; }
            if (f.tanggalSampai) { const sampai = parseTanggal(f.tanggalSampai); const tgl = parseTanggal(p.tanggalPembuatanPO); if (!tgl || !sampai || tgl > sampai) return false; }
            return true;
        });
    }, [poData, activeFilter, poKirimMap]);

    // ===== SORTED DATA =====
    const sortedPO = useMemo(() => {
        const sorted = [...filteredPO];
        const { key, direction } = sortConfig;
        sorted.sort((a, b) => {
            const dateA = parseTanggal(a[key]);
            const dateB = parseTanggal(b[key]);
            const valA = dateA ? dateA.getTime() : 0;
            const valB = dateB ? dateB.getTime() : 0;
            return direction === 'asc' ? valA - valB : valB - valA;
        });
        return sorted;
    }, [filteredPO, sortConfig]);

    const totalPages = Math.ceil(sortedPO.length / ROWS_PER_PAGE) || 1;
    const paginatedPO = sortedPO.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);

    const stats = useMemo(() => {
        const total = filteredPO.length;
        const totalQty = filteredPO.reduce((sum, p) => sum + (Number(p.totalQty) || 0), 0);
        const sudahKirim = filteredPO.filter(p => poKirimMap[(p.nomorPO || '').toUpperCase().trim()]).length;
        const belumKirim = total - sudahKirim;
        return { total, totalQty, sudahKirim, belumKirim };
    }, [filteredPO, poKirimMap]);

    const handleUserIdChange = (userId, formType = 'add') => {
        const personil = daftarPersonil.find(p => p.userid === userId || p.uid === userId || p.id === userId);
        if (formType === 'add') {
            setAddForm(prev => ({ ...prev, userid: personil?.userid || userId, namaPersonil: personil?.nama || '', role: personil?.role || '', area: personil?.area || prev.area }));
        } else {
            setEditForm(prev => ({ ...prev, userid: personil?.userid || userId, namaPersonil: personil?.nama || '', role: personil?.role || '', area: personil?.area || prev.area }));
        }
    };

    const recalcTotals = (updated, setTotals) => {
        const totals = calculateAllTotals(updated);
        setTotals(totals);
        updated.totalUHT = totals.totalUHT; updated.totalBotolCair = totals.totalBotolCair;
        updated.totalYogurt = totals.totalYogurt; updated.totalQty = totals.totalQty;
    };

    const handleAddFormChange = (field, value) => {
        setAddForm(prev => {
            const updated = { ...prev, [field]: value };
            if (field.startsWith('uht') || field.startsWith('botol') || field.startsWith('yogurt')) recalcTotals(updated, setAddTotals);
            if (field === 'tanggalPembuatanPO') { const d = parseTanggal(value); if (d) { updated.bulan = getNamaBulan(d); updated.tahun = d.getFullYear(); } }
            return updated;
        });
    };

    const handleEditFormChange = (field, value) => {
        setEditForm(prev => {
            const updated = { ...prev, [field]: value };
            if (field.startsWith('uht') || field.startsWith('botol') || field.startsWith('yogurt')) recalcTotals(updated, setEditTotals);
            if (field === 'tanggalPembuatanPO') { const d = parseTanggal(value); if (d) { updated.bulan = getNamaBulan(d); updated.tahun = d.getFullYear(); } }
            return updated;
        });
    };

    const handleFotoUpload = (e, formType = 'add') => {
        const file = e.target.files[0]; if (!file) return;
        if (!file.type.startsWith('image/')) { toast.error('File harus berupa gambar.'); return; }
        if (file.size > 5 * 1024 * 1024) { toast.error('Ukuran file maksimal 5MB.'); return; }
        const reader = new FileReader();
        reader.onload = (ev) => {
            if (formType === 'add') setAddForm(prev => ({ ...prev, fotoSuratPO: ev.target.result }));
            else setEditForm(prev => ({ ...prev, fotoSuratPO: ev.target.result }));
        };
        reader.readAsDataURL(file);
    };

    const openAddDialog = () => {
        if (isViewer) { toast.error('Viewer tidak memiliki akses untuk menambah PO.'); return; }
        setAddForm({ ...EMPTY_FORM, tanggalPembuatanPO: formatTanggal(new Date()), userid: currentUser?.userid || '', namaPersonil: currentUser?.nama || '', role: currentUser?.role || '', area: currentUser?.area || '' });
        setAddTotals({ totalUHT: 0, totalBotolCair: 0, totalYogurt: 0, totalQty: 0 });
        setAddError(''); setAddDialogOpen(true);
    };

    const handleSaveAddPO = async () => {
        setAddError('');
        if (!addForm.nomorPO || !addForm.namaSekolah || !addForm.namaKantin || !addForm.tanggalPembuatanPO) {
            setAddError('Nomor PO, Nama Sekolah, Nama Kantin, dan Tanggal PO wajib diisi!'); return;
        }
        setAddLoading(true);
        try {
            const totals = calculateAllTotals(addForm);
            await set(push(ref(db, 'po_data')), { ...addForm, ...totals, timestamp: new Date().toISOString(), namaCreatorPO: currentUser?.nama || '', useridCreatorPO: currentUser?.userid || '', createdAt: new Date().toISOString() });
            toast.success(`PO ${addForm.nomorPO} berhasil ditambahkan!`);
            setAddDialogOpen(false); setAddForm(EMPTY_FORM);
        } catch (err) { setAddError('Gagal menyimpan: ' + err.message); }
        finally { setAddLoading(false); }
    };

    const openEditDialog = (po) => {
        if (isViewer) { toast.error('Viewer tidak memiliki akses untuk mengedit PO.'); return; }
        setEditId(po.id); setEditForm({ ...po });
        setEditTotals(calculateAllTotals(po));
        setEditError(''); setEditDialogOpen(true);
    };

    const handleSaveEditPO = async () => {
        setEditError('');
        if (!editForm.nomorPO || !editForm.namaSekolah || !editForm.namaKantin || !editForm.tanggalPembuatanPO) {
            setEditError('Nomor PO, Nama Sekolah, Nama Kantin, dan Tanggal PO wajib diisi!'); return;
        }
        setEditLoading(true);
        try {
            const totals = calculateAllTotals(editForm);
            await update(ref(db, `po_data/${editId}`), { ...editForm, ...totals, updatedAt: new Date().toISOString(), updatedBy: currentUser?.nama || '' });
            toast.success(`PO ${editForm.nomorPO} berhasil diupdate!`);
            setEditDialogOpen(false);
        } catch (err) { setEditError('Gagal mengupdate: ' + err.message); }
        finally { setEditLoading(false); }
    };

    const handleDownloadTemplate = () => {
        const headers = PO_COLUMNS.map(c => c.excel);
        const ws = XLSX.utils.aoa_to_sheet([headers]);
        ws['!cols'] = PO_COLUMNS.map(c => ({ wch: Math.max(15, c.excel.length + 2) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Template PO Order');
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), 'Template_PO_Order_Indomilk.xlsx');
        toast.success('Template berhasil di-download!');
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
                const mapping = buildPOMapping();
                const mappedData = jsonData.map((row) => {
                    const mapped = {};
                    Object.keys(row).forEach(header => { const key = mapping[normalizeHeader(header)]; if (key) mapped[key] = row[header]; });
                    const totals = calculateAllTotals(mapped);
                    Object.assign(mapped, totals);
                    if (mapped.tanggalPembuatanPO) { const d = parseTanggal(mapped.tanggalPembuatanPO); if (d) { if (!mapped.bulan) mapped.bulan = getNamaBulan(d); if (!mapped.tahun) mapped.tahun = d.getFullYear(); } }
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
        try {
            const poRef = ref(db, 'po_data');
            for (let i = 0; i < previewData.length; i++) {
                await set(push(poRef), { ...previewData[i], namaCreatorPO: currentUser?.nama || '', useridCreatorPO: currentUser?.userid || '', createdAt: new Date().toISOString() });
                setUploadProgress(Math.round(((i + 1) / previewData.length) * 100));
            }
            toast.success(`${previewData.length} data PO berhasil disimpan!`);
            setUploadDialogOpen(false); setPreviewData([]); setPage(1);
        } catch (err) { setUploadError('Gagal menyimpan: ' + err.message); }
        finally { setUploading(false); }
    };

    const handleDelete = async (id) => {
        if (isViewer) { toast.error('Viewer tidak memiliki akses untuk menghapus data.'); return; }
        if (window.confirm('Yakin ingin menghapus data PO ini?')) {
            try { await remove(ref(db, `po_data/${id}`)); toast.success('Data PO berhasil dihapus!'); } catch { toast.error('Gagal menghapus data.'); }
        }
    };

    const triggerExport = () => {
        const dataToExport = filteredPO;
        if (dataToExport.length === 0) { toast.error('Tidak ada data untuk di-export.'); return; }
        setConfirmExportInfo({ count: dataToExport.length, isFiltered: activeFilterCount > 0 });
        setConfirmExportOpen(true);
    };

    const executeExport = async () => {
        setConfirmExportOpen(false);
        setExportLoading(true); setExportProgress(0); setExportDone(false);
        try {
            for (let i = 0; i <= 50; i++) { await new Promise(r => setTimeout(r, 8)); setExportProgress(i); }
            const dataToExport = filteredPO;
            const headers = [
                ...PO_COLUMNS.map(c => c.excel),
                'TOTAL UHT', 'TOTAL BOTOL CAIR', 'TOTAL YOGURT', 'TOTAL QTY'
            ];
            const rows = dataToExport.map(p => {
                const row = PO_COLUMNS.map(col => {
                    const value = p[col.key];
                    if ((col.type === 'date' || col.type === 'datetime') && value) return toDMY(value);
                    if (col.type === 'number') return Number(value) || 0;
                    return value ?? '';
                });
                const tUHT = Number(sumKeys(p, TOTAL_COLUMNS[0].keys)) || 0;
                const tBotol = Number(sumKeys(p, TOTAL_COLUMNS[1].keys)) || 0;
                const tYogurt = Number(sumKeys(p, TOTAL_COLUMNS[2].keys)) || 0;
                const tQty = Number(p.totalQty) || (tUHT + tBotol + tYogurt);
                return [...row, tUHT, tBotol, tYogurt, tQty];
            });
            const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
            ws['!cols'] = headers.map(h => ({ wch: Math.max(14, String(h).length + 2) }));
            const qtyKeys = PO_COLUMNS.map(c => c.type);
            for (let r = 1; r <= rows.length; r++) {
                for (let c = 0; c < headers.length; c++) {
                    const isTotalCol = c >= headers.length - 4;
                    const isQtyCol = qtyKeys[c] === 'number';
                    if (isTotalCol || isQtyCol) {
                        const cellRef = XLSX.utils.encode_cell({ r, c });
                        if (ws[cellRef]) ws[cellRef].t = 'n';
                    }
                }
            }
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Data PO');
            const filterSuffix = activeFilterCount > 0 ? '_Filtered' : '';
            saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), `Data_PO${filterSuffix}_${new Date().toISOString().split('T')[0]}.xlsx`);
            for (let i = 50; i <= 100; i++) { await new Promise(r => setTimeout(r, 8)); setExportProgress(i); }
            setExportDone(true);
            toast.success(`✅ Berhasil export ${dataToExport.length} data PO!${activeFilterCount > 0 ? ' (sesuai filter)' : ''}`);
            setTimeout(() => { setExportLoading(false); setExportProgress(0); setExportDone(false); }, 1000);
        } catch (err) {
            setExportLoading(false); setExportProgress(0);
            toast.error('Gagal export: ' + err.message);
        }
    };

    const formatDate = (dateStr) => { if (!dateStr) return '-'; return toDMY(dateStr); };

    const renderCellValue = (col, value) => {
        if (value === null || value === undefined || value === '') return <span style={{ color: '#cbd5e1', fontSize: '0.75rem' }}>-</span>;
        if (col.type === 'currency') return <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#10b981' }}>{formatCurrency(value)}</span>;
        if (col.type === 'date' || col.type === 'datetime') return <span style={{ fontSize: '0.75rem' }}>{formatDate(value)}</span>;
        if (col.type === 'url' && typeof value === 'string' && value.startsWith('http')) {
            return (
                <Box component="img" src={value} alt={col.label} onClick={() => setImagePreview(value)}
                    sx={{ width: 40, height: 40, objectFit: 'cover', borderRadius: '6px', cursor: 'pointer', border: '1px solid #e5e7eb', '&:hover': { opacity: 0.8, transform: 'scale(1.15)' }, transition: 'all 0.2s', display: 'block' }}
                    onError={(e) => { e.target.style.display = 'none'; }} />
            );
        }
        if (col.type === 'number') {
            const num = Number(value);
            if (isNaN(num)) return <span style={{ fontSize: '0.75rem' }}>{value}</span>;
            return <span style={{ fontSize: '0.75rem', fontWeight: num > 0 ? 600 : 400, color: num > 0 ? '#374151' : '#9ca3af' }}>{num.toLocaleString('en-US')}</span>;
        }
        const strVal = String(value);
        if (strVal.length > 28) return <Tooltip title={strVal} arrow placement="top"><span style={{ cursor: 'help', fontSize: '0.75rem' }}>{strVal.substring(0, 28)}...</span></Tooltip>;
        return <span style={{ fontSize: '0.75rem' }}>{strVal}</span>;
    };

    const colMinWidth = (col) => {
        if (col.type === 'currency') return 90;
        if (col.type === 'number') return 70;
        if (col.type === 'date' || col.type === 'datetime') return 100;
        if (col.type === 'url') return 60;
        return 100;
    };

    const fieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 999, bgcolor: 'background.paper' } };
    const formFieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 2 } };

    const renderFilterField = (fieldKey) => {
        const commonSx = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 999, bgcolor: 'background.paper' } };
        switch (fieldKey) {
            case 'namaKantin':
                return <TextField fullWidth size="small" placeholder="Nama Kantin" value={filterDraft.namaKantin} onChange={(e) => handleFilterChange('namaKantin', e.target.value)} sx={commonSx} slotProps={{ input: { startAdornment: (<InputAdornment position="start"><MapPin size={15} color="#9ca3af" /></InputAdornment>) } }} />;
            case 'namaSekolah':
                return <TextField fullWidth size="small" placeholder="Nama Sekolah" value={filterDraft.namaSekolah} onChange={(e) => handleFilterChange('namaSekolah', e.target.value)} sx={commonSx} slotProps={{ input: { startAdornment: (<InputAdornment position="start"><Building2 size={15} color="#9ca3af" /></InputAdornment>) } }} />;
            case 'area':
                return <TextField fullWidth size="small" placeholder="Area" value={filterDraft.area} onChange={(e) => handleFilterChange('area', e.target.value)} sx={commonSx} slotProps={{ input: { startAdornment: (<InputAdornment position="start"><Store size={15} color="#9ca3af" /></InputAdornment>) } }} />;
            case 'namaPersonil':
                return <TextField fullWidth size="small" placeholder="Nama Personil" value={filterDraft.namaPersonil} onChange={(e) => handleFilterChange('namaPersonil', e.target.value)} sx={commonSx} slotProps={{ input: { startAdornment: (<InputAdornment position="start"><User size={15} color="#9ca3af" /></InputAdornment>) } }} />;
            case 'userid':
                return <TextField fullWidth size="small" placeholder="User ID" value={filterDraft.userid} onChange={(e) => handleFilterChange('userid', e.target.value)} sx={commonSx} slotProps={{ input: { startAdornment: (<InputAdornment position="start"><BadgeCheck size={15} color="#9ca3af" /></InputAdornment>) } }} />;
            case 'role':
                return <FormControl fullWidth size="small"><Select value={filterDraft.role} onChange={(e) => handleFilterChange('role', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled><Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Users size={14} color="#9ca3af" /> Role</Box></MenuItem><MenuItem value="SPG">SPG</MenuItem><MenuItem value="TEAMLEADER">Team Leader</MenuItem><MenuItem value="MD">MD</MenuItem><MenuItem value="SUPERVISOR">Supervisor</MenuItem></Select></FormControl>;
            case 'nomorPO':
                return <TextField fullWidth size="small" placeholder="Nomor PO" value={filterDraft.nomorPO} onChange={(e) => handleFilterChange('nomorPO', e.target.value)} sx={commonSx} slotProps={{ input: { startAdornment: (<InputAdornment position="start"><FileText size={15} color="#9ca3af" /></InputAdornment>) } }} />;
            case 'status':
                return <FormControl fullWidth size="small"><Select value={filterDraft.status} onChange={(e) => handleFilterChange('status', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled><Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Truck size={14} color="#9ca3af" /> Status Kirim</Box></MenuItem><MenuItem value="sudah">Sudah Dikirim</MenuItem><MenuItem value="belum">Belum Dikirim</MenuItem></Select></FormControl>;
            case 'tahun':
                return <FormControl fullWidth size="small"><Select value={filterDraft.tahun} onChange={(e) => handleFilterChange('tahun', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled><Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Calendar size={14} color="#9ca3af" /> Tahun</Box></MenuItem>{[2024, 2025, 2026, 2027].map(y => <MenuItem key={y} value={y}>{y}</MenuItem>)}</Select></FormControl>;
            case 'bulan':
                return <FormControl fullWidth size="small"><Select value={filterDraft.bulan} onChange={(e) => handleFilterChange('bulan', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled><Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><CalendarDays size={14} color="#9ca3af" /> Bulan</Box></MenuItem>{['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'].map(m => <MenuItem key={m} value={m}>{m}</MenuItem>)}</Select></FormControl>;
            case 'tanggalDari':
                return <TextField fullWidth size="small" type="date" value={filterDraft.tanggalDari} onChange={(e) => handleFilterChange('tanggalDari', e.target.value)} slotProps={{ inputLabel: { shrink: true }, input: { startAdornment: (<InputAdornment position="start"><Clock size={15} color="#9ca3af" /></InputAdornment>) } }} sx={commonSx} />;
            case 'tanggalSampai':
                return <TextField fullWidth size="small" type="date" value={filterDraft.tanggalSampai} onChange={(e) => handleFilterChange('tanggalSampai', e.target.value)} slotProps={{ inputLabel: { shrink: true }, input: { startAdornment: (<InputAdornment position="start"><Clock size={15} color="#9ca3af" /></InputAdornment>) } }} sx={commonSx} />;
            default:
                return null;
        }
    };

    const renderFormSection = (form, onFormChange, onUserIdChange, totals, onFotoUpload, error, loading, onSave, onCancel, title, personilList) => (
        <>
            <DialogTitle sx={{ bgcolor: '#10b981', color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Plus size={20} /> {title}</Box>
                <IconButton size="small" onClick={onCancel} sx={{ color: 'white' }}><X size={20} /></IconButton>
            </DialogTitle>
            <DialogContent dividers sx={{ maxHeight: 600, overflow: 'auto' }}>
                {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#3b82f6', mb: 1.5, mt: 1 }}>📋 Informasi Dasar</Typography>
                <Grid container spacing={1.5}>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nomor PO *" value={form.nomorPO} onChange={(e) => onFormChange('nomorPO', e.target.value)} required sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Tanggal PO *" type="date" value={form.tanggalPembuatanPO} onChange={(e) => onFormChange('tanggalPembuatanPO', e.target.value)} required slotProps={{ inputLabel: { shrink: true } }} sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nama Sekolah *" value={form.namaSekolah} onChange={(e) => onFormChange('namaSekolah', e.target.value)} required sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nama Kantin *" value={form.namaKantin} onChange={(e) => onFormChange('namaKantin', e.target.value)} required sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                        <FormControl fullWidth size="small" sx={formFieldStyle}>
                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5, ml: 1.5 }}>User ID *</Typography>
                            <Select value={form.userid || ''} onChange={(e) => onUserIdChange(e.target.value)} displayEmpty sx={{ borderRadius: 2 }}>
                                <MenuItem value="" disabled>-- Pilih User ID --</MenuItem>
                                {personilList.map(p => (<MenuItem key={p.id} value={p.userid || p.uid || p.id}>{p.userid || p.uid} - {p.nama || '-'} ({p.role || '-'})</MenuItem>))}
                            </Select>
                        </FormControl>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nama Personil" value={form.namaPersonil} disabled sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Role" value={form.role} disabled sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Area" value={form.area} onChange={(e) => onFormChange('area', e.target.value)} sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Estimasi Pengiriman" type="date" value={form.estimasiPengiriman} onChange={(e) => onFormChange('estimasiPengiriman', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={formFieldStyle} /></Grid>
                    <Grid size={12}>
                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Foto Surat PO</Typography>
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                            <Button variant="outlined" size="small" component="label" startIcon={<ImageIcon size={16} />} sx={{ borderRadius: 2, borderColor: '#d1d5db' }}>
                                Upload Foto<input type="file" hidden accept="image/*" onChange={(e) => onFotoUpload(e)} />
                            </Button>
                            {form.fotoSuratPO && (<>
                                <Box component="img" src={form.fotoSuratPO} alt="Preview" onClick={() => setImagePreview(form.fotoSuratPO)} sx={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.8 } }} />
                                <Button size="small" onClick={() => onFormChange('fotoSuratPO', '')} sx={{ color: '#ef4444', minWidth: 'auto' }}><X size={14} /></Button>
                            </>)}
                        </Box>
                    </Grid>
                </Grid>
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#10b981', mb: 1.5, mt: 3 }}>🥛 Qty Produk UHT</Typography>
                <Grid container spacing={1.5}>
                    {['uhtCokelat', 'uhtCokelatLess', 'uhtStroberi', 'uhtVanila', 'uhtFullCream'].map(key => (
                        <Grid size={{ xs: 12, sm: 6, md: 4 }} key={key}>
                            <TextField fullWidth size="small" type="number" label={PO_COLUMNS.find(c => c.key === key)?.label || key} value={form[key] || 0} onChange={(e) => onFormChange(key, Number(e.target.value) || 0)} inputProps={{ min: 0 }} sx={formFieldStyle} />
                        </Grid>
                    ))}
                    <Grid size={12}><Paper sx={{ p: 1.5, bgcolor: '#f0fdf4', borderRadius: 2, border: '1px solid #bbf7d0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#065f46' }}>Total UHT:</Typography><Typography sx={{ fontSize: '1.1rem', fontWeight: 700, color: '#10b981' }}>{totals.totalUHT}</Typography></Paper></Grid>
                </Grid>
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#3b82f6', mb: 1.5, mt: 3 }}>🍼 Qty Produk Botol Cair</Typography>
                <Grid container spacing={1.5}>
                    {['botolStroberi', 'botolCokelat', 'botolMelon'].map(key => (
                        <Grid size={{ xs: 12, sm: 6, md: 4 }} key={key}>
                            <TextField fullWidth size="small" type="number" label={PO_COLUMNS.find(c => c.key === key)?.label || key} value={form[key] || 0} onChange={(e) => onFormChange(key, Number(e.target.value) || 0)} inputProps={{ min: 0 }} sx={formFieldStyle} />
                        </Grid>
                    ))}
                    <Grid size={12}><Paper sx={{ p: 1.5, bgcolor: '#eff6ff', borderRadius: 2, border: '1px solid #bfdbfe', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#1e3a8a' }}>Total Botol Cair:</Typography><Typography sx={{ fontSize: '1.1rem', fontWeight: 700, color: '#3b82f6' }}>{totals.totalBotolCair}</Typography></Paper></Grid>
                </Grid>
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#f59e0b', mb: 1.5, mt: 3 }}>🥤 Qty Produk Yogurt</Typography>
                <Grid container spacing={1.5}>
                    {['yogurtOriginal', 'yogurtBlueberry', 'yogurtStrawberry'].map(key => (
                        <Grid size={{ xs: 12, sm: 6, md: 4 }} key={key}>
                            <TextField fullWidth size="small" type="number" label={PO_COLUMNS.find(c => c.key === key)?.label || key} value={form[key] || 0} onChange={(e) => onFormChange(key, Number(e.target.value) || 0)} inputProps={{ min: 0 }} sx={formFieldStyle} />
                        </Grid>
                    ))}
                    <Grid size={12}><Paper sx={{ p: 1.5, bgcolor: '#fffbeb', borderRadius: 2, border: '1px solid #fde68a', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#92400e' }}>Total Yogurt:</Typography><Typography sx={{ fontSize: '1.1rem', fontWeight: 700, color: '#f59e0b' }}>{totals.totalYogurt}</Typography></Paper></Grid>
                </Grid>
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '1rem', color: '#8b5cf6', mb: 1.5, mt: 3 }}>📊 Grand Total</Typography>
                <Paper sx={{ p: 2, bgcolor: '#f5f3ff', borderRadius: 2, border: '2px solid #c4b5fd', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontSize: '1rem', fontWeight: 700, color: '#5b21b6' }}>TOTAL QTY:</Typography><Typography sx={{ fontSize: '1.5rem', fontWeight: 800, color: '#8b5cf6' }}>{totals.totalQty}</Typography></Paper>
            </DialogContent>
            <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                <Button onClick={onCancel} disabled={loading} sx={{ borderRadius: 999, color: '#6b7280' }}>Batal</Button>
                <Button variant="contained" onClick={onSave} disabled={loading} startIcon={loading ? <CircularProgress size={16} /> : <Save size={16} />} sx={{ bgcolor: '#10b981', '&:hover': { bgcolor: '#059669' }, borderRadius: 999, px: 2.5 }}>{loading ? 'Menyimpan...' : 'Simpan PO'}</Button>
            </DialogActions>
        </>
    );

    if (loading) {
        return (<Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}><CircularProgress size={40} sx={{ color: '#3b82f6' }} /></Box>);
    }

    return (
        <Box sx={{ width: '100%', maxWidth: '100%', position: 'relative' }}>
            {exportLoading && (
                <Box sx={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, bgcolor: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'fadeIn 0.3s ease-in-out' }}>
                    <Paper sx={{ p: 4, borderRadius: 3, minWidth: 380, textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', animation: 'popIn 0.4s cubic-bezier(0.68, -0.55, 0.265, 1.55)' }}>
                        {exportDone ? (
                            <>
                                <Box sx={{ width: 80, height: 80, borderRadius: '50%', bgcolor: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', mx: 'auto', mb: 2, animation: 'scaleIn 0.5s cubic-bezier(0.68, -0.55, 0.265, 1.55)' }}>
                                    <Check size={40} color="white" strokeWidth={3} />
                                </Box>
                                <Typography variant="h6" sx={{ fontWeight: 700, color: '#10b981', mb: 0.5 }}>Export Berhasil!</Typography>
                                <Typography sx={{ fontSize: '0.85rem', color: '#6b7280' }}>File Excel sudah di-download</Typography>
                            </>
                        ) : (
                            <>
                                <Box sx={{ width: 80, height: 80, borderRadius: '50%', border: '4px solid #e5e7eb', borderTop: '4px solid #3b82f6', mx: 'auto', mb: 2, animation: 'spin 1s linear infinite' }} />
                                <Typography variant="h6" sx={{ fontWeight: 700, color: '#1e293b', mb: 0.5 }}>Memproses Export...</Typography>
                                <Typography sx={{ fontSize: '0.85rem', color: '#6b7280', mb: 2 }}>Menyiapkan {filteredPO.length} data PO</Typography>
                                <Box sx={{ width: '100%', mb: 1 }}>
                                    <LinearProgress variant="determinate" value={exportProgress} sx={{ height: 10, borderRadius: 5, bgcolor: '#e5e7eb', '& .MuiLinearProgress-bar': { borderRadius: 5, background: 'linear-gradient(90deg, #3b82f6 0%, #10b981 100%)' } }} />
                                </Box>
                                <Typography sx={{ fontSize: '0.75rem', color: '#9ca3af', fontWeight: 600 }}>{exportProgress}%</Typography>
                            </>
                        )}
                    </Paper>
                    <style>{`
                        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
                        @keyframes popIn { 0% { transform: scale(0.5); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
                        @keyframes scaleIn { 0% { transform: scale(0); } 60% { transform: scale(1.2); } 100% { transform: scale(1); } }
                        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
                    `}</style>
                </Box>
            )}

            <Dialog open={confirmExportOpen} onClose={() => setConfirmExportOpen(false)} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: 3, overflow: 'hidden' } }}>
                <Box sx={{ p: 3, textAlign: 'center' }}>
                    <Box sx={{ width: 70, height: 70, borderRadius: '50%', bgcolor: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', mx: 'auto', mb: 2 }}>
                        <FileDown size={32} color="#3b82f6" />
                    </Box>
                    <Typography variant="h6" sx={{ fontWeight: 700, color: '#1e293b', mb: 1 }}>
                        {confirmExportInfo.count} data telah ditemukan
                    </Typography>
                    <Typography sx={{ fontSize: '0.85rem', color: '#6b7280', mb: 2 }}>
                        {confirmExportInfo.isFiltered ? 'Data sesuai filter aktif akan di-export.' : 'Semua data PO akan di-export.'}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
                        <Button variant="outlined" onClick={() => setConfirmExportOpen(false)} sx={{ borderRadius: 999, px: 3, borderColor: '#d1d5db', color: '#6b7280' }}>Batal</Button>
                        <Button variant="contained" onClick={executeExport} sx={{ borderRadius: 999, px: 3, bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' } }}>Export</Button>
                    </Box>
                </Box>
            </Dialog>

            <Dialog open={filterAppliedDialog} onClose={() => setFilterAppliedDialog(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ bgcolor: '#10b981', color: 'white', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1, py: 1.5 }}>
                    <Check size={22} /> Filter Berhasil Diterapkan
                </DialogTitle>
                <DialogContent dividers sx={{ p: 3 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, p: 2, bgcolor: '#f0fdf4', borderRadius: 2, border: '1px solid #bbf7d0' }}>
                        <Box sx={{ width: 56, height: 56, borderRadius: 2, flexShrink: 0, background: '#10b98120', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Filter size={28} color="#10b981" />
                        </Box>
                        <Box>
                            <Typography sx={{ fontWeight: 700, fontSize: '1.1rem', color: '#065f46' }}>{filteredPO.length} data ditemukan</Typography>
                            <Typography sx={{ fontSize: '0.82rem', color: '#6b7280' }}>dari total {poData.length} data PO</Typography>
                        </Box>
                    </Box>
                    <Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', mb: 1 }}>Filter Aktif ({filterAppliedInfo.count}):</Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 2 }}>
                        {filterAppliedInfo.filters.length > 0 ? filterAppliedInfo.filters.map((f, idx) => (
                            <Chip key={idx} label={f} size="small" sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 500, fontSize: '0.75rem', height: 28, borderRadius: 999 }} />
                        )) : <Typography sx={{ fontSize: '0.85rem', color: '#9ca3af', fontStyle: 'italic' }}>Tidak ada filter aktif</Typography>}
                    </Box>
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    <Button onClick={() => setFilterAppliedDialog(false)} variant="contained" sx={{ bgcolor: '#10b981', '&:hover': { bgcolor: '#059669' }, borderRadius: 999, px: 3 }}>OK, Mengerti</Button>
                </DialogActions>
            </Dialog>

            <Box sx={{ mb: 2 }}><Typography sx={{ fontSize: '0.78rem', color: '#6b7280' }}>Home &gt; <span style={{ color: '#111827', fontWeight: 500 }}>PO Management</span></Typography></Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2.5, flexWrap: 'wrap', gap: 1.5 }}>
                <Box>
                    <Typography variant="h4" sx={{ color: '#111827' }}>Purchase Order</Typography>
                    {isViewer && (
                        <Chip icon={<Lock size={12} />} label="Mode Viewer (Read-Only)" size="small" sx={{ mt: 0.5, height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999, bgcolor: '#fef3c7', color: '#92400e' }} />
                    )}
                </Box>
            </Box>

            {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

            <Paper sx={{ p: 3, mb: 2, bgcolor: 'white', borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                    {!isViewer && (
                        <Button variant="contained" size="small" startIcon={<Plus size={16} />} onClick={openAddDialog} sx={{ bgcolor: '#10b981', '&:hover': { bgcolor: '#059669' }, borderRadius: 999, px: 2 }}>Tambah PO</Button>
                    )}
                    {!isViewer && (
                        <Button variant="outlined" size="small" startIcon={<Download size={15} />} onClick={handleDownloadTemplate} sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>Template</Button>
                    )}
                    <Button variant="contained" size="small" startIcon={<FileDown size={15} />} onClick={triggerExport} disabled={filteredPO.length === 0 || exportLoading} sx={{ bgcolor: '#10b981', color: 'white', '&:hover': { bgcolor: '#059669' }, borderRadius: 999, px: 2 }}>
                        Export {activeFilterCount > 0 && `(${filteredPO.length})`}
                    </Button>
                    {!isViewer && (
                        <Button variant="contained" size="small" startIcon={<Upload size={16} />} onClick={() => setUploadDialogOpen(true)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2 }}>Upload Excel</Button>
                    )}
                    <Button variant="outlined" size="small" startIcon={<Columns3 size={15} />} endIcon={<ChevronDown size={14} />} onClick={(e) => setColumnAnchor(e.currentTarget)} sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>Kolom ({visibleKeys.length}/{PO_COLUMNS.length})</Button>
                </Box>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5, alignItems: 'center' }}>
                    <PillButton icon={Filter} label="Filter" badge={activeFilterCount} color="primary" onClick={() => setFilterOpen(!filterOpen)} endIcon={filterOpen ? ChevronUp : ChevronDown} />
                    {activeFilterCount > 0 && (<Chip label={`${filteredPO.length} data ditemukan`} size="small" sx={{ height: 26, fontSize: '0.72rem', fontWeight: 600, borderRadius: 999, bgcolor: '#10b981', color: 'white' }} />)}
                </Box>
                {activeFilterCount > 0 && (
                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mb: 1.5 }}>
                        {Object.entries(activeFilter).map(([key, value]) => {
                            if (value === '' || value === null || value === undefined) return null;
                            const labelMap = { namaKantin: 'Kantin', namaSekolah: 'Sekolah', area: 'Area', namaPersonil: 'Personil', userid: 'User ID', role: 'Role', nomorPO: 'No. PO', bulan: 'Bulan', tahun: 'Tahun', tanggalDari: 'Dari', tanggalSampai: 'Sampai', status: 'Status' };
                            return <Chip key={key} label={`${labelMap[key] || key}: ${value}`} size="small" onDelete={() => handleFilterChange(key, '')} sx={{ bgcolor: 'rgba(59,130,246,0.08)', color: '#3b82f6', fontWeight: 500, fontSize: '0.72rem', height: 26, borderRadius: 999, border: '1px solid rgba(59,130,246,0.2)' }} />;
                        })}
                    </Box>
                )}
                <Collapse in={filterOpen}>
                    <Box sx={{ pt: 2, borderTop: '1px solid', borderColor: 'divider', mt: 1 }}>
                        <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                            {FILTER_CATEGORIES.map((cat) => {
                                const CatIcon = cat.icon;
                                const isActive = filterCategory === cat.key;
                                const count = categoryFilterCount[cat.key] || 0;
                                return (
                                    <Button
                                        key={cat.key}
                                        onClick={() => setFilterCategory(cat.key)}
                                        size="small"
                                        variant={isActive ? 'contained' : 'outlined'}
                                        startIcon={<CatIcon size={15} />}
                                        sx={{
                                            borderRadius: 999, px: 2, py: 0.6, textTransform: 'none', fontWeight: 600, fontSize: '0.82rem',
                                            bgcolor: isActive ? '#3b82f6' : 'white',
                                            color: isActive ? 'white' : '#374151',
                                            borderColor: isActive ? '#3b82f6' : '#d1d5db',
                                            '&:hover': { bgcolor: isActive ? '#2563eb' : '#f9fafb' },
                                        }}
                                    >
                                        {cat.label}
                                        {count > 0 && (
                                            <Box sx={{ ml: 0.75, minWidth: 18, height: 18, borderRadius: 999, bgcolor: isActive ? 'rgba(255,255,255,0.25)' : '#10b981', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700, px: 0.5 }}>
                                                {count}
                                            </Box>
                                        )}
                                    </Button>
                                );
                            })}
                        </Box>
                        <Grid container spacing={1.5}>
                            {FILTER_CATEGORIES.find(c => c.key === filterCategory).fields.map(fieldKey => (
                                <Grid size={{ xs: 12, sm: 6, md: 3 }} key={fieldKey}>
                                    {renderFilterField(fieldKey)}
                                </Grid>
                            ))}
                        </Grid>
                        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', pt: 2, borderTop: '1px solid', borderColor: 'divider', mt: 2 }}>
                            <Button variant="outlined" size="small" startIcon={<RotateCcw size={14} />} onClick={handleResetFilter} sx={{ borderColor: '#ef4444', color: '#ef4444', borderRadius: 999 }}>Reset</Button>
                            <Button variant="contained" size="small" startIcon={<Check size={14} />} onClick={handleApplyFilter} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2.5 }}>Terapkan Filter</Button>
                        </Box>
                    </Box>
                </Collapse>
            </Paper>

            <Grid container spacing={2} sx={{ mb: 2.5 }}>
                {[
                    { label: 'Total PO', value: stats.total, color: '#3b82f6', icon: ShoppingCart },
                    { label: 'Sudah Dikirim', value: stats.sudahKirim, color: '#10b981', icon: Truck },
                    { label: 'Belum Dikirim', value: stats.belumKirim, color: '#f59e0b', icon: Clock },
                    { label: 'Total Qty Produk', value: stats.totalQty.toLocaleString('en-US'), color: '#8b5cf6', icon: Boxes },
                ].map((card) => {
                    const Icon = card.icon;
                    return (
                        <Grid size={{ xs: 6, sm: 6, md: 3 }} key={card.label}>
                            <Paper sx={{ p: 2, position: 'relative', overflow: 'hidden', width: '100%', height: '100%', border: '1px solid #e5e7eb', borderRadius: 2 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Box sx={{ minWidth: 0, flex: 1 }}>
                                        <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: '#6b7280', mb: 0.5 }}>{card.label}</Typography>
                                        <Typography sx={{ fontSize: '1.75rem', fontWeight: 700, color: card.color, lineHeight: 1.2, letterSpacing: '-0.02em' }}>{card.value}</Typography>
                                        <Typography sx={{ fontSize: '0.68rem', color: '#9ca3af', mt: 0.5 }}>{stats.total > 0 && card.label !== 'Total PO' && card.label !== 'Total Qty Produk' ? Math.round((Number(card.value) / stats.total) * 100) : ''}% dari total</Typography>
                                    </Box>
                                    <Box sx={{ width: 44, height: 44, borderRadius: 2, flexShrink: 0, background: `${card.color}10`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon size={22} color={card.color} strokeWidth={2} /></Box>
                                </Box>
                            </Paper>
                        </Grid>
                    );
                })}
            </Grid>

            <Paper sx={{ overflow: 'hidden', width: '100%', border: '1px solid #e5e7eb', borderRadius: 2, bgcolor: 'white' }}>
                <TableContainer sx={{ maxHeight: 'calc(100vh - 340px)', overflowX: 'auto', overflowY: 'auto', '&::-webkit-scrollbar': { height: 8, width: 8 }, '&::-webkit-scrollbar-thumb': { background: '#cbd5e1', borderRadius: 8 } }}>
                    <Table stickyHeader size="small" sx={{ width: '100%', tableLayout: 'auto', '& .MuiTableCell-root': { fontSize: '0.75rem', padding: '10px 14px', whiteSpace: 'nowrap', borderBottom: '1px solid #e5e7eb' } }}>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', position: 'sticky', left: 0, zIndex: 4, minWidth: 50, textAlign: 'center' }}>No</TableCell>
                                {visibleColumns.map((col) => {
                                    const isSortable = col.key === 'tanggalPembuatanPO';
                                    const isActive = sortConfig.key === col.key;
                                    return (
                                        <TableCell
                                            key={col.key}
                                            onClick={isSortable ? () => handleSort(col.key) : undefined}
                                            sx={{
                                                bgcolor: '#f9fafb',
                                                fontWeight: 600,
                                                fontSize: '0.78rem',
                                                color: isActive ? '#3b82f6' : '#374151',
                                                padding: '10px 14px',
                                                minWidth: colMinWidth(col),
                                                whiteSpace: 'normal',
                                                lineHeight: 1.3,
                                                cursor: isSortable ? 'pointer' : 'default',
                                                '&:hover': isSortable ? { bgcolor: '#f1f5f9' } : {},
                                            }}
                                        >
                                            <Tooltip title={col.excel} arrow placement="top">
                                                <span style={{ cursor: isSortable ? 'pointer' : 'help' }}>{col.label}</span>
                                            </Tooltip>
                                            {isSortable ? <SortArrow columnKey={col.key} sortConfig={sortConfig} /> : <SortIcon />}
                                        </TableCell>
                                    );
                                })}
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', textAlign: 'center', position: 'sticky', right: 0, zIndex: 4, minWidth: 100 }}>Status</TableCell>
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', textAlign: 'center', position: 'sticky', right: 0, zIndex: 4, minWidth: isViewer ? 60 : 120 }}>Aksi</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {paginatedPO.length > 0 ? paginatedPO.map((p, idx) => {
                                const kirim = poKirimMap[(p.nomorPO || '').toUpperCase().trim()];
                                return (
                                    <TableRow key={p.id} hover sx={{ '&:hover': { bgcolor: '#f9fafb' } }}>
                                        <TableCell sx={{ position: 'sticky', left: 0, zIndex: 2, background: 'white', fontWeight: 600, color: '#6b7280', textAlign: 'center' }}>{(page - 1) * ROWS_PER_PAGE + idx + 1}</TableCell>
                                        {visibleColumns.map((col) => (<TableCell key={col.key}>{renderCellValue(col, p[col.key])}</TableCell>))}
                                        <TableCell align="center" sx={{ background: 'white' }}>
                                            <Chip label={kirim ? 'Dikirim' : 'Belum'} size="small" color={kirim ? 'success' : 'default'} sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999 }} />
                                        </TableCell>
                                        <TableCell align="center" sx={{ position: 'sticky', right: 0, zIndex: 2, background: 'white', padding: '6px' }}>
                                            <Tooltip title="Detail"><IconButton size="small" onClick={() => { setSelectedPO(p); setDetailOpen(true); }} sx={{ color: '#3b82f6', padding: '4px' }}><Eye size={16} /></IconButton></Tooltip>
                                            {!isViewer && (<Tooltip title="Edit"><IconButton size="small" onClick={() => openEditDialog(p)} sx={{ color: '#f59e0b', padding: '4px' }}><Edit size={16} /></IconButton></Tooltip>)}
                                            {!isViewer && (<Tooltip title="Hapus"><IconButton size="small" onClick={() => handleDelete(p.id)} sx={{ color: '#ef4444', padding: '4px' }}><Trash2 size={16} /></IconButton></Tooltip>)}
                                        </TableCell>
                                    </TableRow>
                                );
                            }) : (<TableRow><TableCell colSpan={visibleColumns.length + 3} align="center" sx={{ py: 8, color: '#9ca3af', fontSize: '0.85rem' }}>Tidak ada data PO. Upload file Excel untuk memulai.</TableCell></TableRow>)}
                        </TableBody>
                    </Table>
                </TableContainer>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 2.5, py: 1.5, borderTop: '1px solid', borderColor: 'divider', flexWrap: 'wrap', gap: 1 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.78rem' }}>Menampilkan {sortedPO.length === 0 ? 0 : (page - 1) * ROWS_PER_PAGE + 1}-{Math.min(page * ROWS_PER_PAGE, sortedPO.length)} dari {sortedPO.length} data</Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <IconButton size="small" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}><ChevronLeft size={18} /></IconButton>
                        <Pagination count={totalPages} page={page} onChange={(e, v) => setPage(v)} size="small" color="primary" />
                        <IconButton size="small" disabled={page === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}><ChevronRight size={18} /></IconButton>
                    </Box>
                </Box>
            </Paper>

            <Box sx={{ mt: 1.25, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="caption" color="text.secondary">Halaman {page} dari {totalPages}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <Info size={13} /> Kolom: {visibleKeys.length}/{PO_COLUMNS.length} | Filter aktif: {activeFilterCount}
                    {isViewer && <Chip label="Viewer" size="small" sx={{ ml: 1, height: 18, fontSize: '0.65rem', bgcolor: '#fef3c7', color: '#92400e' }} />}
                </Typography>
            </Box>

            <Dialog open={addDialogOpen} onClose={() => !addLoading && setAddDialogOpen(false)} maxWidth="md" fullWidth>{renderFormSection(addForm, handleAddFormChange, (uid) => handleUserIdChange(uid, 'add'), addTotals, (e) => handleFotoUpload(e, 'add'), addError, addLoading, handleSaveAddPO, () => setAddDialogOpen(false), 'Tambah PO Baru', daftarPersonil)}</Dialog>
            <Dialog open={editDialogOpen} onClose={() => !editLoading && setEditDialogOpen(false)} maxWidth="md" fullWidth>{renderFormSection(editForm, handleEditFormChange, (uid) => handleUserIdChange(uid, 'edit'), editTotals, (e) => handleFotoUpload(e, 'edit'), editError, editLoading, handleSaveEditPO, () => setEditDialogOpen(false), 'Edit PO', daftarPersonil)}</Dialog>

            <Dialog open={uploadDialogOpen} onClose={() => !uploading && setUploadDialogOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}><CloudUpload size={20} /> Upload Data PO Order</DialogTitle>
                <DialogContent dividers>
                    {uploadError && <Alert severity="error" sx={{ mb: 1.5 }}>{uploadError}</Alert>}
                    {!previewData.length && !uploading && (
                        <Box>
                            <Alert severity="info" sx={{ mb: 1.5 }}><strong>Panduan:</strong> Download template ({PO_COLUMNS.length} kolom) -&gt; Isi data -&gt; Upload. Total UHT/Botol/Yogurt/Qty dihitung otomatis.</Alert>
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
                            <Alert severity="success" sx={{ mb: 1.5 }}><strong>{previewData.length} data</strong> berhasil dibaca. Total dihitung otomatis.</Alert>
                            <TableContainer sx={{ maxHeight: 250, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
                                <Table size="small" stickyHeader>
                                    <TableHead><TableRow>{['#', 'Nomor PO', 'Kantin', 'Area', 'Total Qty'].map(h => <TableCell key={h} sx={{ bgcolor: '#f9fafb', fontWeight: 600 }}>{h}</TableCell>)}</TableRow></TableHead>
                                    <TableBody>{previewData.slice(0, 20).map((row, idx) => (<TableRow key={idx}><TableCell>{idx + 1}</TableCell><TableCell>{row.nomorPO || '-'}</TableCell><TableCell>{row.namaKantin || '-'}</TableCell><TableCell>{row.area || '-'}</TableCell><TableCell>{row.totalQty}</TableCell></TableRow>))}</TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}
                    {uploading && (<Box sx={{ py: 3 }}><Typography variant="subtitle1" align="center" gutterBottom>Menyimpan data ke Firebase...</Typography><LinearProgress variant="determinate" value={uploadProgress} sx={{ my: 2, height: 8, borderRadius: 4 }} /><Typography variant="caption" color="text.secondary" align="center" display="block">{uploadProgress}% - Mohon tunggu</Typography></Box>)}
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}><Button onClick={() => setUploadDialogOpen(false)} disabled={uploading} sx={{ borderRadius: 999 }}>Batal</Button>{previewData.length > 0 && !uploading && <Button variant="contained" onClick={handleSaveToFirebase} startIcon={<Check size={16} />} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999 }}>Simpan {previewData.length} Data</Button>}</DialogActions>
            </Dialog>

            <Drawer anchor="right" open={detailOpen} onClose={() => setDetailOpen(false)} sx={{ '& .MuiDrawer-paper': { width: { xs: '100%', sm: 580, md: 680 } } }}>
                {selectedPO && (
                    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                        <Box sx={{ p: 2, background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Box><Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{selectedPO.nomorPO || 'Detail PO'}</Typography><Typography variant="caption" sx={{ opacity: 0.9 }}>{selectedPO.namaKantin} - {formatDate(selectedPO.tanggalPembuatanPO)}</Typography></Box>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                <Chip label={poKirimMap[(selectedPO.nomorPO || '').toUpperCase().trim()] ? 'Sudah Dikirim' : 'Belum Dikirim'} color={poKirimMap[(selectedPO.nomorPO || '').toUpperCase().trim()] ? 'success' : 'default'} sx={{ bgcolor: 'white', fontWeight: 700, borderRadius: 999 }} />
                                <IconButton onClick={() => setDetailOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                            </Box>
                        </Box>
                        <Box sx={{ flexGrow: 1, overflow: 'auto', p: 2 }}>
                            <Typography component="div" sx={{ mb: 1, color: '#3b82f6', fontWeight: 600 }}>SEMUA DATA ({PO_COLUMNS.length} KOLOM)</Typography>
                            <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
                                <Grid container spacing={1.5}>
                                    {PO_COLUMNS.map(col => {
                                        const val = selectedPO[col.key];
                                        if (val === null || val === undefined || val === '') return null;
                                        return (
                                            <Grid key={col.key} size={{ xs: 12, sm: col.type === 'image' || col.type === 'url' ? 4 : 6 }}>
                                                <Typography variant="caption" color="text.secondary" display="block" sx={{ fontWeight: 600 }}>{col.label}</Typography>
                                                {col.type === 'image' ? <Box component="img" src={val} alt={col.label} onClick={() => setImagePreview(val)} sx={{ width: '100%', height: 110, objectFit: 'cover', cursor: 'pointer', borderRadius: 1, border: '1px solid #e5e7eb' }} onError={(e) => { e.target.style.display = 'none'; }} />
                                                    : col.type === 'url' && typeof val === 'string' && val.startsWith('http') ? <Box component="img" src={val} alt={col.label} onClick={() => setImagePreview(val)} sx={{ width: 80, height: 80, objectFit: 'cover', cursor: 'pointer', borderRadius: 2, border: '1px solid #e5e7eb', '&:hover': { opacity: 0.85, transform: 'scale(1.05)' }, transition: 'all 0.2s', display: 'block' }} onError={(e) => { e.target.style.display = 'none'; }} />
                                                    : col.type === 'currency' ? <Typography variant="body2" fontWeight={700} color="success.main">{formatCurrency(val)}</Typography>
                                                    : col.type === 'date' || col.type === 'datetime' ? <Typography variant="body2" fontWeight={500}>{formatDate(val)}</Typography>
                                                    : col.type === 'number' ? <Typography variant="body2" fontWeight={600}>{Number(val).toLocaleString('en-US')}</Typography>
                                                    : <Typography variant="body2" fontWeight={500}>{String(val)}</Typography>}
                                            </Grid>
                                        );
                                    })}
                                </Grid>
                            </Paper>
                        </Box>
                    </Box>
                )}
            </Drawer>

            <Popover open={columnOpen} anchorEl={columnAnchor} onClose={closeColumnPopover} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { width: 340, maxHeight: 560, display: 'flex', flexDirection: 'column', borderRadius: 2, boxShadow: '0 12px 40px rgba(15,23,42,0.12)', border: '1px solid #e5e7eb' } } }}>
                <Box sx={{ p: 1.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: '#3b82f6', color: 'white' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontWeight: 600, fontSize: '0.85rem' }}>Tampilkan Kolom</Typography><IconButton size="small" onClick={closeColumnPopover} sx={{ color: 'white', width: 24, height: 24 }}><X size={16} /></IconButton></Box>
                    <Typography sx={{ fontSize: '0.68rem', opacity: 0.9, mt: 0.25 }}>{visibleKeys.length} dari {PO_COLUMNS.length} kolom aktif</Typography>
                </Box>
                <Box sx={{ p: 1, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', gap: 0.5 }}><Button size="small" variant="text" onClick={selectAllColumns} sx={{ fontSize: '0.7rem', color: '#3b82f6', minWidth: 0, px: 1 }}>Tampilkan Semua</Button><Button size="small" variant="text" onClick={clearAllColumns} sx={{ fontSize: '0.7rem', color: '#ef4444', minWidth: 0, px: 1 }}>Sembunyikan Semua</Button></Box>
                <Box sx={{ p: 1, borderBottom: '1px solid', borderColor: 'divider' }}><TextField fullWidth size="small" placeholder="Cari kolom..." value={columnSearch} onChange={(e) => setColumnSearch(e.target.value)} slotProps={{ input: { startAdornment: (<InputAdornment position="start"><SearchIcon size={14} color="#9ca3af" /></InputAdornment>) } }} sx={{ '& .MuiInputBase-root': { fontSize: '0.78rem', borderRadius: 999 } }} /></Box>
                <Box sx={{ flex: 1, overflowY: 'auto' }}>
                    {filteredColumnList.length === 0 ? (<Box sx={{ p: 3, textAlign: 'center' }}><Typography sx={{ fontSize: '0.78rem', color: '#9ca3af' }}>Tidak ada kolom ditemukan</Typography></Box>) : (
                        filteredColumnList.map((col) => {
                            const isChecked = visibleKeys.includes(col.key);
                            return (
                                <Box key={col.key} onClick={() => toggleColumn(col.key)} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.25, py: 0.75, cursor: 'pointer', borderBottom: '1px solid', borderColor: 'rgba(229,231,235,0.6)', bgcolor: isChecked ? 'rgba(59,130,246,0.04)' : 'transparent', '&:hover': { bgcolor: 'rgba(59,130,246,0.08)' } }}>
                                    <Checkbox checked={isChecked} size="small" onClick={(e) => e.stopPropagation()} onChange={() => toggleColumn(col.key)} sx={{ color: '#3b82f6', '&.Mui-checked': { color: '#3b82f6' }, p: 0.5 }} />
                                    <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontSize: '0.75rem', fontWeight: isChecked ? 600 : 400, color: isChecked ? '#111827' : '#6b7280', lineHeight: 1.3 }} noWrap>{col.label}</Typography><Typography sx={{ fontSize: '0.62rem', color: '#9ca3af' }} noWrap>{col.excel}</Typography></Box>
                                    <Chip label={col.type} size="small" sx={{ fontSize: '0.6rem', height: 18, bgcolor: 'rgba(59,130,246,0.08)', color: '#3b82f6', fontWeight: 500, borderRadius: 999 }} />
                                </Box>
                            );
                        })
                    )}
                </Box>
                <Box sx={{ p: 1.25, borderTop: '1px solid', borderColor: 'divider', bgcolor: '#f9fafb' }}><Button fullWidth variant="contained" size="small" onClick={closeColumnPopover} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, fontSize: '0.78rem', borderRadius: 999 }}>Selesai</Button></Box>
            </Popover>

            <Dialog open={!!imagePreview} onClose={() => setImagePreview(null)} maxWidth="lg">
                <IconButton onClick={() => setImagePreview(null)} sx={{ position: 'absolute', right: 8, top: 8, bgcolor: 'rgba(0,0,0,0.5)', color: 'white', zIndex: 1 }}><X size={20} /></IconButton>
                <Box component="img" src={imagePreview} sx={{ display: 'block', maxWidth: '90vw', maxHeight: '90vh' }} />
            </Dialog>
        </Box>
    );
}
