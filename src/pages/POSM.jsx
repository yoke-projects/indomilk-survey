import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    Box, Typography, Button, TextField, Paper, IconButton, Checkbox,
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
    Chip, CircularProgress, Alert, Grid, InputAdornment, Dialog,
    DialogTitle, DialogContent, DialogActions,
    LinearProgress, Tooltip, Pagination, Collapse, Select, MenuItem, FormControl, Popover,
    ToggleButton, ToggleButtonGroup
} from '@mui/material';
import {
    Upload, Download, Trash2, Eye, Edit, Save,
    CloudUpload, X, Check, Info, ChevronLeft, ChevronRight,
    Filter, RotateCcw, ChevronDown, ChevronUp,
    Columns3, Search as SearchIcon, Package, CheckCircle, XCircle,
    Camera, Layers, Clock
} from 'lucide-react';
import { ref, onValue, push, set, remove, update } from 'firebase/database';
import { db } from '../firebase';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';
import {
    POSM_COLUMNS, buildPOSMMapping, normalizeHeader,
    parseTanggal, formatTanggal, formatTimestamp, getNamaBulan, getStatusColor
} from '../utils/posmColumns';

const ROWS_PER_PAGE = 25;
const STORAGE_KEY = 'indomilk_posm_visible_columns';
const ALL_POSM_KEYS = POSM_COLUMNS.map(c => c.key);

const EMPTY_FILTER = {
    namaKantin: '', namaSekolah: '', area: '', namaPersonil: '',
    bulan: '', tahun: '', tanggalDari: '', tanggalSampai: '',
    jenisPOSM: ''
};

const getCurrentUser = () => {
    try {
        const saved = localStorage.getItem('indomilk_current_user');
        return saved ? JSON.parse(saved) : null;
    } catch { return null; }
};

// ===== HELPER: Cek Status POSM =====
const isTerpasang = (value) => {
    if (!value) return false;
    const v = String(value).toLowerCase().trim();
    return v === 'terpasang' || v === 'ya' || v === 'yes' || v === '1';
};

const isTidakTerpasang = (value) => {
    if (!value) return false;
    const v = String(value).toLowerCase().trim();
    return v === 'tidak terpasang' || v === 'tidak' || v === 'no' || v === '0';
};

// ===== HELPER: Mapping jenis POSM =====
const JENIS_POSM_MAP = {
    'all': null,
    'stiker': 'stikerChiller',
    'banner': 'bannerKantin',
    'taplak': 'taplakMeja',
    'floormat': 'floorMat',
    'tray': 'tray'
};

const JENIS_POSM_LIST = [
    { key: 'all', label: 'Semua', icon: Layers, color: '#64748b' },
    { key: 'stiker', label: 'Stiker', icon: CheckCircle, color: '#10b981' },
    { key: 'banner', label: 'Banner', icon: CheckCircle, color: '#8b5cf6' },
    { key: 'taplak', label: 'Taplak', icon: CheckCircle, color: '#f59e0b' },
    { key: 'floormat', label: 'Floor Mat', icon: CheckCircle, color: '#ec4899' },
    { key: 'tray', label: 'Tray', icon: CheckCircle, color: '#06b6d4' },
];

// ===== PILL BUTTON =====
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

// ===== HELPER: Konversi tanggal apa pun → string 'yyyy-mm-dd' untuk perbandingan aman =====
const toISODate = (value) => {
  if (value === null || value === undefined || value === '') return '';
  // Pakai parseTanggal dari posmColumns (sudah mendukung dd/mm/yyyy, yyyy-mm-dd, Excel serial)
  const d = parseTanggal(value);
  if (d && !isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  // Fallback: regex manual untuk dd/mm/yyyy
  const match = String(value).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) {
    const [, day, month, year] = match;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  return '';
};

export default function POSM() {
    const currentUser = useMemo(() => getCurrentUser(), []);
    const normalizedRole = String(currentUser?.role || '').trim().toLowerCase();
    const isViewer = normalizedRole === 'viewer';
    const canEdit = ['admin', 'editor', 'edittor'].includes(normalizedRole);

    const [posmData, setPosmData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
    const [previewData, setPreviewData] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadError, setUploadError] = useState('');
    const fileInputRef = useRef(null);
    const [detailOpen, setDetailOpen] = useState(false);
    const [selectedPOSM, setSelectedPOSM] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [page, setPage] = useState(1);
    const [filterOpen, setFilterOpen] = useState(true);
    const [filterDraft, setFilterDraft] = useState({ ...EMPTY_FILTER });
    const [activeFilter, setActiveFilter] = useState({ ...EMPTY_FILTER });
   // ===== FIX: Default sembunyikan timestamp =====
const DEFAULT_VISIBLE_KEYS = ALL_POSM_KEYS.filter(k => k !== 'timestamp');

const [visibleKeys, setVisibleKeys] = useState(() => {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) {
                // Filter juga dari saved keys (jika user pernah save dengan timestamp)
                return ALL_POSM_KEYS.filter(k => parsed.includes(k) && k !== 'timestamp');
            }
        }
    } catch { /* ignore */ }
    return DEFAULT_VISIBLE_KEYS;
});
    const [columnAnchor, setColumnAnchor] = useState(null);
    const [columnSearch, setColumnSearch] = useState('');
    const columnOpen = Boolean(columnAnchor);

    // ===== EDIT STATE =====
    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [editLoading, setEditLoading] = useState(false);
    const [editId, setEditId] = useState('');
    const [editForm, setEditForm] = useState({});
    const [editError, setEditError] = useState('');

    useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(visibleKeys)); } catch { /* ignore */ } }, [visibleKeys]);

    const visibleColumns = useMemo(() => POSM_COLUMNS.filter(c => visibleKeys.includes(c.key)), [visibleKeys]);
    const toggleColumn = (key) => setVisibleKeys(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
    const selectAllColumns = () => setVisibleKeys([...ALL_POSM_KEYS]);
    const clearAllColumns = () => setVisibleKeys([]);
    const closeColumnPopover = () => { setColumnAnchor(null); setColumnSearch(''); };

    const filteredColumnList = useMemo(() => {
        if (!columnSearch) return POSM_COLUMNS;
        const q = columnSearch.toLowerCase();
        return POSM_COLUMNS.filter(c => c.label.toLowerCase().includes(q) || c.excel.toLowerCase().includes(q));
    }, [columnSearch]);

    // ===== LOAD DATA =====
   useEffect(() => {
    const posmRef = ref(db, 'posm_data');
    const unsubscribe = onValue(posmRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
            const arr = Object.keys(data).map((key) => ({ id: key, ...data[key] }));
            // ===== FIX: Sort berdasarkan tanggal terbaru (fallback ke timestamp) =====
            arr.sort((a, b) => {
                const dateA = parseTanggal(a.tanggal) || new Date(a.timestamp || 0);
                const dateB = parseTanggal(b.tanggal) || new Date(b.timestamp || 0);
                return dateB - dateA; // Descending (terbaru di atas)
            });
            setPosmData(arr);
        } else { setPosmData([]); }
        setLoading(false);
    }, (err) => { console.error(err); setError('Gagal memuat data POSM.'); setLoading(false); });
    return () => unsubscribe();
}, []);

    // ===== FILTER HANDLERS =====
    const handleFilterChange = useCallback((field, value) => { setFilterDraft(prev => ({ ...prev, [field]: value })); }, []);

// ===== BARU: Radio button Jenis POSM langsung apply =====
const handleJenisPOSMChange = useCallback((value) => {
    setFilterDraft(prev => ({ ...prev, jenisPOSM: value }));
    setActiveFilter(prev => ({ ...prev, jenisPOSM: value })); // langsung sinkron
    setPage(1);
}, []);
    const handleApplyFilter = useCallback(() => { setActiveFilter({ ...filterDraft }); setPage(1); toast.success('✅ Filter diterapkan!'); }, [filterDraft]);
    const handleResetFilter = useCallback(() => { setFilterDraft({ ...EMPTY_FILTER }); setActiveFilter({ ...EMPTY_FILTER }); setPage(1); toast('🔄 Filter direset', { icon: '🔄' }); }, []);

    const activeFilterCount = useMemo(() =>
        Object.values(activeFilter).filter(v => v !== '' && v !== null && v !== undefined).length,
    [activeFilter]);

    // ===== FILTER DENGAN JENIS POSM =====
    const filteredPOSM = useMemo(() => {
        return posmData.filter(p => {
            const f = activeFilter;
            if (f.namaKantin && !(p.kantinName || '').toLowerCase().includes(f.namaKantin.toLowerCase())) return false;
            if (f.namaSekolah && !(p.namaSekolah || '').toLowerCase().includes(f.namaSekolah.toLowerCase())) return false;
            if (f.area && !(p.area || '').toLowerCase().includes(f.area.toLowerCase())) return false;
            if (f.namaPersonil && !(p.namaPersonil || '').toLowerCase().includes(f.namaPersonil.toLowerCase())) return false;
            if (f.bulan && p.bulan !== f.bulan) return false;
            if (f.tahun && String(p.tahun) !== String(f.tahun)) return false;
            if (f.tanggalDari || f.tanggalSampai) {
    const tgl = toISODate(p.tanggal);
    if (!tgl) return false; // tanggal tidak valid → skip
    if (f.tanggalDari && tgl < f.tanggalDari) return false;
    if (f.tanggalSampai && tgl > f.tanggalSampai) return false;
}
            // Filter jenis POSM
            if (f.jenisPOSM && f.jenisPOSM !== 'all') {
                const field = JENIS_POSM_MAP[f.jenisPOSM];
                if (field && !isTerpasang(p[field])) return false;
            }
            return true;
        });
    }, [posmData, activeFilter]);

    const totalPages = Math.ceil(filteredPOSM.length / ROWS_PER_PAGE) || 1;
    const paginatedPOSM = filteredPOSM.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);

    // ===== STATS (tidak terpengaruh filter) =====
    const stats = useMemo(() => {
        const total = posmData.length;
        const stikerTerpasang = posmData.filter(p => isTerpasang(p.stikerChiller)).length;
        const stikerTidak = posmData.filter(p => isTidakTerpasang(p.stikerChiller)).length;
        const bannerTerpasang = posmData.filter(p => isTerpasang(p.bannerKantin)).length;
        const bannerTidak = posmData.filter(p => isTidakTerpasang(p.bannerKantin)).length;
        const taplakTerpasang = posmData.filter(p => isTerpasang(p.taplakMeja)).length;
        const taplakTidak = posmData.filter(p => isTidakTerpasang(p.taplakMeja)).length;
        const floorMatTerpasang = posmData.filter(p => isTerpasang(p.floorMat)).length;
        const floorMatTidak = posmData.filter(p => isTidakTerpasang(p.floorMat)).length;
        const trayTerpasang = posmData.filter(p => isTerpasang(p.tray)).length;
        const trayTidak = posmData.filter(p => isTidakTerpasang(p.tray)).length;
        return {
            total,
            stikerTerpasang, stikerTidak,
            bannerTerpasang, bannerTidak,
            taplakTerpasang, taplakTidak,
            floorMatTerpasang, floorMatTidak,
            trayTerpasang, trayTidak
        };
    }, [posmData]);

    // ===== UPLOAD =====
    const handleDownloadTemplate = () => {
        const headers = POSM_COLUMNS.map(c => c.excel);
        const ws = XLSX.utils.aoa_to_sheet([headers]);
        ws['!cols'] = POSM_COLUMNS.map(c => ({ wch: Math.max(15, c.excel.length + 2) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Template POSM');
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), 'Template_POSM_Indomilk.xlsx');
        toast.success('📄 Template berhasil di-download!');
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
                const mapping = buildPOSMMapping();
                const mappedData = jsonData.map((row) => {
                    const mapped = {};
                    Object.keys(row).forEach(header => { const key = mapping[normalizeHeader(header)]; if (key) mapped[key] = row[header]; });
                    if (mapped.tanggal) {
                        const d = parseTanggal(mapped.tanggal);
                        if (d) {
                            if (!mapped.bulan) mapped.bulan = getNamaBulan(d);
                            if (!mapped.tahun) mapped.tahun = d.getFullYear();
                        }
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
        const user = getCurrentUser();
        try {
            const posmRef = ref(db, 'posm_data');
            for (let i = 0; i < previewData.length; i++) {
                const dataWithUser = {
                    ...previewData[i],
                    namaUploader: user?.nama || '',
                    useridUploader: user?.userid || '',
                    createdAt: new Date().toISOString(),
                };
                await set(push(posmRef), dataWithUser);
                setUploadProgress(Math.round(((i + 1) / previewData.length) * 100));
            }
            toast.success(`✅ ${previewData.length} data POSM berhasil disimpan!`);
            setUploadDialogOpen(false); setPreviewData([]); setPage(1);
        } catch (err) { setUploadError('Gagal menyimpan: ' + err.message); }
        finally { setUploading(false); }
    };

    const handleDelete = async (id) => {
        if (isViewer) { toast.error('Viewer tidak memiliki akses menghapus.'); return; }
        if (window.confirm('Yakin ingin menghapus data POSM ini?')) {
            try { await remove(ref(db, `posm_data/${id}`)); toast.success('🗑️ Data POSM berhasil dihapus!'); } catch { toast.error('Gagal menghapus data.'); }
        }
    };

    // ===== EXPORT =====
    const handleExport = () => {
        if (filteredPOSM.length === 0) { toast.error('Tidak ada data untuk di-export.'); return; }
        const exportData = filteredPOSM.map(p => { const row = {}; POSM_COLUMNS.forEach(col => { row[col.excel] = p[col.key] ?? ''; }); return row; });
        const ws = XLSX.utils.json_to_sheet(exportData);
        ws['!cols'] = POSM_COLUMNS.map(c => ({ wch: Math.max(15, c.excel.length + 2) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Data POSM');
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), `Data_POSM_${new Date().toISOString().split('T')[0]}.xlsx`);
        toast.success(`✅ Berhasil export ${filteredPOSM.length} data POSM!`);
    };

    // ===== EDIT HANDLERS =====
    const openEditDialog = (row) => {
        if (!canEdit) { toast.error('Hanya Admin/Editor yang bisa mengedit.'); return; }
        setEditId(row.id);
        setEditForm({ ...row });
        setEditError('');
        setEditDialogOpen(true);
    };

    const handleEditChange = useCallback((field, value) => {
        setEditForm(prev => ({ ...prev, [field]: value }));
    }, []);

    const handlePhotoUpload = (e, field) => {
        const file = e.target.files[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) { toast.error('File harus berupa gambar.'); return; }
        if (file.size > 5 * 1024 * 1024) { toast.error('Ukuran file maksimal 5MB.'); return; }
        const reader = new FileReader();
        reader.onload = (ev) => {
            const url = ev.target.result;
            setEditForm(prev => ({ ...prev, [field]: url }));
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    const handleSaveEdit = async () => {
        setEditError('');
        setEditLoading(true);
        try {
            const payload = {
                ...editForm,
                updatedAt: new Date().toISOString(),
                updatedBy: currentUser?.nama || '',
            };
            await update(ref(db, `posm_data/${editId}`), payload);
            toast.success(`✅ Data POSM berhasil diupdate!`);
            setEditDialogOpen(false);
        } catch (err) {
            setEditError('Gagal mengupdate: ' + err.message);
        } finally {
            setEditLoading(false);
        }
    };

    // ===== RENDER HELPERS =====
    const formatDate = (dateStr) => { if (!dateStr) return '-'; const parsed = parseTanggal(dateStr); return parsed ? formatTanggal(parsed) : dateStr; };
    const formatTstamp = (dateStr) => { if (!dateStr) return '-'; const parsed = parseTanggal(dateStr); return parsed ? formatTimestamp(parsed) : dateStr; };

    const renderCellValue = (col, value) => {
        if (value === null || value === undefined || value === '') return <span style={{ color: '#cbd5e1', fontSize: '0.75rem' }}>-</span>;
        if ((col.type === 'image' || col.type === 'url') && typeof value === 'string' && (value.startsWith('http') || value.startsWith('data:'))) {
            return (
                <Box component="img" src={value} alt={col.label} onClick={() => setImagePreview(value)}
                    sx={{ width: 40, height: 40, objectFit: 'cover', borderRadius: '6px', cursor: 'pointer', border: '1px solid #e5e7eb', '&:hover': { opacity: 0.8, transform: 'scale(1.15)' }, transition: 'all 0.2s', display: 'block' }}
                    onError={(e) => { e.target.style.display = 'none'; }} />
            );
        }
        if (col.type === 'date') return <span style={{ fontSize: '0.75rem' }}>{formatDate(value)}</span>;
        if (col.type === 'datetime') return <span style={{ fontSize: '0.75rem' }}>{formatTstamp(value)}</span>;
        if (col.type === 'number') {
            const num = Number(value);
            return <span style={{ fontSize: '0.75rem', fontWeight: num > 0 ? 600 : 400, color: num > 0 ? '#374151' : '#9ca3af' }}>{num.toLocaleString('en-US')}</span>;
        }
        if (['stikerChiller', 'bannerKantin', 'taplakMeja', 'floorMat', 'tray'].includes(col.key)) {
            const color = getStatusColor(value);
            return <Chip label={value} size="small" color={color} sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999 }} />;
        }
        const strVal = String(value);
        if (strVal.length > 28) {
            return <Tooltip title={strVal} arrow placement="top"><span style={{ cursor: 'help', fontSize: '0.75rem' }}>{strVal.substring(0, 28)}...</span></Tooltip>;
        }
        return <span style={{ fontSize: '0.75rem' }}>{strVal}</span>;
    };

    const colMinWidth = (col) => {
        if (col.type === 'image' || col.type === 'url') return 60;
        if (col.type === 'number') return 70;
        if (col.type === 'date' || col.type === 'datetime') return 100;
        return 100;
    };

    const fieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 999, bgcolor: 'background.paper' } };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <Box sx={{ textAlign: 'center' }}>
                    <CircularProgress size={40} sx={{ color: '#3b82f6' }} />
                    <Typography sx={{ mt: 2, color: '#6b7280', fontSize: '0.85rem' }}>Memuat data POSM...</Typography>
                </Box>
            </Box>
        );
    }

    return (
        <Box sx={{ width: '100%', maxWidth: '100%' }}>
            <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontSize: '0.78rem', color: '#6b7280' }}>Home &gt; <span style={{ color: '#111827', fontWeight: 500 }}>POSM</span></Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2.5, flexWrap: 'wrap', gap: 1.5 }}>
                <Box>
                    <Typography variant="h4" sx={{ color: '#111827', display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Package size={28} color="#3b82f6" /> POSM
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#6b7280', mt: 0.5 }}>
                        Monitoring pemasangan material promosi di kantin sekolah
                    </Typography>
                    {isViewer && (
                        <Chip icon={<X size={12} />} label="Mode Viewer (Read-Only)" size="small"
                            sx={{ mt: 0.5, height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999, bgcolor: '#fef3c7', color: '#92400e' }} />
                    )}
                </Box>
            </Box>

            {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

            {/* ===== SCORECARDS — DI ATAS ===== */}
            <Grid container spacing={2} sx={{ mb: 2.5 }}>
                {[
                    { label: 'Total POSM', value: stats.total, color: '#3b82f6', icon: Package, desc: 'Semua data' },
                    { label: 'Stiker Terpasang', value: stats.stikerTerpasang, color: '#10b981', icon: CheckCircle },
                    { label: 'Banner Terpasang', value: stats.bannerTerpasang, color: '#8b5cf6', icon: CheckCircle },
                    { label: 'Taplak Terpasang', value: stats.taplakTerpasang, color: '#f59e0b', icon: CheckCircle },
                    { label: 'Floor Mat Terpasang', value: stats.floorMatTerpasang, color: '#ec4899', icon: CheckCircle },
                    { label: 'Tray Terpasang', value: stats.trayTerpasang, color: '#06b6d4', icon: CheckCircle},
                ].map((card) => {
                    const Icon = card.icon;
                    return (
                        <Grid size={{ xs: 6, sm: 6, md: 2 }} key={card.label}>
                            <Paper sx={{ p: 2, position: 'relative', overflow: 'hidden', width: '100%', height: '100%', border: '1px solid #e5e7eb', borderRadius: 2 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Box sx={{ minWidth: 0, flex: 1 }}>
                                        <Typography sx={{ fontSize: '0.68rem', fontWeight: 500, color: '#6b7280', mb: 0.4 }}>{card.label}</Typography>
                                        <Typography sx={{ fontSize: '1.5rem', fontWeight: 700, color: card.color, lineHeight: 1, letterSpacing: '-0.02em' }}>{card.value}</Typography>
                                        <Typography sx={{ fontSize: '0.62rem', color: '#9ca3af', mt: 0.5 }}>{card.desc}</Typography>
                                    </Box>
                                    <Box sx={{ width: 40, height: 40, borderRadius: 2, flexShrink: 0, background: `${card.color}10`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon size={20} color={card.color} strokeWidth={2} /></Box>
                                </Box>
                            </Paper>
                        </Grid>
                    );
                })}
            </Grid>

            <Paper sx={{ p: 3, mb: 2, bgcolor: 'white', borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                        {!isViewer && (
                            <Button variant="contained" size="small" startIcon={<Upload size={16} />} onClick={() => setUploadDialogOpen(true)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2 }}>Upload Excel</Button>
                        )}
                        <Button variant="outlined" size="small" startIcon={<Download size={15} />} onClick={handleDownloadTemplate} sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>Template</Button>
                        <Button variant="outlined" size="small" startIcon={<Download size={15} />} onClick={handleExport} disabled={filteredPOSM.length === 0} sx={{ borderColor: '#10b981', color: '#10b981', bgcolor: 'rgba(16,185,129,0.04)', '&:hover': { bgcolor: 'rgba(16,185,129,0.08)' }, borderRadius: 999, px: 2 }}>Export</Button>
                        <Button variant="outlined" size="small" startIcon={<Columns3 size={15} />} endIcon={<ChevronDown size={14} />} onClick={(e) => setColumnAnchor(e.currentTarget)} sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>Kolom ({visibleKeys.length}/{POSM_COLUMNS.length})</Button>
                    </Box>
                    <PillButton icon={Filter} label="Filter" badge={activeFilterCount} color="primary" onClick={() => setFilterOpen(!filterOpen)} endIcon={filterOpen ? ChevronUp : ChevronDown} />
                </Box>

                {activeFilterCount > 0 && (
                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mb: 1.5 }}>
                        {Object.entries(activeFilter).map(([key, value]) => {
                            if (value === '' || value === null || value === undefined) return null;
                            const labelMap = {
                                namaKantin: 'Kantin', namaSekolah: 'Sekolah', area: 'Area', namaPersonil: 'Personil',
                                bulan: 'Bulan', tahun: 'Tahun', tanggalDari: 'Dari', tanggalSampai: 'Sampai',
                                jenisPOSM: 'Jenis POSM'
                            };
                            let displayValue = value;
                            if (key === 'jenisPOSM') {
                                const found = JENIS_POSM_LIST.find(j => j.key === value);
                                displayValue = found ? found.label : value;
                            }
                            return <Chip key={key} label={`${labelMap[key] || key}: ${displayValue}`} size="small" onDelete={() => handleFilterChange(key, '')} sx={{ bgcolor: 'rgba(59,130,246,0.08)', color: '#3b82f6', fontWeight: 500, fontSize: '0.72rem', height: 26, borderRadius: 999, border: '1px solid rgba(59,130,246,0.2)' }} />;
                        })}
                    </Box>
                )}

                <Collapse in={filterOpen}>
                    <Box sx={{ pt: 2, borderTop: '1px solid', borderColor: 'divider', mt: 1 }}>
                        {/* Radio Button Jenis POSM */}
                        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', mb: 1.5, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <Layers size={14} /> Jenis POSM Terpasang
                        </Typography>
                        <Box sx={{ mb: 2.5, p: 1.5, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0' }}>
                            <ToggleButtonGroup
                                value={filterDraft.jenisPOSM || 'all'}
                                exclusive
                                onChange={(e, newValue) => {
                                    if (newValue !== null) handleJenisPOSMChange(newValue);
                                }}
                                size="small"
                                sx={{ flexWrap: 'wrap', gap: 0.5, '& .MuiToggleButton-root': { px: 2, py: 0.75, borderRadius: 999, border: '1px solid #e2e8f0', textTransform: 'none', fontWeight: 600, fontSize: '0.82rem', '&.Mui-selected': { color: 'white', '&:hover': { opacity: 0.9 } } } }}
                            >
                                {JENIS_POSM_LIST.map((j) => {
                                    const JIcon = j.icon;
                                    const count = j.key === 'all' ? posmData.length :
                                        j.key === 'stiker' ? stats.stikerTerpasang :
                                        j.key === 'banner' ? stats.bannerTerpasang :
                                        j.key === 'taplak' ? stats.taplakTerpasang :
                                        j.key === 'floormat' ? stats.floorMatTerpasang :
                                        j.key === 'tray' ? stats.trayTerpasang : 0;
                                    return (
                                        <ToggleButton
                                            key={j.key}
                                            value={j.key}
                                            sx={{
                                                bgcolor: filterDraft.jenisPOSM === j.key ? j.color : 'white',
                                                color: filterDraft.jenisPOSM === j.key ? 'white' : j.color,
                                                borderColor: j.color,
                                                '&:hover': { bgcolor: filterDraft.jenisPOSM === j.key ? j.color : `${j.color}10` },
                                            }}
                                        >
                                            <JIcon size={14} style={{ marginRight: 6 }} />
                                            {j.label} ({count})
                                        </ToggleButton>
                                    );
                                })}
                            </ToggleButtonGroup>
                        </Box>

                        {/* Filter Text */}
                        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', mb: 1.5, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <SearchIcon size={14} /> Pencarian
                        </Typography>
                        <Grid container spacing={1.5} sx={{ mb: 2.5 }}>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Nama Kantin" value={filterDraft.namaKantin} onChange={(e) => handleFilterChange('namaKantin', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Nama Sekolah" value={filterDraft.namaSekolah} onChange={(e) => handleFilterChange('namaSekolah', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Area" value={filterDraft.area} onChange={(e) => handleFilterChange('area', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Nama Personil" value={filterDraft.namaPersonil} onChange={(e) => handleFilterChange('namaPersonil', e.target.value)} sx={fieldStyle} /></Grid>
                        </Grid>

                        {/* Filter Tanggal */}
                        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', mb: 1.5, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <Clock size={14} /> Periode
                        </Typography>
                        <Grid container spacing={1.5} sx={{ mb: 1 }}>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><FormControl fullWidth size="small"><Select value={filterDraft.bulan} onChange={(e) => handleFilterChange('bulan', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled>Bulan</MenuItem>{['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'].map(m => <MenuItem key={m} value={m}>{m}</MenuItem>)}</Select></FormControl></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><FormControl fullWidth size="small"><Select value={filterDraft.tahun} onChange={(e) => handleFilterChange('tahun', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled>Tahun</MenuItem>{[2024, 2025, 2026, 2027].map(y => <MenuItem key={y} value={String(y)}>{y}</MenuItem>)}</Select></FormControl></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" type="date" value={filterDraft.tanggalDari} onChange={(e) => handleFilterChange('tanggalDari', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" type="date" value={filterDraft.tanggalSampai} onChange={(e) => handleFilterChange('tanggalSampai', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={fieldStyle} /></Grid>
                            <Grid size={12}><Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', pt: 1 }}><Button variant="outlined" size="small" startIcon={<RotateCcw size={14} />} onClick={handleResetFilter} sx={{ borderColor: '#ef4444', color: '#ef4444', borderRadius: 999 }}>Reset</Button><Button variant="contained" size="small" startIcon={<Check size={14} />} onClick={handleApplyFilter} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2.5 }}>Terapkan Filter</Button></Box></Grid>
                        </Grid>
                    </Box>
                </Collapse>
            </Paper>

            {/* TABLE */}
            <Paper sx={{ overflow: 'hidden', width: '100%', border: '1px solid #e5e7eb', borderRadius: 2, bgcolor: 'white' }}>
                <TableContainer sx={{ maxHeight: 'calc(100vh - 340px)', overflowX: 'auto', overflowY: 'auto', '&::-webkit-scrollbar': { height: 8, width: 8 }, '&::-webkit-scrollbar-thumb': { background: '#cbd5e1', borderRadius: 8 } }}>
                    <Table stickyHeader size="small" sx={{ width: '100%', tableLayout: 'auto', '& .MuiTableCell-root': { fontSize: '0.75rem', padding: '10px 14px', whiteSpace: 'nowrap', borderBottom: '1px solid #e5e7eb' } }}>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', position: 'sticky', left: 0, zIndex: 4, minWidth: 50, textAlign: 'center' }}>No</TableCell>
                                {visibleColumns.map((col) => (
                                    <TableCell key={col.key} sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', padding: '10px 14px', minWidth: colMinWidth(col), whiteSpace: 'normal', lineHeight: 1.3 }}>
                                        <Tooltip title={col.excel} arrow placement="top"><span style={{ cursor: 'help' }}>{col.label}</span></Tooltip> <SortIcon />
                                    </TableCell>
                                ))}
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', textAlign: 'center', position: 'sticky', right: 0, zIndex: 4, minWidth: canEdit ? 120 : 90 }}>Aksi</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {paginatedPOSM.length > 0 ? paginatedPOSM.map((p, idx) => (
                                <TableRow key={p.id} hover sx={{ '&:hover': { bgcolor: '#f9fafb' } }}>
                                    <TableCell sx={{ position: 'sticky', left: 0, zIndex: 2, background: 'white', fontWeight: 600, color: '#6b7280', textAlign: 'center' }}>{(page - 1) * ROWS_PER_PAGE + idx + 1}</TableCell>
                                    {visibleColumns.map((col) => (
                                        <TableCell key={col.key}>{renderCellValue(col, p[col.key])}</TableCell>
                                    ))}
                                    <TableCell align="center" sx={{ position: 'sticky', right: 0, zIndex: 2, background: 'white', padding: '6px' }}>
                                        <Tooltip title="Detail"><IconButton size="small" onClick={() => { setSelectedPOSM(p); setDetailOpen(true); }} sx={{ color: '#3b82f6', padding: '4px' }}><Eye size={16} /></IconButton></Tooltip>
                                        {canEdit && (
                                            <Tooltip title="Edit"><IconButton size="small" onClick={() => openEditDialog(p)} sx={{ color: '#f59e0b', padding: '4px' }}><Edit size={16} /></IconButton></Tooltip>
                                        )}
                                        {!isViewer && (
                                            <Tooltip title="Hapus"><IconButton size="small" onClick={() => handleDelete(p.id)} sx={{ color: '#ef4444', padding: '4px' }}><Trash2 size={16} /></IconButton></Tooltip>
                                        )}
                                    </TableCell>
                                </TableRow>
                            )) : (
                                <TableRow><TableCell colSpan={visibleColumns.length + 2} align="center" sx={{ py: 8, color: '#9ca3af', fontSize: '0.85rem' }}>Tidak ada data POSM. Upload file Excel untuk memulai.</TableCell></TableRow>
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 2.5, py: 1.5, borderTop: '1px solid', borderColor: 'divider', flexWrap: 'wrap', gap: 1 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.78rem' }}>Menampilkan {filteredPOSM.length === 0 ? 0 : (page - 1) * ROWS_PER_PAGE + 1}-{Math.min(page * ROWS_PER_PAGE, filteredPOSM.length)} dari {filteredPOSM.length} data</Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <IconButton size="small" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}><ChevronLeft size={18} /></IconButton>
                        <Pagination count={totalPages} page={page} onChange={(e, v) => setPage(v)} size="small" color="primary" />
                        <IconButton size="small" disabled={page === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}><ChevronRight size={18} /></IconButton>
                    </Box>
                </Box>
            </Paper>

            <Box sx={{ mt: 1.25, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="caption" color="text.secondary">Halaman {page} dari {totalPages}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Info size={13} /> Kolom: {visibleKeys.length}/{POSM_COLUMNS.length} | Filter aktif: {activeFilterCount}</Typography>
            </Box>

            {/* ===== DIALOG EDIT ===== */}
            <Dialog open={editDialogOpen} onClose={() => !editLoading && setEditDialogOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#f59e0b', color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Edit size={20} /> Edit Data POSM</Box>
                    <IconButton size="small" onClick={() => setEditDialogOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers sx={{ maxHeight: 620, overflow: 'auto' }}>
                    {editError && <Alert severity="error" sx={{ mb: 2 }}>{editError}</Alert>}

                    <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#3b82f6', mb: 1.5, mt: 1 }}>Informasi Umum</Typography>
                    <Grid container spacing={1.5}>
                        <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nama Sekolah" value={editForm.namaSekolah || ''} onChange={(e) => handleEditChange('namaSekolah', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} /></Grid>
                        <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nama Kantin" value={editForm.kantinName || ''} onChange={(e) => handleEditChange('kantinName', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} /></Grid>
                        <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Area" value={editForm.area || ''} onChange={(e) => handleEditChange('area', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} /></Grid>
                        <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nama Personil" value={editForm.namaPersonil || ''} onChange={(e) => handleEditChange('namaPersonil', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} /></Grid>
                    </Grid>

                    {/* Stiker Chiller */}
                    <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#10b981', mb: 1.5, mt: 3 }}>🏷️ Stiker Chiller</Typography>
                    <Grid container spacing={1.5}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <FormControl fullWidth size="small">
                                <Select value={editForm.stikerChiller || ''} onChange={(e) => handleEditChange('stikerChiller', e.target.value)} sx={{ borderRadius: 2 }}>
                                    <MenuItem value="">-- Pilih Status --</MenuItem>
                                    <MenuItem value="Terpasang">Terpasang</MenuItem>
                                    <MenuItem value="Tidak Terpasang">Tidak Terpasang</MenuItem>
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Alasan Tidak Terpasang" value={editForm.alasanStikerChiller || ''} onChange={(e) => handleEditChange('alasanStikerChiller', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} /></Grid>
                        <Grid size={12}>
                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Foto After Stiker</Typography>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                <Button variant="outlined" size="small" component="label" startIcon={<Camera size={15} />} sx={{ borderRadius: 2, borderColor: '#d1d5db', flexShrink: 0 }}>
                                    Upload
                                    <input type="file" hidden accept="image/*" onChange={(e) => handlePhotoUpload(e, 'fotoStikerChiller')} />
                                </Button>
                                <TextField fullWidth size="small" placeholder="atau paste URL https://..." value={editForm.fotoStikerChiller || ''} onChange={(e) => handleEditChange('fotoStikerChiller', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                                {editForm.fotoStikerChiller && (editForm.fotoStikerChiller.startsWith('http') || editForm.fotoStikerChiller.startsWith('data:')) && (
                                    <>
                                        <Box component="img" src={editForm.fotoStikerChiller} alt="Stiker" onClick={() => setImagePreview(editForm.fotoStikerChiller)} sx={{ width: 50, height: 50, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', flexShrink: 0 }} onError={(e) => { e.target.style.display = 'none'; }} />
                                        <Button size="small" onClick={() => handleEditChange('fotoStikerChiller', '')} sx={{ color: '#ef4444', minWidth: 'auto' }}><X size={14} /></Button>
                                    </>
                                )}
                            </Box>
                        </Grid>
                    </Grid>

                    {/* Banner Kantin */}
                    <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#8b5cf6', mb: 1.5, mt: 3 }}>🚩 Banner Kantin</Typography>
                    <Grid container spacing={1.5}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <FormControl fullWidth size="small">
                                <Select value={editForm.bannerKantin || ''} onChange={(e) => handleEditChange('bannerKantin', e.target.value)} sx={{ borderRadius: 2 }}>
                                    <MenuItem value="">-- Pilih Status --</MenuItem>
                                    <MenuItem value="Terpasang">Terpasang</MenuItem>
                                    <MenuItem value="Tidak Terpasang">Tidak Terpasang</MenuItem>
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Alasan Tidak Terpasang" value={editForm.alasanBannerKantin || ''} onChange={(e) => handleEditChange('alasanBannerKantin', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} /></Grid>
                        <Grid size={12}>
                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Foto After Banner</Typography>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                <Button variant="outlined" size="small" component="label" startIcon={<Camera size={15} />} sx={{ borderRadius: 2, borderColor: '#d1d5db', flexShrink: 0 }}>
                                    Upload
                                    <input type="file" hidden accept="image/*" onChange={(e) => handlePhotoUpload(e, 'fotoBannerKantin')} />
                                </Button>
                                <TextField fullWidth size="small" placeholder="atau paste URL https://..." value={editForm.fotoBannerKantin || ''} onChange={(e) => handleEditChange('fotoBannerKantin', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                                {editForm.fotoBannerKantin && (editForm.fotoBannerKantin.startsWith('http') || editForm.fotoBannerKantin.startsWith('data:')) && (
                                    <>
                                        <Box component="img" src={editForm.fotoBannerKantin} alt="Banner" onClick={() => setImagePreview(editForm.fotoBannerKantin)} sx={{ width: 50, height: 50, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', flexShrink: 0 }} onError={(e) => { e.target.style.display = 'none'; }} />
                                        <Button size="small" onClick={() => handleEditChange('fotoBannerKantin', '')} sx={{ color: '#ef4444', minWidth: 'auto' }}><X size={14} /></Button>
                                    </>
                                )}
                            </Box>
                        </Grid>
                    </Grid>

                    {/* Taplak Meja */}
                    <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#f59e0b', mb: 1.5, mt: 3 }}>🧵 Taplak Meja</Typography>
                    <Grid container spacing={1.5}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <FormControl fullWidth size="small">
                                <Select value={editForm.taplakMeja || ''} onChange={(e) => handleEditChange('taplakMeja', e.target.value)} sx={{ borderRadius: 2 }}>
                                    <MenuItem value="">-- Pilih Status --</MenuItem>
                                    <MenuItem value="Terpasang">Terpasang</MenuItem>
                                    <MenuItem value="Tidak Terpasang">Tidak Terpasang</MenuItem>
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Jumlah Diperlukan" type="number" value={editForm.jumlahTaplak || 0} onChange={(e) => handleEditChange('jumlahTaplak', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} /></Grid>
                        <Grid size={12}><TextField fullWidth size="small" label="Alasan Tidak Terpasang" value={editForm.alasanTaplakMeja || ''} onChange={(e) => handleEditChange('alasanTaplakMeja', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} /></Grid>
                        <Grid size={12}>
                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Foto After Taplak</Typography>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                <Button variant="outlined" size="small" component="label" startIcon={<Camera size={15} />} sx={{ borderRadius: 2, borderColor: '#d1d5db', flexShrink: 0 }}>
                                    Upload
                                    <input type="file" hidden accept="image/*" onChange={(e) => handlePhotoUpload(e, 'fotoTaplakMeja')} />
                                </Button>
                                <TextField fullWidth size="small" placeholder="atau paste URL https://..." value={editForm.fotoTaplakMeja || ''} onChange={(e) => handleEditChange('fotoTaplakMeja', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                                {editForm.fotoTaplakMeja && (editForm.fotoTaplakMeja.startsWith('http') || editForm.fotoTaplakMeja.startsWith('data:')) && (
                                    <>
                                        <Box component="img" src={editForm.fotoTaplakMeja} alt="Taplak" onClick={() => setImagePreview(editForm.fotoTaplakMeja)} sx={{ width: 50, height: 50, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', flexShrink: 0 }} onError={(e) => { e.target.style.display = 'none'; }} />
                                        <Button size="small" onClick={() => handleEditChange('fotoTaplakMeja', '')} sx={{ color: '#ef4444', minWidth: 'auto' }}><X size={14} /></Button>
                                    </>
                                )}
                            </Box>
                        </Grid>
                    </Grid>

                    {/* Floor Mat */}
                    <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#ec4899', mb: 1.5, mt: 3 }}>🟪 Floor Mat</Typography>
                    <Grid container spacing={1.5}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <FormControl fullWidth size="small">
                                <Select value={editForm.floorMat || ''} onChange={(e) => handleEditChange('floorMat', e.target.value)} sx={{ borderRadius: 2 }}>
                                    <MenuItem value="">-- Pilih Status --</MenuItem>
                                    <MenuItem value="Terpasang">Terpasang</MenuItem>
                                    <MenuItem value="Tidak Terpasang">Tidak Terpasang</MenuItem>
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Jumlah Diperlukan" type="number" value={editForm.jumlahFloorMat || 0} onChange={(e) => handleEditChange('jumlahFloorMat', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} /></Grid>
                        <Grid size={12}><TextField fullWidth size="small" label="Alasan Tidak Terpasang" value={editForm.alasanFloorMat || ''} onChange={(e) => handleEditChange('alasanFloorMat', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} /></Grid>
                        <Grid size={12}>
                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Foto After Floor Mat</Typography>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                <Button variant="outlined" size="small" component="label" startIcon={<Camera size={15} />} sx={{ borderRadius: 2, borderColor: '#d1d5db', flexShrink: 0 }}>
                                    Upload
                                    <input type="file" hidden accept="image/*" onChange={(e) => handlePhotoUpload(e, 'fotoFloorMat')} />
                                </Button>
                                <TextField fullWidth size="small" placeholder="atau paste URL https://..." value={editForm.fotoFloorMat || ''} onChange={(e) => handleEditChange('fotoFloorMat', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                                {editForm.fotoFloorMat && (editForm.fotoFloorMat.startsWith('http') || editForm.fotoFloorMat.startsWith('data:')) && (
                                    <>
                                        <Box component="img" src={editForm.fotoFloorMat} alt="Floor Mat" onClick={() => setImagePreview(editForm.fotoFloorMat)} sx={{ width: 50, height: 50, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', flexShrink: 0 }} onError={(e) => { e.target.style.display = 'none'; }} />
                                        <Button size="small" onClick={() => handleEditChange('fotoFloorMat', '')} sx={{ color: '#ef4444', minWidth: 'auto' }}><X size={14} /></Button>
                                    </>
                                )}
                            </Box>
                        </Grid>
                    </Grid>

                    {/* Tray */}
                    <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#06b6d4', mb: 1.5, mt: 3 }}>🍽️ Tray</Typography>
                    <Grid container spacing={1.5}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <FormControl fullWidth size="small">
                                <Select value={editForm.tray || ''} onChange={(e) => handleEditChange('tray', e.target.value)} sx={{ borderRadius: 2 }}>
                                    <MenuItem value="">-- Pilih Status --</MenuItem>
                                    <MenuItem value="Terpasang">Terpasang</MenuItem>
                                    <MenuItem value="Tidak Terpasang">Tidak Terpasang</MenuItem>
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Jumlah Diperlukan" type="number" value={editForm.jumlahTray || 0} onChange={(e) => handleEditChange('jumlahTray', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} /></Grid>
                        <Grid size={12}><TextField fullWidth size="small" label="Alasan Tidak Terpasang" value={editForm.alasanTray || ''} onChange={(e) => handleEditChange('alasanTray', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} /></Grid>
                        <Grid size={12}>
                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Foto After Tray</Typography>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                <Button variant="outlined" size="small" component="label" startIcon={<Camera size={15} />} sx={{ borderRadius: 2, borderColor: '#d1d5db', flexShrink: 0 }}>
                                    Upload
                                    <input type="file" hidden accept="image/*" onChange={(e) => handlePhotoUpload(e, 'fotoTray')} />
                                </Button>
                                <TextField fullWidth size="small" placeholder="atau paste URL https://..." value={editForm.fotoTray || ''} onChange={(e) => handleEditChange('fotoTray', e.target.value)} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                                {editForm.fotoTray && (editForm.fotoTray.startsWith('http') || editForm.fotoTray.startsWith('data:')) && (
                                    <>
                                        <Box component="img" src={editForm.fotoTray} alt="Tray" onClick={() => setImagePreview(editForm.fotoTray)} sx={{ width: 50, height: 50, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', flexShrink: 0 }} onError={(e) => { e.target.style.display = 'none'; }} />
                                        <Button size="small" onClick={() => handleEditChange('fotoTray', '')} sx={{ color: '#ef4444', minWidth: 'auto' }}><X size={14} /></Button>
                                    </>
                                )}
                            </Box>
                        </Grid>
                    </Grid>
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    <Button onClick={() => setEditDialogOpen(false)} disabled={editLoading} sx={{ borderRadius: 999, color: '#6b7280' }}>Batal</Button>
                    <Button variant="contained" onClick={handleSaveEdit} disabled={editLoading}
                        startIcon={editLoading ? <CircularProgress size={16} /> : <Save size={16} />}
                        sx={{ bgcolor: '#f59e0b', '&:hover': { bgcolor: '#d97706' }, borderRadius: 999, px: 2.5 }}>
                        {editLoading ? 'Menyimpan...' : 'Simpan Perubahan'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* UPLOAD DIALOG */}
            <Dialog open={uploadDialogOpen} onClose={() => !uploading && setUploadDialogOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}><CloudUpload size={20} /> Upload Data POSM</DialogTitle>
                <DialogContent dividers>
                    {uploadError && <Alert severity="error" sx={{ mb: 1.5 }}>{uploadError}</Alert>}
                    {!previewData.length && !uploading && (
                        <Box>
                            <Alert severity="info" sx={{ mb: 1.5 }}><strong>Panduan:</strong> Download template ({POSM_COLUMNS.length} kolom termasuk Tray) -&gt; Isi data -&gt; Upload. Bulan & Tahun otomatis dari Tanggal.</Alert>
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
                            <Alert severity="success" sx={{ mb: 1.5 }}><strong>{previewData.length} data</strong> berhasil dibaca.</Alert>
                            <TableContainer sx={{ maxHeight: 250, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
                                <Table size="small" stickyHeader>
                                    <TableHead><TableRow>{['#', 'Tanggal', 'Kantin', 'Sekolah', 'Area', 'Stiker', 'Banner', 'Taplak', 'Floor Mat', 'Tray'].map(h => <TableCell key={h} sx={{ bgcolor: '#f9fafb', fontWeight: 600 }}>{h}</TableCell>)}</TableRow></TableHead>
                                    <TableBody>{previewData.slice(0, 20).map((row, idx) => (
                                        <TableRow key={idx}>
                                            <TableCell>{idx + 1}</TableCell>
                                            <TableCell>{formatDate(row.tanggal)}</TableCell>
                                            <TableCell>{row.kantinName || '-'}</TableCell>
                                            <TableCell>{row.namaSekolah || '-'}</TableCell>
                                            <TableCell>{row.area || '-'}</TableCell>
                                            <TableCell><Chip label={row.stikerChiller || '-'} size="small" color={getStatusColor(row.stikerChiller)} sx={{ height: 20, fontSize: '0.65rem' }} /></TableCell>
                                            <TableCell><Chip label={row.bannerKantin || '-'} size="small" color={getStatusColor(row.bannerKantin)} sx={{ height: 20, fontSize: '0.65rem' }} /></TableCell>
                                            <TableCell><Chip label={row.taplakMeja || '-'} size="small" color={getStatusColor(row.taplakMeja)} sx={{ height: 20, fontSize: '0.65rem' }} /></TableCell>
                                            <TableCell><Chip label={row.floorMat || '-'} size="small" color={getStatusColor(row.floorMat)} sx={{ height: 20, fontSize: '0.65rem' }} /></TableCell>
                                            <TableCell><Chip label={row.tray || '-'} size="small" color={getStatusColor(row.tray)} sx={{ height: 20, fontSize: '0.65rem' }} /></TableCell>
                                        </TableRow>
                                    ))}</TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}
                    {uploading && (<Box sx={{ py: 3 }}><Typography variant="subtitle1" align="center" gutterBottom>Menyimpan data ke Firebase...</Typography><LinearProgress variant="determinate" value={uploadProgress} sx={{ my: 2, height: 8, borderRadius: 4 }} /><Typography variant="caption" color="text.secondary" align="center" display="block">{uploadProgress}% - Mohon tunggu</Typography></Box>)}
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}><Button onClick={() => setUploadDialogOpen(false)} disabled={uploading} sx={{ borderRadius: 999 }}>Batal</Button>{previewData.length > 0 && !uploading && <Button variant="contained" onClick={handleSaveToFirebase} startIcon={<Check size={16} />} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999 }}>Simpan {previewData.length} Data</Button>}</DialogActions>
            </Dialog>

            {/* DETAIL DIALOG */}
            <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Package size={20} /> Detail POSM</Box>
                    <IconButton size="small" onClick={() => setDetailOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers sx={{ p: 0, maxHeight: 600, overflow: 'auto' }}>
                    {selectedPOSM && (
                        <Box sx={{ p: 2 }}>
                            <Typography sx={{ fontWeight: 700, fontSize: '1rem', color: '#111827', mb: 0.5 }}>{selectedPOSM.namaSekolah || '-'}</Typography>
                            <Typography sx={{ fontSize: '0.82rem', color: '#6b7280', mb: 2 }}>{selectedPOSM.kantinName || '-'} | {selectedPOSM.area || '-'} | {selectedPOSM.namaPersonil || '-'}</Typography>

                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#3b82f6', mb: 1, mt: 2 }}>Informasi Umum</Typography>
                            <Grid container spacing={1.5}>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Timestamp</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{formatTstamp(selectedPOSM.timestamp)}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Tanggal</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{formatDate(selectedPOSM.tanggal)}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Bulan / Tahun</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedPOSM.bulan || '-'} / {selectedPOSM.tahun || '-'}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Nama Personil</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedPOSM.namaPersonil || '-'}</Typography></Grid>
                            </Grid>

                            {selectedPOSM.fotoAbsen && selectedPOSM.fotoAbsen.startsWith('http') && (
                                <>
                                    <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#3b82f6', mb: 1, mt: 3 }}>Foto Absen di Kantin</Typography>
                                    <Box component="img" src={selectedPOSM.fotoAbsen} alt="Absen" onClick={() => setImagePreview(selectedPOSM.fotoAbsen)} sx={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.9 } }} onError={(e) => { e.target.style.display = 'none'; }} />
                                </>
                            )}

                            {/* Stiker Chiller */}
                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#10b981', mb: 1, mt: 3 }}>🏷️ Stiker Chiller</Typography>
                            <Paper sx={{ p: 2, bgcolor: isTerpasang(selectedPOSM.stikerChiller) ? '#f0fdf4' : '#fef2f2', border: `1px solid ${isTerpasang(selectedPOSM.stikerChiller) ? '#bbf7d0' : '#fecaca'}`, borderRadius: 2 }}>
                                <Grid container spacing={1.5}>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Status</Typography><Chip label={selectedPOSM.stikerChiller || '-'} size="small" color={getStatusColor(selectedPOSM.stikerChiller)} sx={{ mt: 0.5, height: 24, fontWeight: 600, borderRadius: 999 }} /></Grid>
                                    <Grid size={12}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Alasan Tidak Terpasang</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedPOSM.alasanStikerChiller || '-'}</Typography></Grid>
                                    {selectedPOSM.fotoStikerChiller && selectedPOSM.fotoStikerChiller.startsWith('http') && (
                                        <Grid size={12}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Foto After</Typography><Box component="img" src={selectedPOSM.fotoStikerChiller} alt="Stiker" onClick={() => setImagePreview(selectedPOSM.fotoStikerChiller)} sx={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.9 } }} onError={(e) => { e.target.style.display = 'none'; }} /></Grid>
                                    )}
                                </Grid>
                            </Paper>

                            {/* Banner Kantin */}
                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#8b5cf6', mb: 1, mt: 3 }}>🚩 Banner Kantin</Typography>
                            <Paper sx={{ p: 2, bgcolor: isTerpasang(selectedPOSM.bannerKantin) ? '#f0fdf4' : '#fef2f2', border: `1px solid ${isTerpasang(selectedPOSM.bannerKantin) ? '#bbf7d0' : '#fecaca'}`, borderRadius: 2 }}>
                                <Grid container spacing={1.5}>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Status</Typography><Chip label={selectedPOSM.bannerKantin || '-'} size="small" color={getStatusColor(selectedPOSM.bannerKantin)} sx={{ mt: 0.5, height: 24, fontWeight: 600, borderRadius: 999 }} /></Grid>
                                    <Grid size={12}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Alasan Tidak Terpasang</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedPOSM.alasanBannerKantin || '-'}</Typography></Grid>
                                    {selectedPOSM.fotoBannerKantin && selectedPOSM.fotoBannerKantin.startsWith('http') && (
                                        <Grid size={12}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Foto After</Typography><Box component="img" src={selectedPOSM.fotoBannerKantin} alt="Banner" onClick={() => setImagePreview(selectedPOSM.fotoBannerKantin)} sx={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.9 } }} onError={(e) => { e.target.style.display = 'none'; }} /></Grid>
                                    )}
                                </Grid>
                            </Paper>

                            {/* Taplak Meja */}
                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#f59e0b', mb: 1, mt: 3 }}>🧵 Taplak Meja</Typography>
                            <Paper sx={{ p: 2, bgcolor: isTerpasang(selectedPOSM.taplakMeja) ? '#f0fdf4' : '#fef2f2', border: `1px solid ${isTerpasang(selectedPOSM.taplakMeja) ? '#bbf7d0' : '#fecaca'}`, borderRadius: 2 }}>
                                <Grid container spacing={1.5}>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Status</Typography><Chip label={selectedPOSM.taplakMeja || '-'} size="small" color={getStatusColor(selectedPOSM.taplakMeja)} sx={{ mt: 0.5, height: 24, fontWeight: 600, borderRadius: 999 }} /></Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Jumlah Diperlukan</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedPOSM.jumlahTaplak || 0}</Typography></Grid>
                                    <Grid size={12}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Alasan Tidak Terpasang</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedPOSM.alasanTaplakMeja || '-'}</Typography></Grid>
                                    {selectedPOSM.fotoTaplakMeja && selectedPOSM.fotoTaplakMeja.startsWith('http') && (
                                        <Grid size={12}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Foto After</Typography><Box component="img" src={selectedPOSM.fotoTaplakMeja} alt="Taplak" onClick={() => setImagePreview(selectedPOSM.fotoTaplakMeja)} sx={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.9 } }} onError={(e) => { e.target.style.display = 'none'; }} /></Grid>
                                    )}
                                </Grid>
                            </Paper>

                            {/* Floor Mat */}
                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#ec4899', mb: 1, mt: 3 }}>🟪 Floor Mat</Typography>
                            <Paper sx={{ p: 2, bgcolor: isTerpasang(selectedPOSM.floorMat) ? '#f0fdf4' : '#fef2f2', border: `1px solid ${isTerpasang(selectedPOSM.floorMat) ? '#bbf7d0' : '#fecaca'}`, borderRadius: 2 }}>
                                <Grid container spacing={1.5}>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Status</Typography><Chip label={selectedPOSM.floorMat || '-'} size="small" color={getStatusColor(selectedPOSM.floorMat)} sx={{ mt: 0.5, height: 24, fontWeight: 600, borderRadius: 999 }} /></Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Jumlah Diperlukan</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedPOSM.jumlahFloorMat || 0}</Typography></Grid>
                                    <Grid size={12}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Alasan Tidak Terpasang</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedPOSM.alasanFloorMat || '-'}</Typography></Grid>
                                    {selectedPOSM.fotoFloorMat && selectedPOSM.fotoFloorMat.startsWith('http') && (
                                        <Grid size={12}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Foto After</Typography><Box component="img" src={selectedPOSM.fotoFloorMat} alt="Floor Mat" onClick={() => setImagePreview(selectedPOSM.fotoFloorMat)} sx={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.9 } }} onError={(e) => { e.target.style.display = 'none'; }} /></Grid>
                                    )}
                                </Grid>
                            </Paper>

                            {/* Tray */}
                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#06b6d4', mb: 1, mt: 3 }}>🍽️ Tray</Typography>
                            <Paper sx={{ p: 2, bgcolor: isTerpasang(selectedPOSM.tray) ? '#f0fdf4' : '#fef2f2', border: `1px solid ${isTerpasang(selectedPOSM.tray) ? '#bbf7d0' : '#fecaca'}`, borderRadius: 2 }}>
                                <Grid container spacing={1.5}>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Status</Typography><Chip label={selectedPOSM.tray || '-'} size="small" color={getStatusColor(selectedPOSM.tray)} sx={{ mt: 0.5, height: 24, fontWeight: 600, borderRadius: 999 }} /></Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Jumlah Diperlukan</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedPOSM.jumlahTray || 0}</Typography></Grid>
                                    <Grid size={12}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Alasan Tidak Terpasang</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedPOSM.alasanTray || '-'}</Typography></Grid>
                                    {selectedPOSM.fotoTray && selectedPOSM.fotoTray.startsWith('http') && (
                                        <Grid size={12}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Foto After</Typography><Box component="img" src={selectedPOSM.fotoTray} alt="Tray" onClick={() => setImagePreview(selectedPOSM.fotoTray)} sx={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.9 } }} onError={(e) => { e.target.style.display = 'none'; }} /></Grid>
                                    )}
                                </Grid>
                            </Paper>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    {canEdit && <Button onClick={() => { setDetailOpen(false); openEditDialog(selectedPOSM); }} sx={{ borderRadius: 999, color: '#f59e0b' }}>Edit</Button>}
                    <Button variant="contained" onClick={() => setDetailOpen(false)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999 }}>Tutup</Button>
                </DialogActions>
            </Dialog>

            {/* COLUMN TOGGLE POPOVER */}
            <Popover open={columnOpen} anchorEl={columnAnchor} onClose={closeColumnPopover} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { width: 340, maxHeight: 560, display: 'flex', flexDirection: 'column', borderRadius: 2, boxShadow: '0 12px 40px rgba(15,23,42,0.12)', border: '1px solid #e5e7eb' } } }}>
                <Box sx={{ p: 1.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: '#3b82f6', color: 'white' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontWeight: 600, fontSize: '0.85rem' }}>Tampilkan Kolom</Typography><IconButton size="small" onClick={closeColumnPopover} sx={{ color: 'white', width: 24, height: 24 }}><X size={16} /></IconButton></Box>
                    <Typography sx={{ fontSize: '0.68rem', opacity: 0.9, mt: 0.25 }}>{visibleKeys.length} dari {POSM_COLUMNS.length} kolom aktif</Typography>
                </Box>
                <Box sx={{ p: 1, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', gap: 0.5 }}><Button size="small" variant="text" onClick={selectAllColumns} sx={{ fontSize: '0.7rem', color: '#3b82f6', minWidth: 0, px: 1 }}>Tampilkan Semua</Button><Button size="small" variant="text" onClick={clearAllColumns} sx={{ fontSize: '0.7rem', color: '#ef4444', minWidth: 0, px: 1 }}>Sembunyikan Semua</Button></Box>
                <Box sx={{ p: 1, borderBottom: '1px solid', borderColor: 'divider' }}><TextField fullWidth size="small" placeholder="Cari kolom..." value={columnSearch} onChange={(e) => setColumnSearch(e.target.value)} slotProps={{ input: { startAdornment: (<InputAdornment position="start"><SearchIcon size={14} color="#9ca3af" /></InputAdornment>) } }} sx={{ '& .MuiInputBase-root': { fontSize: '0.78rem', borderRadius: 999 } }} /></Box>
                <Box sx={{ flex: 1, overflowY: 'auto' }}>
                    {filteredColumnList.length === 0 ? (<Box sx={{ p: 3, textAlign: 'center' }}><Typography sx={{ fontSize: '0.78rem', color: '#94a3b8' }}>Tidak ada kolom ditemukan</Typography></Box>) : (
                        filteredColumnList.map((col) => {
                            const isChecked = visibleKeys.includes(col.key);
                            return (
                                <Box key={col.key} onClick={() => toggleColumn(col.key)} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.25, py: 0.75, cursor: 'pointer', borderBottom: '1px solid', borderColor: 'rgba(229,231,235,0.6)', bgcolor: isChecked ? 'rgba(59,130,246,0.04)' : 'transparent', '&:hover': { bgcolor: 'rgba(59,130,246,0.08)' } }}>
                                    <Checkbox checked={isChecked} size="small" onClick={(e) => e.stopPropagation()} onChange={() => toggleColumn(col.key)} sx={{ color: '#3b82f6', '&.Mui-checked': { color: '#3b82f6' }, p: 0.5 }} />
                                    <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontSize: '0.75rem', fontWeight: isChecked ? 600 : 400, color: isChecked ? '#111827' : '#6b7280', lineHeight: 1.3 }} noWrap>{col.label}</Typography><Typography sx={{ fontSize: '0.62rem', color: '#94a3b8' }} noWrap>{col.excel}</Typography></Box>
                                    <Chip label={col.type} size="small" sx={{ fontSize: '0.6rem', height: 18, bgcolor: 'rgba(59,130,246,0.08)', color: '#3b82f6', fontWeight: 500, borderRadius: 999 }} />
                                </Box>
                            );
                        })
                    )}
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
