import React, { useState, useEffect, useMemo } from 'react';
import {
    Box, Typography, Button, TextField, Paper, IconButton, Checkbox,
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
    Chip, CircularProgress, Alert, Grid, InputAdornment, Dialog,
    DialogTitle, DialogContent, DialogActions,
    Tooltip, Pagination, Select, MenuItem, FormControl, Popover
} from '@mui/material';
import {
    Download, Eye, X, Info, ChevronLeft, ChevronRight,
    ChevronDown, ChevronUp,
    Truck, CheckCircle, Clock, Gift, Search as SearchIcon,
    Columns3, Edit, Save, RotateCcw, Check, Image as ImageIcon,
    Timer, AlertTriangle, Zap
} from 'lucide-react';
import { ref, onValue, update } from 'firebase/database';
import { db } from '../firebase';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { parseTanggal, formatTanggal, makeMatchKey, hitungSisaHari, tambahHari } from '../utils/tertarikPOColumns';

const ROWS_PER_PAGE = 25;
const STORAGE_KEY = 'indomilk_po_terkirim_visible_columns';

const EMPTY_FILTER = {
    nomorPO: '', namaSekolah: '', namaKantin: '', area: '',
    namaPersonil: '', bulan: '', tahun: '',
    tanggalDari: '', tanggalSampai: '', statusKompensasi: ''
};

// ===== KOLOM TABEL =====
const PO_TERKIRIM_COLUMNS = [
    { key: 'nomorPO', label: 'No. PO', type: 'text', width: 120 },
    { key: 'tanggalPembuatanPO', label: 'Tgl PO', type: 'date', width: 100 },
    { key: 'tanggalPODatang', label: 'Tgl Datang', type: 'date', width: 100 },
    { key: 'tglFakturTerbit', label: 'Tgl Faktur', type: 'date', width: 100 },
    { key: 'sisaHariBatch1', label: 'Sisa Hari', type: 'number', width: 90 },
    { key: 'namaSekolah', label: 'Sekolah', type: 'text', width: 180 },
    { key: 'namaKantin', label: 'Kantin', type: 'text', width: 150 },
    { key: 'area', label: 'Area', type: 'text', width: 120 },
    { key: 'namaPersonil', label: 'Personil', type: 'text', width: 130 },
    { key: 'totalQty', label: 'Total Qty', type: 'number', width: 80 },
    { key: 'nominalInvoice', label: 'Nominal', type: 'currency', width: 120 },
    { key: 'kompensasiDiberikan', label: 'Kompensasi', type: 'status', width: 110 },
    { key: 'jenisKompensasi', label: 'Jenis Kompensasi', type: 'text', width: 130 },
    { key: 'jumlahKompensasi', label: 'Jumlah', type: 'number', width: 80 },
    { key: 'fotoKompensasi', label: 'Foto Kompensasi', type: 'image', width: 80 },
];

// ===== JENIS KOMPENSASI =====
const JENIS_KOMPENSASI = [
    'Stiker Chiller',
    'Banner Kantin',
    'Taplak Meja',
    'Floor Mat',
    'Rak Display',
    'Uang Tunai',
    'Produk Gratis',
    'Lainnya'
];

const PillButton = ({ label, badge, onClick, color = 'default', endIcon: EndIcon }) => {
    const colorMap = {
        default: { border: '#d1d5db', color: '#374151', bg: 'white', hover: '#f9fafb' },
        primary: { border: '#3b82f6', color: '#3b82f6', bg: 'white', hover: 'rgba(59,130,246,0.04)' },
    };
    const c = colorMap[color];
    return (
        <Button onClick={onClick} variant="outlined" size="small"
            startIcon={
                <Box component="svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={c.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </Box>
            }
            endIcon={EndIcon ? (
                <Box component="svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={c.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {EndIcon === ChevronUp ? <polyline points="18 15 12 9 6 15" /> : <polyline points="6 9 12 15 18 9" />}
                </Box>
            ) : null}
            sx={{
                borderRadius: 999,
                borderColor: c.border,
                color: c.color,
                bgcolor: c.bg,
                px: 1.5,
                py: 0.6,
                fontSize: '0.82rem',
                fontWeight: 500,
                minWidth: 'auto',
                width: 'auto',
                textTransform: 'none',
                borderWidth: '1.5px',
                '&:hover': {
                    bgcolor: c.hover,
                    borderColor: c.border,
                },
            }}
        >
            {label}
            {badge !== undefined && badge > 0 && (
                <Box
                    component="span"
                    sx={{
                        ml: 0.75,
                        minWidth: 20,
                        height: 20,
                        borderRadius: 999,
                        bgcolor: '#3b82f6',
                        color: 'white',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        px: 0.5,
                        lineHeight: 1,
                    }}
                >
                    {badge}
                </Box>
            )}
        </Button>
    );
};

const SortIcon = () => (
    <Box component="svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 4, display: 'inline-block', verticalAlign: 'middle' }}>
        <path d="m7 15 5 5 5-5" /><path d="m7 9 5-5 5 5" />
    </Box>
);

export default function POTerkirim() {
    const [poData, setPoData] = useState([]);
    const [surveiData, setSurveiData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [detailOpen, setDetailOpen] = useState(false);
    const [selectedRow, setSelectedRow] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [page, setPage] = useState(1);

    const [filterOpen, setFilterOpen] = useState(true);
    const [filterDraft, setFilterDraft] = useState({ ...EMPTY_FILTER });
    const [activeFilter, setActiveFilter] = useState({ ...EMPTY_FILTER });

    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [editLoading, setEditLoading] = useState(false);
    const [editFormData, setEditFormData] = useState({});
    const [editOriginalId, setEditOriginalId] = useState('');
    const [editNotification, setEditNotification] = useState(null);

    const [visibleKeys, setVisibleKeys] = useState(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) { const parsed = JSON.parse(saved); if (Array.isArray(parsed)) return PO_TERKIRIM_COLUMNS.map(c => c.key).filter(k => parsed.includes(k)); }
        } catch { /* ignore */ }
        return PO_TERKIRIM_COLUMNS.map(c => c.key);
    });
    const [columnAnchor, setColumnAnchor] = useState(null);
    const [columnSearch, setColumnSearch] = useState('');
    const columnOpen = Boolean(columnAnchor);

    useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(visibleKeys)); } catch { /* ignore */ } }, [visibleKeys]);

    const visibleColumns = useMemo(() => PO_TERKIRIM_COLUMNS.filter(c => visibleKeys.includes(c.key)), [visibleKeys]);
    const toggleColumn = (key) => setVisibleKeys(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
    const selectAllColumns = () => setVisibleKeys(PO_TERKIRIM_COLUMNS.map(c => c.key));
    const clearAllColumns = () => setVisibleKeys([]);
    const closeColumnPopover = () => { setColumnAnchor(null); setColumnSearch(''); };

    const filteredColumnList = useMemo(() => {
        if (!columnSearch) return PO_TERKIRIM_COLUMNS;
        const q = columnSearch.toLowerCase();
        return PO_TERKIRIM_COLUMNS.filter(c => c.label.toLowerCase().includes(q));
    }, [columnSearch]);

    // ===== LOAD DATA =====
    useEffect(() => {
        setLoading(true);
        const unsubPO = onValue(ref(db, 'po_data'), (snap) => {
            const d = snap.val();
            setPoData(d ? Object.keys(d).map(k => ({ id: k, ...d[k] })) : []);
        }, (err) => { console.error(err); setError('Gagal memuat PO.'); });

        const unsubSurvei = onValue(ref(db, 'survei_data'), (snap) => {
            const d = snap.val();
            setSurveiData(d ? Object.keys(d).map(k => ({ id: k, ...d[k] })) : []);
            setLoading(false);
        }, (err) => { console.error(err); setError('Gagal memuat survei.'); setLoading(false); });

        return () => { unsubPO(); unsubSurvei(); };
    }, []);

    // ===== BUILD SURVEI MAP =====
    const surveiMap = useMemo(() => {
        const map = {};
        surveiData.forEach(s => {
            const key = makeMatchKey(s.namaSekolah, s.kantinName);
            if (!map[key]) map[key] = s;
        });
        return map;
    }, [surveiData]);

    // ===== MERGED DATA: PO Terkirim = tanggalPODatang <= today =====
    const mergedData = useMemo(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        return poData
            .filter(p => {
                const tgl = parseTanggal(p.tanggalPODatang);
                return tgl && tgl <= today;
            })
            .map(p => {
                const key = makeMatchKey(p.namaSekolah, p.namaKantin);
                const survei = surveiMap[key] || {};

                const tglPODatang = parseTanggal(p.tanggalPODatang);
                const endTgl = tglPODatang ? tambahHari(p.tanggalPODatang, 30) : '';
                const sisaHari = tglPODatang ? hitungSisaHari(endTgl) : null;

                return {
                    ...p,
                    namaPersonil: survei.namaPersonil || p.namaPersonil || '-',
                    role: survei.role || p.role || '-',
                    gradeSekolah: survei.gradeSekolah || '-',
                    tertarik: survei.tertarik || '-',
                    sisaHariBatch1: sisaHari,
                };
            })
            .sort((a, b) => {
                const da = parseTanggal(a.tanggalPODatang) || new Date(0);
                const db2 = parseTanggal(b.tanggalPODatang) || new Date(0);
                return db2 - da;
            });
    }, [poData, surveiMap]);

    // ===== FILTER =====
    const handleFilterChange = (field, value) => { setFilterDraft(prev => ({ ...prev, [field]: value })); };
    const handleApplyFilter = () => { setActiveFilter({ ...filterDraft }); setPage(1); };
    const handleResetFilter = () => { setFilterDraft({ ...EMPTY_FILTER }); setActiveFilter({ ...EMPTY_FILTER }); setPage(1); };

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
            if (f.bulan && d.bulan !== f.bulan) return false;
            if (f.tahun && String(d.tahun) !== String(f.tahun)) return false;
            if (f.statusKompensasi === 'sudah' && !d.kompensasiDiberikan) return false;
            if (f.statusKompensasi === 'belum' && d.kompensasiDiberikan) return false;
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

    // ===== STATS DENGAN KRITERIA SISA HARI BARU =====
    const stats = useMemo(() => {
        const totalTerkirim = filteredData.length;
        const sudahKompensasi = filteredData.filter(d => d.kompensasiDiberikan).length;
        const belumKompensasi = totalTerkirim - sudahKompensasi;
        const totalNominal = filteredData.reduce((sum, d) => sum + (Number(d.nominalInvoice) || 0), 0);

        // Hitung sisa hari untuk setiap PO
        const sisaHariList = filteredData
            .map(d => d.sisaHariBatch1)
            .filter(s => s !== null && s !== undefined && !isNaN(Number(s)));

        // KRITERIA BARU:
        // 1. Sisa ≥16 Hari (hijau - aman)
        // 2. Sisa 8-15 Hari (orange - perhatian)
        // 3. Sisa ≤7 Hari (merah - urgent)
        const sisa16Plus = sisaHariList.filter(s => Number(s) >= 16).length;
        const sisa8_15 = sisaHariList.filter(s => Number(s) >= 8 && Number(s) <= 15).length;
        const sisa7 = sisaHariList.filter(s => Number(s) <= 7).length;

        return { totalTerkirim, sudahKompensasi, belumKompensasi, totalNominal, sisa16Plus, sisa8_15, sisa7 };
    }, [filteredData]);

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
        setEditNotification(null);
        setEditDialogOpen(true);
    };

    const handleSaveEdit = async () => {
        setEditLoading(true);
        try {
            const payload = {
                kompensasiDiberikan: editFormData.kompensasiDiberikan,
                jenisKompensasi: editFormData.jenisKompensasi || '',
                jumlahKompensasi: Number(editFormData.jumlahKompensasi) || 0,
                fotoKompensasi: editFormData.fotoKompensasi || '',
                catatanKompensasi: editFormData.catatanKompensasi || '',
                updatedAt: new Date().toISOString(),
            };
            await update(ref(db, `po_data/${editOriginalId}`), payload);
            setEditNotification({ type: 'success', message: 'Data kompensasi berhasil diupdate!' });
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
        const exportData = filteredData.map(d => ({
            'No. PO': d.nomorPO || '',
            'Tgl PO': d.tanggalPembuatanPO || '',
            'Tgl Datang': d.tanggalPODatang || '',
            'Tgl Faktur Terbit': d.tglFakturTerbit || '',
            'Sisa Hari': d.sisaHariBatch1 ?? '-',
            'Sekolah': d.namaSekolah || '',
            'Kantin': d.namaKantin || '',
            'Area': d.area || '',
            'Personil': d.namaPersonil || '',
            'Total Qty': d.totalQty || 0,
            'Nominal': d.nominalInvoice || 0,
            'Kompensasi Diberikan': d.kompensasiDiberikan ? 'Ya' : 'Tidak',
            'Jenis Kompensasi': d.jenisKompensasi || '-',
            'Jumlah': d.jumlahKompensasi || 0,
            'Catatan': d.catatanKompensasi || '',
            'Foto': d.fotoKompensasi || '',
        }));
        const ws = XLSX.utils.json_to_sheet(exportData);
        ws['!cols'] = Object.keys(exportData[0]).map(k => ({ wch: Math.max(12, k.length + 2) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'PO Terkirim');
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), `PO_Terkirim_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    // ===== RENDER HELPERS =====
    const formatDate = (dateStr) => {
        if (!dateStr) return '-';
        const parsed = parseTanggal(dateStr);
        return parsed ? formatTanggal(parsed) : dateStr;
    };

    const formatCurrency = (val) => {
        const num = Number(val) || 0;
        return 'Rp ' + num.toLocaleString('id-ID');
    };

    // ===== HELPER: Warna & Label Sisa Hari (KRITERIA BARU) =====
    const getSisaHariStyle = (value) => {
        if (value === null || value === undefined || isNaN(Number(value))) {
            return { label: '-', color: '#9ca3af', bgcolor: '#f3f4f6' };
        }
        const num = Number(value);
        if (num >= 16) {
            // Hijau: 16 hari ke atas (aman)
            return { label: `${num} hari`, color: '#059669', bgcolor: '#d1fae5' };
        } else if (num >= 8) {
            // Orange: 8-15 hari (perhatian)
            return { label: `${num} hari`, color: '#b45309', bgcolor: '#fef3c7' };
        } else {
            // Merah: ≤7 hari (urgent)
            return { label: `${num} hari`, color: '#dc2626', bgcolor: '#fee2e2' };
        }
    };

    const renderCellValue = (col, value, row) => {
        if (value === null || value === undefined || value === '') {
            if (col.key === 'fotoKompensasi') return <span style={{ color: '#9ca3af', fontSize: '0.75rem' }}>-</span>;
            if (col.key === 'sisaHariBatch1') return <span style={{ color: '#9ca3af', fontSize: '0.75rem' }}>-</span>;
            return <span style={{ color: '#cbd5e1', fontSize: '0.75rem' }}>-</span>;
        }

        if (col.key === 'sisaHariBatch1') {
            const style = getSisaHariStyle(value);
            return (
                <Chip
                    label={style.label}
                    size="small"
                    sx={{
                        height: 22,
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        borderRadius: 999,
                        bgcolor: style.bgcolor,
                        color: style.color,
                    }}
                />
            );
        }

        if (col.key === 'kompensasiDiberikan') {
            return (
                <Chip
                    label={value ? 'Sudah' : 'Belum'}
                    size="small"
                    color={value ? 'success' : 'default'}
                    sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999 }}
                />
            );
        }

        if (col.key === 'fotoKompensasi' && typeof value === 'string' && value.startsWith('http')) {
            return (
                <Box
                    component="img"
                    src={value}
                    alt="Kompensasi"
                    onClick={() => setImagePreview(value)}
                    sx={{
                        width: 44, height: 44, objectFit: 'cover',
                        borderRadius: '6px', cursor: 'pointer',
                        border: '1px solid #e5e7eb',
                        '&:hover': { opacity: 0.8, transform: 'scale(1.15)' },
                        transition: 'all 0.2s', display: 'block',
                    }}
                    onError={(e) => { e.target.style.display = 'none'; }}
                />
            );
        }

        if (col.type === 'currency') {
            return <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#10b981' }}>{formatCurrency(value)}</span>;
        }

        if (col.type === 'date') {
            return <span style={{ fontSize: '0.75rem' }}>{formatDate(value)}</span>;
        }

        if (col.type === 'number') {
            const num = Number(value);
            return <span style={{ fontSize: '0.75rem', fontWeight: num > 0 ? 600 : 400, color: num > 0 ? '#374151' : '#9ca3af' }}>{num.toLocaleString('en-US')}</span>;
        }

        const strVal = String(value);
        if (strVal.length > 28) {
            return <Tooltip title={strVal} arrow placement="top"><span style={{ cursor: 'help', fontSize: '0.75rem' }}>{strVal.substring(0, 28)}...</span></Tooltip>;
        }
        return <span style={{ fontSize: '0.75rem' }}>{strVal}</span>;
    };

    const colMinWidth = (col) => col.width || 100;

    const fieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 999, bgcolor: 'background.paper' } };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <Box sx={{ textAlign: 'center' }}>
                    <CircularProgress size={40} sx={{ color: '#3b82f6' }} />
                    <Typography sx={{ mt: 2, color: '#6b7280', fontSize: '0.85rem' }}>Memuat data PO terkirim...</Typography>
                </Box>
            </Box>
        );
    }

    return (
        <Box sx={{ width: '100%', maxWidth: '100%' }}>
            <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontSize: '0.78rem', color: '#6b7280' }}>Home &gt; <span style={{ color: '#111827', fontWeight: 500 }}>PO Terkirim</span></Typography>
            </Box>

            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2.5, flexWrap: 'wrap', gap: 1.5 }}>
                <Box>
                    <Typography variant="h4" sx={{ color: '#111827', display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Truck size={28} color="#3b82f6" /> PO Terkirim & Kompensasi
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#6b7280', mt: 0.5 }}>
                        Tracking PO yang sudah terkirim (Tgl Datang &lt;= Today) + kompensasi untuk kantin
                    </Typography>
                </Box>
            </Box>

            {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

            {/* FILTER */}
            <Paper sx={{ p: 3, mb: 2, bgcolor: 'white', borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                    <Button variant="outlined" size="small" startIcon={<Download size={15} />} onClick={handleExport} disabled={filteredData.length === 0}
                        sx={{ borderColor: '#10b981', color: '#10b981', bgcolor: 'rgba(16,185,129,0.04)', '&:hover': { bgcolor: 'rgba(16,185,129,0.08)' }, borderRadius: 999, px: 2 }}>
                        Export Excel
                    </Button>
                    <Button variant="outlined" size="small" startIcon={<Columns3 size={15} />} endIcon={<ChevronDown size={14} />} onClick={(e) => setColumnAnchor(e.currentTarget)}
                        sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>
                        Kolom ({visibleKeys.length}/{PO_TERKIRIM_COLUMNS.length})
                    </Button>
                </Box>

                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5, alignItems: 'center' }}>
                    <PillButton label="Filter" badge={activeFilterCount} color="primary" onClick={() => setFilterOpen(!filterOpen)} endIcon={filterOpen ? ChevronUp : ChevronDown} />
                </Box>

                {activeFilterCount > 0 && (
                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mb: 1.5 }}>
                        {Object.entries(activeFilter).map(([key, value]) => {
                            if (!value) return null;
                            const labelMap = { nomorPO: 'No. PO', namaSekolah: 'Sekolah', namaKantin: 'Kantin', area: 'Area', namaPersonil: 'Personil', bulan: 'Bulan', tahun: 'Tahun', tanggalDari: 'Dari', tanggalSampai: 'Sampai', statusKompensasi: 'Status Kompensasi' };
                            return <Chip key={key} label={`${labelMap[key] || key}: ${value}`} size="small" onDelete={() => handleFilterChange(key, '')} sx={{ bgcolor: 'rgba(59,130,246,0.08)', color: '#3b82f6', fontWeight: 500, fontSize: '0.72rem', height: 26, borderRadius: 999, border: '1px solid rgba(59,130,246,0.2)' }} />;
                        })}
                    </Box>
                )}

                {filterOpen && (
                    <Box sx={{ pt: 2, borderTop: '1px solid', borderColor: 'divider', mt: 1 }}>
                        <Grid container spacing={1.5}>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="No. PO" value={filterDraft.nomorPO} onChange={(e) => handleFilterChange('nomorPO', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Nama Sekolah" value={filterDraft.namaSekolah} onChange={(e) => handleFilterChange('namaSekolah', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Nama Kantin" value={filterDraft.namaKantin} onChange={(e) => handleFilterChange('namaKantin', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Area" value={filterDraft.area} onChange={(e) => handleFilterChange('area', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Nama Personil" value={filterDraft.namaPersonil} onChange={(e) => handleFilterChange('namaPersonil', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                                <FormControl fullWidth size="small"><Select value={filterDraft.bulan} onChange={(e) => handleFilterChange('bulan', e.target.value)} displayEmpty sx={{ borderRadius: 999 }}><MenuItem value="" disabled>Bulan</MenuItem>{['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'].map(m => <MenuItem key={m} value={m}>{m}</MenuItem>)}</Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                                <FormControl fullWidth size="small"><Select value={filterDraft.tahun} onChange={(e) => handleFilterChange('tahun', e.target.value)} displayEmpty sx={{ borderRadius: 999 }}><MenuItem value="" disabled>Tahun</MenuItem>{[2024,2025,2026,2027].map(y => <MenuItem key={y} value={y}>{y}</MenuItem>)}</Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                                <FormControl fullWidth size="small"><Select value={filterDraft.statusKompensasi} onChange={(e) => handleFilterChange('statusKompensasi', e.target.value)} displayEmpty sx={{ borderRadius: 999 }}>
                                    <MenuItem value="" disabled>Status Kompensasi</MenuItem>
                                    <MenuItem value="sudah">Sudah Diberikan</MenuItem>
                                    <MenuItem value="belum">Belum Diberikan</MenuItem>
                                </Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" type="date" value={filterDraft.tanggalDari} onChange={(e) => handleFilterChange('tanggalDari', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" type="date" value={filterDraft.tanggalSampai} onChange={(e) => handleFilterChange('tanggalSampai', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={fieldStyle} /></Grid>
                            <Grid size={12}><Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', pt: 1 }}><Button variant="outlined" size="small" startIcon={<RotateCcw size={14} />} onClick={handleResetFilter} sx={{ borderColor: '#ef4444', color: '#ef4444', borderRadius: 999 }}>Reset</Button><Button variant="contained" size="small" startIcon={<Check size={14} />} onClick={handleApplyFilter} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2.5 }}>Terapkan Filter</Button></Box></Grid>
                        </Grid>
                    </Box>
                )}
            </Paper>

            {/* SCORECARDS - 7 KARTU DENGAN KRITERIA BARU */}
            <Grid container spacing={2} sx={{ mb: 2.5 }}>
                {[
                    { label: 'Total PO Terkirim', value: stats.totalTerkirim, color: '#3b82f6', icon: Truck, desc: 'Tgl Datang <= Today' },
                    { label: 'Sudah Kompensasi', value: stats.sudahKompensasi, color: '#10b981', icon: CheckCircle, desc: 'Kompensasi diberikan' },
                    { label: 'Belum Kompensasi', value: stats.belumKompensasi, color: '#f59e0b', icon: Clock, desc: 'Perlu ditindaklanjuti' },
                    { label: 'Sisa 16-30 Hari', value: stats.sisa16Plus, color: '#059669', icon: Timer, desc: 'Masih aman' },
                    { label: 'Sisa 8-15 Hari', value: stats.sisa8_15, color: '#E7E40D', icon: AlertTriangle, desc: 'Perhatian' },
                    { label: 'Sisa ≤7 Hari', value: stats.sisa7, color: '#dc2626', icon: Zap, desc: 'Urgent!' },
                    { label: 'Total Nominal', value: formatCurrency(stats.totalNominal), color: '#8b5cf6', icon: Gift, desc: 'Sum nominal invoice' },
                ].map((card) => {
                    const Icon = card.icon;
                    return (
                        <Grid size={{ xs: 6, sm: 6, md: 2.4 }} key={card.label}>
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
                <TableContainer sx={{ maxHeight: 'calc(100vh - 420px)', overflowX: 'auto', overflowY: 'auto', '&::-webkit-scrollbar': { height: 8, width: 8 }, '&::-webkit-scrollbar-thumb': { background: '#cbd5e1', borderRadius: 8 } }}>
                    <Table stickyHeader size="small" sx={{ width: '100%', tableLayout: 'auto', '& .MuiTableCell-root': { fontSize: '0.75rem', padding: '10px 14px', whiteSpace: 'nowrap', borderBottom: '1px solid #e5e7eb' } }}>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', position: 'sticky', left: 0, zIndex: 4, minWidth: 50, textAlign: 'center' }}>No</TableCell>
                                {visibleColumns.map((col) => (
                                    <TableCell key={col.key} sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', padding: '10px 14px', minWidth: colMinWidth(col), whiteSpace: 'normal', lineHeight: 1.3 }}>
                                        {col.label} <SortIcon />
                                    </TableCell>
                                ))}
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', textAlign: 'center', position: 'sticky', right: 0, zIndex: 4, minWidth: 90 }}>Aksi</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {paginatedData.length > 0 ? paginatedData.map((d, idx) => (
                                <TableRow key={d.id} hover sx={{ '&:hover': { bgcolor: '#f9fafb' }, bgcolor: d.kompensasiDiberikan ? 'rgba(16,185,129,0.02)' : 'transparent' }}>
                                    <TableCell sx={{ position: 'sticky', left: 0, zIndex: 2, background: d.kompensasiDiberikan ? 'rgba(16,185,129,0.02)' : 'white', fontWeight: 600, color: '#6b7280', textAlign: 'center' }}>{(page - 1) * ROWS_PER_PAGE + idx + 1}</TableCell>
                                    {visibleColumns.map((col) => (
                                        <TableCell key={col.key}>{renderCellValue(col, d[col.key], d)}</TableCell>
                                    ))}
                                    <TableCell align="center" sx={{ position: 'sticky', right: 0, zIndex: 2, background: d.kompensasiDiberikan ? 'rgba(16,185,129,0.02)' : 'white', padding: '6px' }}>
                                        <Tooltip title="Edit Kompensasi"><IconButton size="small" onClick={() => openEditDialog(d)} sx={{ color: '#f59e0b', padding: '4px' }}><Edit size={16} /></IconButton></Tooltip>
                                        <Tooltip title="Detail"><IconButton size="small" onClick={() => { setSelectedRow(d); setDetailOpen(true); }} sx={{ color: '#3b82f6', padding: '4px' }}><Eye size={16} /></IconButton></Tooltip>
                                    </TableCell>
                                </TableRow>
                            )) : (
                                <TableRow><TableCell colSpan={visibleColumns.length + 2} align="center" sx={{ py: 8, color: '#9ca3af', fontSize: '0.85rem' }}>Tidak ada PO terkirim (Tgl Datang &lt;= Today).</TableCell></TableRow>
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
                <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Info size={13} /> Kolom: {visibleKeys.length}/{PO_TERKIRIM_COLUMNS.length} | Filter aktif: {activeFilterCount}</Typography>
            </Box>

            {/* EDIT DIALOG KOMPENSASI */}
            <Dialog open={editDialogOpen} onClose={() => !editLoading && setEditDialogOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ bgcolor: '#f59e0b', color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Gift size={20} /> Edit Kompensasi Kantin
                    </Box>
                    <IconButton size="small" onClick={() => setEditDialogOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers>
                    {editNotification && <Alert severity={editNotification.type} sx={{ mb: 2 }}>{editNotification.message}</Alert>}

                    <Box sx={{ p: 1.5, bgcolor: '#f9fafb', borderRadius: 2, mb: 2 }}>
                        <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#111827', mb: 0.5 }}>
                            {editFormData.nomorPO || '-'} - {editFormData.namaSekolah || '-'}
                        </Typography>
                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>
                            {editFormData.namaKantin || '-'} | Tgl Datang: {formatDate(editFormData.tanggalPODatang)}
                        </Typography>
                    </Box>

                    <Grid container spacing={2}>
                        <Grid size={12}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                                <Checkbox
                                    checked={editFormData.kompensasiDiberikan}
                                    onChange={(e) => setEditFormData(prev => ({ ...prev, kompensasiDiberikan: e.target.checked }))}
                                    size="small"
                                    sx={{ color: '#10b981', '&.Mui-checked': { color: '#10b981' } }}
                                />
                                <Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#111827' }}>
                                    Kompensasi Diberikan ke Kantin
                                </Typography>
                            </Box>
                        </Grid>

                        <Grid size={12}>
                            <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#374151', mb: 0.5 }}>Jenis Kompensasi</Typography>
                            <FormControl fullWidth size="small">
                                <TextField select
                                    value={editFormData.jenisKompensasi}
                                    onChange={(e) => setEditFormData(prev => ({ ...prev, jenisKompensasi: e.target.value }))}
                                    disabled={!editFormData.kompensasiDiberikan}
                                    sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }}
                                    slotProps={{ select: { native: true } }}>
                                    <option value="">-- Pilih Jenis --</option>
                                    {JENIS_KOMPENSASI.map((j, i) => <option key={i} value={j}>{j}</option>)}
                                </TextField>
                            </FormControl>
                        </Grid>

                        <Grid size={12}>
                            <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#374151', mb: 0.5 }}>Jumlah Kompensasi</Typography>
                            <TextField fullWidth size="small" type="number"
                                value={editFormData.jumlahKompensasi}
                                onChange={(e) => setEditFormData(prev => ({ ...prev, jumlahKompensasi: e.target.value }))}
                                disabled={!editFormData.kompensasiDiberikan}
                                inputProps={{ min: 0 }}
                                sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                        </Grid>

                        <Grid size={12}>
                            <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#374151', mb: 0.5 }}>Link Foto Dokumentasi (URL)</Typography>
                            <TextField fullWidth size="small"
                                value={editFormData.fotoKompensasi}
                                onChange={(e) => setEditFormData(prev => ({ ...prev, fotoKompensasi: e.target.value }))}
                                disabled={!editFormData.kompensasiDiberikan}
                                placeholder="https://..."
                                sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                            {editFormData.fotoKompensasi && editFormData.fotoKompensasi.startsWith('http') && (
                                <Box component="img" src={editFormData.fotoKompensasi} alt="Preview"
                                    sx={{ mt: 1, width: '100%', maxHeight: 150, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb' }}
                                    onError={(e) => { e.target.style.display = 'none'; }} />
                            )}
                        </Grid>

                        <Grid size={12}>
                            <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#374151', mb: 0.5 }}>Catatan (opsional)</Typography>
                            <TextField fullWidth size="small"
                                value={editFormData.catatanKompensasi}
                                onChange={(e) => setEditFormData(prev => ({ ...prev, catatanKompensasi: e.target.value }))}
                                disabled={!editFormData.kompensasiDiberikan}
                                multiline rows={2}
                                sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                        </Grid>
                    </Grid>
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    <Button onClick={() => setEditDialogOpen(false)} disabled={editLoading} sx={{ borderRadius: 999, color: '#6b7280' }}>Batal</Button>
                    <Button variant="contained" onClick={handleSaveEdit} disabled={editLoading}
                        startIcon={editLoading ? <CircularProgress size={16} /> : <Save size={16} />}
                        sx={{ bgcolor: '#f59e0b', '&:hover': { bgcolor: '#d97706' }, borderRadius: 999, px: 2.5 }}>
                        {editLoading ? 'Menyimpan...' : 'Simpan Kompensasi'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* COLUMN TOGGLE POPOVER */}
            <Popover open={columnOpen} anchorEl={columnAnchor} onClose={closeColumnPopover} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { width: 320, maxHeight: 500, display: 'flex', flexDirection: 'column', borderRadius: 2, boxShadow: '0 12px 40px rgba(15,23,42,0.12)', border: '1px solid #e5e7eb' } } }}>
                <Box sx={{ p: 1.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: '#3b82f6', color: 'white' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontWeight: 600, fontSize: '0.85rem' }}>Tampilkan Kolom</Typography><IconButton size="small" onClick={closeColumnPopover} sx={{ color: 'white', width: 24, height: 24 }}><X size={16} /></IconButton></Box>
                    <Typography sx={{ fontSize: '0.68rem', opacity: 0.9, mt: 0.25 }}>{visibleKeys.length} dari {PO_TERKIRIM_COLUMNS.length} kolom aktif</Typography>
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

            {/* DETAIL DIALOG */}
            <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Truck size={20} /> Detail PO Terkirim</Box>
                    <IconButton size="small" onClick={() => setDetailOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers sx={{ p: 0, maxHeight: 600, overflow: 'auto' }}>
                    {selectedRow && (
                        <Box sx={{ p: 2 }}>
                            <Typography sx={{ fontWeight: 700, fontSize: '1rem', color: '#111827', mb: 0.5 }}>{selectedRow.nomorPO || '-'}</Typography>
                            <Typography sx={{ fontSize: '0.82rem', color: '#6b7280', mb: 2 }}>
                                {selectedRow.namaSekolah} - {selectedRow.namaKantin} | {selectedRow.area}
                            </Typography>

                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#3b82f6', mb: 1, mt: 2 }}>Informasi PO</Typography>
                            <Grid container spacing={1.5}>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Tgl Pembuatan PO</Typography>
                                    <Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{formatDate(selectedRow.tanggalPembuatanPO)}</Typography>
                                </Grid>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Tgl PO Datang</Typography>
                                    <Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{formatDate(selectedRow.tanggalPODatang)}</Typography>
                                </Grid>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Tgl Faktur Terbit</Typography>
                                    <Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{formatDate(selectedRow.tglFakturTerbit)}</Typography>
                                </Grid>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Sisa Hari (30 hari)</Typography>
                                    {(() => {
                                        const style = getSisaHariStyle(selectedRow.sisaHariBatch1);
                                        return (
                                            <Chip
                                                label={style.label}
                                                size="small"
                                                sx={{ mt: 0.5, height: 24, fontWeight: 700, borderRadius: 999, bgcolor: style.bgcolor, color: style.color }}
                                            />
                                        );
                                    })()}
                                </Grid>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Total Qty</Typography>
                                    <Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedRow.totalQty || 0}</Typography>
                                </Grid>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Nominal Invoice</Typography>
                                    <Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#10b981' }}>{formatCurrency(selectedRow.nominalInvoice)}</Typography>
                                </Grid>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Personil</Typography>
                                    <Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedRow.namaPersonil}</Typography>
                                </Grid>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Grade Sekolah</Typography>
                                    <Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedRow.gradeSekolah || '-'}</Typography>
                                </Grid>
                            </Grid>

                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#f59e0b', mb: 1, mt: 3, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <Gift size={16} /> Kompensasi Kantin
                            </Typography>
                            <Paper sx={{ p: 2, bgcolor: selectedRow.kompensasiDiberikan ? '#f0fdf4' : '#fef3c7', border: `1px solid ${selectedRow.kompensasiDiberikan ? '#bbf7d0' : '#fde68a'}`, borderRadius: 2 }}>
                                <Grid container spacing={1.5}>
                                    <Grid size={{ xs: 12, sm: 6 }}>
                                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Status</Typography>
                                        <Chip label={selectedRow.kompensasiDiberikan ? 'Sudah Diberikan' : 'Belum Diberikan'} size="small" color={selectedRow.kompensasiDiberikan ? 'success' : 'warning'} sx={{ mt: 0.5, height: 24, fontWeight: 600, borderRadius: 999 }} />
                                    </Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}>
                                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Jenis Kompensasi</Typography>
                                        <Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedRow.jenisKompensasi || '-'}</Typography>
                                    </Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}>
                                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Jumlah</Typography>
                                        <Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedRow.jumlahKompensasi || 0}</Typography>
                                    </Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}>
                                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Catatan</Typography>
                                        <Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedRow.catatanKompensasi || '-'}</Typography>
                                    </Grid>
                                    {selectedRow.fotoKompensasi && selectedRow.fotoKompensasi.startsWith('http') && (
                                        <Grid size={12}>
                                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Foto Dokumentasi</Typography>
                                            <Box component="img" src={selectedRow.fotoKompensasi} alt="Kompensasi"
                                                onClick={() => setImagePreview(selectedRow.fotoKompensasi)}
                                                sx={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.9 } }}
                                                onError={(e) => { e.target.style.display = 'none'; }} />
                                        </Grid>
                                    )}
                                </Grid>
                            </Paper>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    <Button onClick={() => openEditDialog(selectedRow)} sx={{ borderRadius: 999, color: '#f59e0b' }}>Edit Kompensasi</Button>
                    <Button variant="contained" onClick={() => setDetailOpen(false)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999 }}>Tutup</Button>
                </DialogActions>
            </Dialog>

            {/* IMAGE PREVIEW */}
            <Dialog open={!!imagePreview} onClose={() => setImagePreview(null)} maxWidth="lg">
                <IconButton onClick={() => setImagePreview(null)} sx={{ position: 'absolute', right: 8, top: 8, bgcolor: 'rgba(0,0,0,0.5)', color: 'white', zIndex: 1 }}><X size={20} /></IconButton>
                <Box component="img" src={imagePreview} sx={{ display: 'block', maxWidth: '90vw', maxHeight: '90vh' }} />
            </Dialog>
        </Box>
    );
}