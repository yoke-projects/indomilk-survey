import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    Box, Typography, Button, TextField, Paper, IconButton,
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
    Chip, CircularProgress, Alert, Grid, InputAdornment, Dialog,
    DialogTitle, DialogContent, DialogActions,
    Tooltip, Pagination, Collapse, Select, MenuItem, FormControl, Popover
} from '@mui/material';
import {
    Download, Eye, X, Info, ChevronLeft, ChevronRight,
    Filter, RotateCcw, ChevronDown, ChevronUp,
    Clock, Columns3, Search as SearchIcon, UserCheck, UserX,
    Calendar, MapPin, Camera, AlertCircle, Edit, Save, Trash2, Navigation
} from 'lucide-react';
import { ref, onValue, update, remove } from 'firebase/database';
import { db } from '../firebase';
import * as XLSX from 'xlsx-js-style';  // ✅ GANTI dari 'xlsx' ke 'xlsx-js-style'
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';  // ✅ TAMBAH untuk toast
import {
    parseTanggal, formatTanggal, formatTimestamp, getNamaBulan
} from '../utils/posmColumns';

const ROWS_PER_PAGE = 25;
const STORAGE_KEY = 'indomilk_absensi_visible_columns';
const ABSENSI_COLUMNS = [
    { key: 'timestamp', label: 'Timestamp', type: 'datetime', width: 160 },
    { key: 'tanggal', label: 'Tanggal', type: 'date', width: 110 },
    { key: 'bulan', label: 'Bulan', type: 'text', width: 100 },
    { key: 'tahun', label: 'Tahun', type: 'text', width: 80 },
    { key: 'userid', label: 'User ID', type: 'text', width: 120 },
    { key: 'namaPersonil', label: 'Nama Personil', type: 'text', width: 150 },
    { key: 'role', label: 'Role', type: 'text', width: 120 },
    { key: 'area', label: 'Area', type: 'text', width: 120 },
    { key: 'region', label: 'Region', type: 'text', width: 120 },
    { key: 'statusAbsenMasuk', label: 'Status Masuk', type: 'status', width: 120 },
    { key: 'jamAbsenMasuk', label: 'Jam Masuk', type: 'text', width: 100 },
    { key: 'tagLokasiMasuk', label: 'Lokasi Masuk', type: 'text', width: 150 },
    { key: 'alamatMasuk', label: 'Alamat Masuk', type: 'text', width: 250 },
    { key: 'fotoAbsenMasuk', label: 'Foto Masuk', type: 'url', width: 80 },
    { key: 'statusAbsenPulang', label: 'Status Pulang', type: 'status', width: 120 },
    { key: 'jamAbsenPulang', label: 'Jam Pulang', type: 'text', width: 100 },
    { key: 'tagLokasiPulang', label: 'Lokasi Pulang', type: 'text', width: 150 },
    { key: 'alamatPulang', label: 'Alamat Pulang', type: 'text', width: 250 },
    { key: 'fotoAbsenPulang', label: 'Foto Pulang', type: 'url', width: 80 },
    { key: 'remarks', label: 'Remarks', type: 'text', width: 180 },
];

const EMPTY_FILTER = {
    area: '', namaPersonil: '', role: '', region: '',
    statusMasuk: '', statusPulang: '',
    bulan: '', tahun: '', tanggalDari: '', tanggalSampai: ''
};

// ===== REVERSE GEOCODING (Nominatim OpenStreetMap) =====
const getAlamatDariKoordinat = async (lat, lng) => {
    try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
        const response = await fetch(url, { headers: { 'Accept-Language': 'id' } });
        if (!response.ok) throw new Error('Geocoding failed');
        const data = await response.json();
        return data.display_name || `${lat}, ${lng}`;
    } catch (err) {
        console.error('Geocoding error:', err);
        return `${lat}, ${lng}`;
    }
};

// ===== HELPER: Parse koordinat string =====
const parseKoordinat = (str) => {
    if (!str) return null;
    const parts = String(str).split(',').map(c => parseFloat(c.trim()));
    if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        return { lat: parts[0], lng: parts[1] };
    }
    return null;
};

const getStatusColor = (status) => {
    if (!status) return 'default';
    const v = String(status).toLowerCase().trim();
    if (v === 'hadir' || v === 'tepat waktu') return 'success';
    if (v === 'terlambat') return 'warning';
    if (v === 'tidak hadir' || v === 'alpha' || v === 'izin' || v === 'sakit') return 'error';
    return 'default';
};

const getStatusLabel = (status) => {
    if (!status) return '-';
    const v = String(status).toLowerCase().trim();
    if (v === 'hadir' || v === 'tepat waktu') return 'Hadir';
    if (v === 'terlambat') return 'Terlambat';
    if (v === 'tidak hadir' || v === 'alpha') return 'Tidak Hadir';
    if (v === 'izin') return 'Izin';
    if (v === 'sakit') return 'Sakit';
    return status;
};

// ===== HELPER: Warna Status untuk Excel =====
const getStatusExcelStyle = (status) => {
    const v = String(status || '').toLowerCase().trim();
    if (v === 'hadir' || v === 'tepat waktu') {
        return { font: { bold: true, color: { rgb: '065F46' }, sz: 10 }, fill: { fgColor: { rgb: 'F0FDF4' } }, alignment: { horizontal: 'center' } };
    }
    if (v === 'terlambat') {
        return { font: { bold: true, color: { rgb: '92400E' }, sz: 10 }, fill: { fgColor: { rgb: 'FEF3C7' } }, alignment: { horizontal: 'center' } };
    }
    if (v === 'tidak hadir' || v === 'alpha') {
        return { font: { bold: true, color: { rgb: '991B1B' }, sz: 10 }, fill: { fgColor: { rgb: 'FEF2F2' } }, alignment: { horizontal: 'center' } };
    }
    if (v === 'izin') {
        return { font: { bold: true, color: { rgb: '1E40AF' }, sz: 10 }, fill: { fgColor: { rgb: 'EFF6FF' } }, alignment: { horizontal: 'center' } };
    }
    if (v === 'sakit') {
        return { font: { bold: true, color: { rgb: '7C2D12' }, sz: 10 }, fill: { fgColor: { rgb: 'FFF7ED' } }, alignment: { horizontal: 'center' } };
    }
    return { font: { color: { rgb: '6B7280' }, sz: 10 }, alignment: { horizontal: 'center' } };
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

export default function Absensi() {
    const [absensiData, setAbsensiData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [detailOpen, setDetailOpen] = useState(false);
    const [selectedRow, setSelectedRow] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [page, setPage] = useState(1);
    const [filterOpen, setFilterOpen] = useState(true);
    const [filterDraft, setFilterDraft] = useState({ ...EMPTY_FILTER });
    const [activeFilter, setActiveFilter] = useState({ ...EMPTY_FILTER });
    const [alamatCache, setAlamatCache] = useState({});
    const [alamatLoading, setAlamatLoading] = useState({});
    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [editLoading, setEditLoading] = useState(false);
    const [editFormData, setEditFormData] = useState({});
    const [editOriginalId, setEditOriginalId] = useState('');
    const [editNotification, setEditNotification] = useState(null);
    const [visibleKeys, setVisibleKeys] = useState(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) return ABSENSI_COLUMNS.map(c => c.key).filter(k => parsed.includes(k));
            }
        } catch { /* ignore */ }
        return ABSENSI_COLUMNS.map(c => c.key);
    });
    const [columnAnchor, setColumnAnchor] = useState(null);
    const [columnSearch, setColumnSearch] = useState('');
    const columnOpen = Boolean(columnAnchor);

    useEffect(() => {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(visibleKeys)); } catch { /* ignore */ }
    }, [visibleKeys]);

    const visibleColumns = useMemo(() => ABSENSI_COLUMNS.filter(c => visibleKeys.includes(c.key)), [visibleKeys]);
    const toggleColumn = (key) => setVisibleKeys(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
    const selectAllColumns = () => setVisibleKeys(ABSENSI_COLUMNS.map(c => c.key));
    const clearAllColumns = () => setVisibleKeys([]);
    const closeColumnPopover = () => { setColumnAnchor(null); setColumnSearch(''); };
    const filteredColumnList = useMemo(() => {
        if (!columnSearch) return ABSENSI_COLUMNS;
        const q = columnSearch.toLowerCase();
        return ABSENSI_COLUMNS.filter(c => c.label.toLowerCase().includes(q));
    }, [columnSearch]);

    // ===== LOAD DATA =====
    useEffect(() => {
        const absensiRef = ref(db, 'absen_data');
        const unsubscribe = onValue(absensiRef, (snapshot) => {
            const data = snapshot.val();
            if (data) {
                const arr = Object.keys(data).map((key) => ({ id: key, ...data[key] }));
                arr.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
                setAbsensiData(arr);
            } else {
                setAbsensiData([]);
            }
            setLoading(false);
        }, (err) => {
            console.error(err);
            setError('Gagal memuat data absensi.');
            setLoading(false);
        });
        return () => unsubscribe();
    }, []);

    // ===== REVERSE GEOCODING =====
    useEffect(() => {
        if (!detailOpen || !selectedRow) return;
        const fetchAlamat = async (coordStr, key) => {
            const coord = parseKoordinat(coordStr);
            if (!coord) return;
            const cacheKey = `${coord.lat},${coord.lng}`;
            if (alamatCache[cacheKey]) return;
            setAlamatLoading(prev => ({ ...prev, [key]: true }));
            const alamat = await getAlamatDariKoordinat(coord.lat, coord.lng);
            setAlamatCache(prev => ({ ...prev, [cacheKey]: alamat }));
            setAlamatLoading(prev => ({ ...prev, [key]: false }));
        };
        fetchAlamat(selectedRow.tagLokasiMasuk, 'masuk');
        fetchAlamat(selectedRow.tagLokasiPulang, 'pulang');
    }, [detailOpen, selectedRow, alamatCache]);

    // ===== FILTER =====
    const handleFilterChange = useCallback((field, value) => {
        setFilterDraft(prev => ({ ...prev, [field]: value }));
    }, []);
    const handleApplyFilter = useCallback(() => {
        setActiveFilter({ ...filterDraft });
        setPage(1);
        toast.success('✅ Filter diterapkan!');
    }, [filterDraft]);
    const handleResetFilter = useCallback(() => {
        setFilterDraft({ ...EMPTY_FILTER });
        setActiveFilter({ ...EMPTY_FILTER });
        setPage(1);
        toast('🔄 Filter direset', { icon: '🔄' });
    }, []);

    const activeFilterCount = useMemo(() =>
        Object.values(activeFilter).filter(v => v !== '' && v !== null && v !== undefined).length,
    [activeFilter]);

    const filteredAbsensi = useMemo(() => {
        return absensiData.filter(p => {
            const f = activeFilter;
            if (f.area && !(p.area || '').toLowerCase().includes(f.area.toLowerCase())) return false;
            if (f.namaPersonil && !(p.namaPersonil || '').toLowerCase().includes(f.namaPersonil.toLowerCase())) return false;
            if (f.region && !(p.region || '').toLowerCase().includes(f.region.toLowerCase())) return false;
            if (f.role && p.role !== f.role) return false;
            if (f.statusMasuk && p.statusAbsenMasuk !== f.statusMasuk) return false;
            if (f.statusPulang && p.statusAbsenPulang !== f.statusPulang) return false;
            if (f.bulan && p.bulan !== f.bulan) return false;
            if (f.tahun && String(p.tahun) !== String(f.tahun)) return false;
            if (f.tanggalDari) {
                const dari = parseTanggal(f.tanggalDari);
                const tgl = parseTanggal(p.tanggal);
                if (!tgl || !dari || tgl < dari) return false;
            }
            if (f.tanggalSampai) {
                const sampai = parseTanggal(f.tanggalSampai);
                const tgl = parseTanggal(p.tanggal);
                if (!tgl || !sampai || tgl > sampai) return false;
            }
            return true;
        });
    }, [absensiData, activeFilter]);

    const totalPages = Math.ceil(filteredAbsensi.length / ROWS_PER_PAGE) || 1;
    const paginatedAbsensi = filteredAbsensi.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);

    const stats = useMemo(() => {
        const total = filteredAbsensi.length;
        const hadirMasuk = filteredAbsensi.filter(p => {
            const v = String(p.statusAbsenMasuk || '').toLowerCase().trim();
            return v === 'hadir' || v === 'tepat waktu';
        }).length;
        const terlambatMasuk = filteredAbsensi.filter(p => {
            const v = String(p.statusAbsenMasuk || '').toLowerCase().trim();
            return v === 'terlambat';
        }).length;
        const tidakHadirMasuk = filteredAbsensi.filter(p => {
            const v = String(p.statusAbsenMasuk || '').toLowerCase().trim();
            return v === 'tidak hadir' || v === 'alpha' || v === 'izin' || v === 'sakit';
        }).length;
        const hadirPulang = filteredAbsensi.filter(p => {
            const v = String(p.statusAbsenPulang || '').toLowerCase().trim();
            return v === 'hadir' || v === 'tepat waktu';
        }).length;
        return { total, hadirMasuk, terlambatMasuk, tidakHadirMasuk, hadirPulang };
    }, [filteredAbsensi]);

    // ===== EDIT HANDLERS =====
    const openEditDialog = (row) => {
        setEditOriginalId(row.id);
        setEditFormData({
            ...row,
            statusAbsenMasuk: row.statusAbsenMasuk || '',
            jamAbsenMasuk: row.jamAbsenMasuk || '',
            tagLokasiMasuk: row.tagLokasiMasuk || '',
            fotoAbsenMasuk: row.fotoAbsenMasuk || '',
            statusAbsenPulang: row.statusAbsenPulang || '',
            jamAbsenPulang: row.jamAbsenPulang || '',
            tagLokasiPulang: row.tagLokasiPulang || '',
            fotoAbsenPulang: row.fotoAbsenPulang || '',
            remarks: row.remarks || '',
        });
        setEditNotification(null);
        setEditDialogOpen(true);
    };

    const handleEditFormChange = (field, value) => {
        setEditFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleSaveEdit = async () => {
        setEditLoading(true);
        try {
            const payload = {
                statusAbsenMasuk: editFormData.statusAbsenMasuk,
                jamAbsenMasuk: editFormData.jamAbsenMasuk,
                tagLokasiMasuk: editFormData.tagLokasiMasuk,
                fotoAbsenMasuk: editFormData.fotoAbsenMasuk,
                statusAbsenPulang: editFormData.statusAbsenPulang,
                jamAbsenPulang: editFormData.jamAbsenPulang,
                tagLokasiPulang: editFormData.tagLokasiPulang,
                fotoAbsenPulang: editFormData.fotoAbsenPulang,
                remarks: editFormData.remarks,
                updatedAt: new Date().toISOString(),
            };
            await update(ref(db, `absen_data/${editOriginalId}`), payload);
            setEditNotification({ type: 'success', message: 'Data absensi berhasil diupdate!' });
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

    const handleDelete = async (id, namaPersonil) => {
        if (window.confirm(`Yakin ingin menghapus data absensi ${namaPersonil || 'ini'}?`)) {
            try {
                await remove(ref(db, `absen_data/${id}`));
                toast.success('🗑️ Data berhasil dihapus!');
            } catch (err) {
                console.error(err);
                toast.error('Gagal menghapus data.');
            }
        }
    };

    // ===== EXPORT EXCEL DENGAN HEADER BIRU =====
    // ===== HELPER: Truncate string agar tidak melebihi 32.767 karakter (limit Excel) =====
const truncateForExcel = (value, maxLen = 32000) => {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (str.length > maxLen) {
        return str.substring(0, maxLen) + '... (truncated)';
    }
    return str;
};

// ===== EXPORT =====
const handleExport = () => {
    if (filteredAbsensi.length === 0) {
        toast.error('Tidak ada data untuk di-export.');
        return;
    }

    const exportData = filteredAbsensi.map(p => {
        const row = {};
        ABSENSI_COLUMNS.forEach(col => {
            let value = '';
            if (col.key === 'alamatMasuk') {
                const coord = parseKoordinat(p.tagLokasiMasuk);
                value = coord ? (alamatCache[`${coord.lat},${coord.lng}`] || '') : '';
            } else if (col.key === 'alamatPulang') {
                const coord = parseKoordinat(p.tagLokasiPulang);
                value = coord ? (alamatCache[`${coord.lat},${coord.lng}`] || '') : '';
            } else {
                value = p[col.key] ?? '';
            }
            // ===== FIX: Truncate semua value agar aman untuk Excel =====
            row[col.label] = truncateForExcel(value);
        });
        return row;
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    ws['!cols'] = ABSENSI_COLUMNS.map(c => ({ wch: Math.max(15, c.label.length + 2) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Absensi');
    saveAs(
        new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }),
        `Data_Absensi_${new Date().toISOString().split('T')[0]}.xlsx`
    );
    toast.success(`✅ Berhasil export ${filteredAbsensi.length} data absensi!`);
};
    // ===== RENDER HELPERS =====
    const formatDate = (dateStr) => {
        if (!dateStr) return '-';
        const parsed = parseTanggal(dateStr);
        return parsed ? formatTanggal(parsed) : dateStr;
    };
    const formatTstamp = (dateStr) => {
        if (!dateStr) return '-';
        const parsed = parseTanggal(dateStr);
        return parsed ? formatTimestamp(parsed) : dateStr;
    };
    const getAlamatDariCache = (coordStr) => {
        const coord = parseKoordinat(coordStr);
        if (!coord) return null;
        return alamatCache[`${coord.lat},${coord.lng}`] || null;
    };

    const renderCellValue = (col, value, row) => {
        if (value === null || value === undefined || value === '') {
            if (col.key === 'fotoAbsenMasuk' || col.key === 'fotoAbsenPulang') {
                return <span style={{ color: '#9ca3af', fontSize: '0.75rem' }}>-</span>;
            }
            if (col.key === 'alamatMasuk' || col.key === 'alamatPulang') {
                const coordStr = col.key === 'alamatMasuk' ? row.tagLokasiMasuk : row.tagLokasiPulang;
                const cached = getAlamatDariCache(coordStr);
                if (cached) return <Tooltip title={cached} arrow placement="top"><span style={{ fontSize: '0.72rem', color: '#6b7280' }}>{cached.length > 40 ? cached.substring(0, 40) + '...' : cached}</span></Tooltip>;
                return <span style={{ color: '#cbd5e1', fontSize: '0.75rem' }}>-</span>;
            }
            return <span style={{ color: '#cbd5e1', fontSize: '0.75rem' }}>-</span>;
        }
        if ((col.key === 'fotoAbsenMasuk' || col.key === 'fotoAbsenPulang') && typeof value === 'string' && value.startsWith('http')) {
            return (
                <Box component="img" src={value} alt={col.label} onClick={() => setImagePreview(value)}
                    sx={{ width: 40, height: 40, objectFit: 'cover', borderRadius: '6px', cursor: 'pointer', border: '1px solid #e5e7eb', '&:hover': { opacity: 0.8, transform: 'scale(1.15)' }, transition: 'all 0.2s', display: 'block' }}
                    onError={(e) => { e.target.style.display = 'none'; }} />
            );
        }
        if (col.key === 'statusAbsenMasuk' || col.key === 'statusAbsenPulang') {
            const color = getStatusColor(value);
            const label = getStatusLabel(value);
            return <Chip label={label} size="small" color={color} sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999 }} />;
        }
        if (col.key === 'jamAbsenMasuk' || col.key === 'jamAbsenPulang') {
            return <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#374151' }}>{value}</span>;
        }
        if (col.key === 'alamatMasuk' || col.key === 'alamatPulang') {
            const coordStr = col.key === 'alamatMasuk' ? row.tagLokasiMasuk : row.tagLokasiPulang;
            const cached = getAlamatDariCache(coordStr);
            if (!cached) return <span style={{ color: '#cbd5e1', fontSize: '0.75rem' }}>Belum diambil</span>;
            const display = cached.length > 40 ? cached.substring(0, 40) + '...' : cached;
            return <Tooltip title={cached} arrow placement="top"><span style={{ cursor: 'help', fontSize: '0.72rem', color: '#6b7280' }}>{display}</span></Tooltip>;
        }
        if (col.type === 'datetime') return <span style={{ fontSize: '0.72rem' }}>{formatTstamp(value)}</span>;
        if (col.type === 'date') return <span style={{ fontSize: '0.75rem' }}>{formatDate(value)}</span>;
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

    const colMinWidth = (col) => {
        if (col.type === 'url') return 60;
        if (col.type === 'date') return 100;
        if (col.type === 'datetime') return 140;
        return col.width || 100;
    };

    const fieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 999, bgcolor: 'background.paper' } };

    // ===== RENDER: MAP + ALAMAT SECTION =====
    const renderMapSection = (coordStr, alamatKey, loadingKey) => {
        const coord = parseKoordinat(coordStr);
        if (!coord) return <Typography sx={{ fontSize: '0.75rem', color: '#9ca3af' }}>Tidak ada koordinat</Typography>;
        const delta = 0.005;
        const bbox = `${coord.lng - delta},${coord.lat - delta},${coord.lng + delta},${coord.lat + delta}`;
        const cachedAlamat = alamatCache[`${coord.lat},${coord.lng}`];
        const isLoading = alamatLoading[loadingKey];
        return (
            <Box>
                <Box sx={{ borderRadius: 2, overflow: 'hidden', border: '1px solid #e5e7eb', mt: 1 }}>
                    <iframe
                        width="100%"
                        height="200"
                        style={{ border: 0, display: 'block' }}
                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${coord.lat},${coord.lng}`}
                        title={`Peta ${alamatKey}`}
                    />
                    <Box sx={{ bgcolor: '#f9fafb', px: 1.5, py: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Typography sx={{ fontSize: '0.7rem', color: '#6b7280' }}>
                            Lat: {coord.lat.toFixed(6)}, Lng: {coord.lng.toFixed(6)}
                        </Typography>
                        <Button size="small" href={`https://www.openstreetmap.org/?mlat=${coord.lat}&mlon=${coord.lng}#map=18/${coord.lat}/${coord.lng}`} target="_blank" rel="noopener" sx={{ fontSize: '0.7rem', color: '#3b82f6', textTransform: 'none', minWidth: 'auto', px: 1 }}>
                            Buka di OSM ↗
                        </Button>
                    </Box>
                </Box>
                <Paper sx={{ mt: 1.5, p: 1.5, bgcolor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                        <Navigation size={16} color="#3b82f6" style={{ flexShrink: 0, marginTop: 2 }} />
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography sx={{ fontSize: '0.7rem', fontWeight: 600, color: '#1e40af', mb: 0.5 }}>
                                Alamat Lengkap
                            </Typography>
                            {isLoading ? (
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <CircularProgress size={14} sx={{ color: '#3b82f6' }} />
                                    <Typography sx={{ fontSize: '0.78rem', color: '#6b7280' }}>Mengambil alamat...</Typography>
                                </Box>
                            ) : cachedAlamat ? (
                                <Typography sx={{ fontSize: '0.82rem', color: '#1e40af', fontWeight: 500, lineHeight: 1.5 }}>
                                    {cachedAlamat}
                                </Typography>
                            ) : (
                                <Typography sx={{ fontSize: '0.78rem', color: '#9ca3af', fontStyle: 'italic' }}>
                                    Alamat tidak tersedia
                                </Typography>
                            )}
                        </Box>
                    </Box>
                </Paper>
            </Box>
        );
    };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <Box sx={{ textAlign: 'center' }}>
                    <CircularProgress size={40} sx={{ color: '#3b82f6' }} />
                    <Typography sx={{ mt: 2, color: '#6b7280', fontSize: '0.85rem' }}>Memuat data absensi...</Typography>
                </Box>
            </Box>
        );
    }

    return (
        <Box sx={{ width: '100%', maxWidth: '100%' }}>
            <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontSize: '0.78rem', color: '#6b7280' }}>Home &gt; <span style={{ color: '#111827', fontWeight: 500 }}>Absensi</span></Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2.5, flexWrap: 'wrap', gap: 1.5 }}>
                <Box>
                    <Typography variant="h4" sx={{ color: '#111827', display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Calendar size={28} color="#3b82f6" /> Data Absensi
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#6b7280', mt: 0.5 }}>
                        Monitoring kehadiran personil (masuk & pulang)
                    </Typography>
                </Box>
            </Box>
            {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}
            <Paper sx={{ p: 3, mb: 2, bgcolor: 'white', borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                    <Button variant="outlined" size="small" startIcon={<Download size={15} />} onClick={handleExport} disabled={filteredAbsensi.length === 0}
                        sx={{ borderColor: '#10b981', color: '#10b981', bgcolor: 'rgba(16,185,129,0.04)', '&:hover': { bgcolor: 'rgba(16,185,129,0.08)' }, borderRadius: 999, px: 2 }}>
                        Export Excel
                    </Button>
                    <Button variant="outlined" size="small" startIcon={<Columns3 size={15} />} endIcon={<ChevronDown size={14} />} onClick={(e) => setColumnAnchor(e.currentTarget)}
                        sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>
                        Kolom ({visibleKeys.length}/{ABSENSI_COLUMNS.length})
                    </Button>
                </Box>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5, alignItems: 'center' }}>
                    <PillButton icon={Filter} label="Filter" badge={activeFilterCount} color="primary" onClick={() => setFilterOpen(!filterOpen)} endIcon={filterOpen ? ChevronUp : ChevronDown} />
                </Box>
                {activeFilterCount > 0 && (
                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mb: 1.5 }}>
                        {Object.entries(activeFilter).map(([key, value]) => {
                            if (value === '' || value === null || value === undefined) return null;
                            const labelMap = { area: 'Area', namaPersonil: 'Personil', role: 'Role', region: 'Region', statusMasuk: 'Status Masuk', statusPulang: 'Status Pulang', bulan: 'Bulan', tahun: 'Tahun', tanggalDari: 'Dari', tanggalSampai: 'Sampai' };
                            return <Chip key={key} label={`${labelMap[key] || key}: ${value}`} size="small" onDelete={() => handleFilterChange(key, '')} sx={{ bgcolor: 'rgba(59,130,246,0.08)', color: '#3b82f6', fontWeight: 500, fontSize: '0.72rem', height: 26, borderRadius: 999, border: '1px solid rgba(59,130,246,0.2)' }} />;
                        })}
                    </Box>
                )}
                <Collapse in={filterOpen}>
                    <Box sx={{ pt: 2, borderTop: '1px solid', borderColor: 'divider', mt: 1 }}>
                        <Grid container spacing={1.5}>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Area" value={filterDraft.area} onChange={(e) => handleFilterChange('area', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Nama Personil" value={filterDraft.namaPersonil} onChange={(e) => handleFilterChange('namaPersonil', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" placeholder="Region" value={filterDraft.region} onChange={(e) => handleFilterChange('region', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                                <FormControl fullWidth size="small"><Select value={filterDraft.role} onChange={(e) => handleFilterChange('role', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled>Role</MenuItem><MenuItem value="SPG">SPG</MenuItem><MenuItem value="TEAMLEADER">Team Leader</MenuItem><MenuItem value="MD">MD</MenuItem><MenuItem value="SUPERVISOR">Supervisor</MenuItem></Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                                <FormControl fullWidth size="small"><Select value={filterDraft.statusMasuk} onChange={(e) => handleFilterChange('statusMasuk', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled>Status Masuk</MenuItem><MenuItem value="Hadir">Hadir</MenuItem><MenuItem value="Terlambat">Terlambat</MenuItem><MenuItem value="Tidak Hadir">Tidak Hadir</MenuItem><MenuItem value="Izin">Izin</MenuItem><MenuItem value="Sakit">Sakit</MenuItem></Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                                <FormControl fullWidth size="small"><Select value={filterDraft.statusPulang} onChange={(e) => handleFilterChange('statusPulang', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled>Status Pulang</MenuItem><MenuItem value="Hadir">Hadir</MenuItem><MenuItem value="Terlambat">Terlambat</MenuItem><MenuItem value="Tidak Hadir">Tidak Hadir</MenuItem><MenuItem value="Izin">Izin</MenuItem><MenuItem value="Sakit">Sakit</MenuItem></Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><FormControl fullWidth size="small"><Select value={filterDraft.bulan} onChange={(e) => handleFilterChange('bulan', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled>Bulan</MenuItem>{['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'].map(m => <MenuItem key={m} value={m}>{m}</MenuItem>)}</Select></FormControl></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><FormControl fullWidth size="small"><Select value={filterDraft.tahun} onChange={(e) => handleFilterChange('tahun', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}><MenuItem value="" disabled>Tahun</MenuItem>{[2024, 2025, 2026, 2027].map(y => <MenuItem key={y} value={y}>{y}</MenuItem>)}</Select></FormControl></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" type="date" value={filterDraft.tanggalDari} onChange={(e) => handleFilterChange('tanggalDari', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField fullWidth size="small" type="date" value={filterDraft.tanggalSampai} onChange={(e) => handleFilterChange('tanggalSampai', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={fieldStyle} /></Grid>
                            <Grid size={12}><Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', pt: 1 }}><Button variant="outlined" size="small" startIcon={<RotateCcw size={14} />} onClick={handleResetFilter} sx={{ borderColor: '#ef4444', color: '#ef4444', borderRadius: 999 }}>Reset</Button><Button variant="contained" size="small" startIcon={<UserCheck size={14} />} onClick={handleApplyFilter} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2.5 }}>Terapkan Filter</Button></Box></Grid>
                        </Grid>
                    </Box>
                </Collapse>
            </Paper>
            <Grid container spacing={2} sx={{ mb: 2.5 }}>
                {[
                    { label: 'Total Absen', value: stats.total, color: '#3b82f6', icon: Calendar, desc: 'Semua data' },
                    { label: 'Hadir Masuk', value: stats.hadirMasuk, color: '#10b981', icon: UserCheck, desc: 'Tepat waktu' },
                    { label: 'Terlambat Masuk', value: stats.terlambatMasuk, color: '#f59e0b', icon: AlertCircle, desc: 'Perlu perhatian' },
                    { label: 'Tidak Hadir', value: stats.tidakHadirMasuk, color: '#ef4444', icon: UserX, desc: 'Alpha/Izin/Sakit' },
                    { label: 'Hadir Pulang', value: stats.hadirPulang, color: '#8b5cf6', icon: UserCheck, desc: 'Sudah absen pulang' },
                ].map((card) => {
                    const Icon = card.icon;
                    return (
                        <Grid size={{ xs: 6, sm: 6, md: 2.4 }} key={card.label}>
                            <Paper sx={{ p: 2, position: 'relative', overflow: 'hidden', width: '100%', height: '100%', border: '1px solid #e5e7eb', borderRadius: 2 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Box sx={{ minWidth: 0, flex: 1 }}>
                                        <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: '#6b7280', mb: 0.5 }}>{card.label}</Typography>
                                        <Typography sx={{ fontSize: '1.5rem', fontWeight: 700, color: card.color, lineHeight: 1, letterSpacing: '-0.02em' }}>{card.value}</Typography>
                                        <Typography sx={{ fontSize: '0.65rem', color: '#9ca3af', mt: 0.5 }}>{card.desc}</Typography>
                                    </Box>
                                    <Box sx={{ width: 44, height: 44, borderRadius: 2, flexShrink: 0, background: `${card.color}10`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon size={22} color={card.color} strokeWidth={2} /></Box>
                                </Box>
                            </Paper>
                        </Grid>
                    );
                })}
            </Grid>
            <Paper sx={{ overflow: 'hidden', width: '100%', border: '1px solid #e5e7eb', borderRadius: 2, bgcolor: 'white' }}>
                <TableContainer sx={{ maxHeight: 'calc(100vh - 380px)', overflowX: 'auto', overflowY: 'auto', '&::-webkit-scrollbar': { height: 8, width: 8 }, '&::-webkit-scrollbar-thumb': { background: '#cbd5e1', borderRadius: 8 } }}>
                    <Table stickyHeader size="small" sx={{ width: '100%', tableLayout: 'auto', '& .MuiTableCell-root': { fontSize: '0.75rem', padding: '10px 14px', whiteSpace: 'nowrap', borderBottom: '1px solid #e5e7eb' } }}>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', position: 'sticky', left: 0, zIndex: 4, minWidth: 50, textAlign: 'center' }}>No</TableCell>
                                {visibleColumns.map((col) => (
                                    <TableCell key={col.key} sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', padding: '10px 14px', minWidth: colMinWidth(col), whiteSpace: 'normal', lineHeight: 1.3 }}>
                                        <Tooltip title={col.key} arrow placement="top"><span style={{ cursor: 'help' }}>{col.label}</span></Tooltip> <SortIcon />
                                    </TableCell>
                                ))}
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', textAlign: 'center', position: 'sticky', right: 0, zIndex: 4, minWidth: 110 }}>Aksi</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {paginatedAbsensi.length > 0 ? paginatedAbsensi.map((p, idx) => (
                                <TableRow key={p.id} hover sx={{ '&:hover': { bgcolor: '#f9fafb' } }}>
                                    <TableCell sx={{ position: 'sticky', left: 0, zIndex: 2, background: 'white', fontWeight: 600, color: '#6b7280', textAlign: 'center' }}>{(page - 1) * ROWS_PER_PAGE + idx + 1}</TableCell>
                                    {visibleColumns.map((col) => (
                                        <TableCell key={col.key}>{renderCellValue(col, p[col.key], p)}</TableCell>
                                    ))}
                                    <TableCell align="center" sx={{ position: 'sticky', right: 0, zIndex: 2, background: 'white', padding: '6px' }}>
                                        <Tooltip title="Edit"><IconButton size="small" onClick={() => openEditDialog(p)} sx={{ color: '#f59e0b', padding: '4px' }}><Edit size={16} /></IconButton></Tooltip>
                                        <Tooltip title="Detail"><IconButton size="small" onClick={() => { setSelectedRow(p); setDetailOpen(true); }} sx={{ color: '#3b82f6', padding: '4px' }}><Eye size={16} /></IconButton></Tooltip>
                                        <Tooltip title="Hapus"><IconButton size="small" onClick={() => handleDelete(p.id, p.namaPersonil)} sx={{ color: '#ef4444', padding: '4px' }}><Trash2 size={16} /></IconButton></Tooltip>
                                    </TableCell>
                                </TableRow>
                            )) : (
                                <TableRow><TableCell colSpan={visibleColumns.length + 2} align="center" sx={{ py: 8, color: '#9ca3af', fontSize: '0.85rem' }}>Tidak ada data absensi.</TableCell></TableRow>
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 2.5, py: 1.5, borderTop: '1px solid', borderColor: 'divider', flexWrap: 'wrap', gap: 1 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.78rem' }}>Menampilkan {filteredAbsensi.length === 0 ? 0 : (page - 1) * ROWS_PER_PAGE + 1}-{Math.min(page * ROWS_PER_PAGE, filteredAbsensi.length)} dari {filteredAbsensi.length} data</Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <IconButton size="small" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}><ChevronLeft size={18} /></IconButton>
                        <Pagination count={totalPages} page={page} onChange={(e, v) => setPage(v)} size="small" color="primary" />
                        <IconButton size="small" disabled={page === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}><ChevronRight size={18} /></IconButton>
                    </Box>
                </Box>
            </Paper>
            <Box sx={{ mt: 1.25, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="caption" color="text.secondary">Halaman {page} dari {totalPages}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Info size={13} /> Kolom: {visibleKeys.length}/{ABSENSI_COLUMNS.length} | Filter aktif: {activeFilterCount}</Typography>
            </Box>
            {/* EDIT DIALOG */}
            <Dialog open={editDialogOpen} onClose={() => !editLoading && setEditDialogOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#f59e0b', color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Edit size={20} /> Edit Data Absensi
                    </Box>
                    <IconButton size="small" onClick={() => setEditDialogOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers>
                    {editNotification && <Alert severity={editNotification.type} sx={{ mb: 2 }}>{editNotification.message}</Alert>}
                    <Box sx={{ p: 1.5, bgcolor: '#f9fafb', borderRadius: 2, mb: 2 }}>
                        <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#111827', mb: 0.5 }}>
                            {editFormData.namaPersonil || '-'} | {editFormData.role || '-'}
                        </Typography>
                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>
                            {editFormData.area || '-'} | {editFormData.region || '-'} | Tanggal: {formatDate(editFormData.tanggal)}
                        </Typography>
                    </Box>
                    <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#10b981', mb: 1.5, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <UserCheck size={16} /> Absen Masuk
                    </Typography>
                    <Grid container spacing={2} sx={{ mb: 2 }}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <FormControl fullWidth size="small">
                                <TextField select label="Status Masuk" value={editFormData.statusAbsenMasuk} onChange={(e) => handleEditFormChange('statusAbsenMasuk', e.target.value)}
                                    sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }}
                                    slotProps={{ select: { native: true } }}>
                                    <option value="">-- Pilih Status --</option>
                                    <option value="Hadir">Hadir</option>
                                    <option value="Terlambat">Terlambat</option>
                                    <option value="Tidak Hadir">Tidak Hadir</option>
                                    <option value="Izin">Izin</option>
                                    <option value="Sakit">Sakit</option>
                                </TextField>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <TextField fullWidth size="small" label="Jam Masuk" value={editFormData.jamAbsenMasuk} onChange={(e) => handleEditFormChange('jamAbsenMasuk', e.target.value)}
                                placeholder="HH:MM:SS" sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                        </Grid>
                        <Grid size={12}>
                            <TextField fullWidth size="small" label="Lokasi Masuk (Lat, Lng)" value={editFormData.tagLokasiMasuk} onChange={(e) => handleEditFormChange('tagLokasiMasuk', e.target.value)}
                                placeholder="-6.9175, 107.648799" sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                        </Grid>
                        <Grid size={12}>
                            <TextField fullWidth size="small" label="Link Foto Masuk (URL)" value={editFormData.fotoAbsenMasuk} onChange={(e) => handleEditFormChange('fotoAbsenMasuk', e.target.value)}
                                placeholder="https://..." sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                            {editFormData.fotoAbsenMasuk && editFormData.fotoAbsenMasuk.startsWith('http') && (
                                <Box component="img" src={editFormData.fotoAbsenMasuk} alt="Preview"
                                    sx={{ mt: 1, width: 150, height: 150, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb' }}
                                    onError={(e) => { e.target.style.display = 'none'; }} />
                            )}
                        </Grid>
                    </Grid>
                    <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#8b5cf6', mb: 1.5, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <UserCheck size={16} /> Absen Pulang
                    </Typography>
                    <Grid container spacing={2} sx={{ mb: 2 }}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <FormControl fullWidth size="small">
                                <TextField select label="Status Pulang" value={editFormData.statusAbsenPulang} onChange={(e) => handleEditFormChange('statusAbsenPulang', e.target.value)}
                                    sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }}
                                    slotProps={{ select: { native: true } }}>
                                    <option value="">-- Pilih Status --</option>
                                    <option value="Hadir">Hadir</option>
                                    <option value="Terlambat">Terlambat</option>
                                    <option value="Tidak Hadir">Tidak Hadir</option>
                                    <option value="Izin">Izin</option>
                                    <option value="Sakit">Sakit</option>
                                </TextField>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <TextField fullWidth size="small" label="Jam Pulang" value={editFormData.jamAbsenPulang} onChange={(e) => handleEditFormChange('jamAbsenPulang', e.target.value)}
                                placeholder="HH:MM:SS" sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                        </Grid>
                        <Grid size={12}>
                            <TextField fullWidth size="small" label="Lokasi Pulang (Lat, Lng)" value={editFormData.tagLokasiPulang} onChange={(e) => handleEditFormChange('tagLokasiPulang', e.target.value)}
                                placeholder="-6.9175, 107.648799" sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                        </Grid>
                        <Grid size={12}>
                            <TextField fullWidth size="small" label="Link Foto Pulang (URL)" value={editFormData.fotoAbsenPulang} onChange={(e) => handleEditFormChange('fotoAbsenPulang', e.target.value)}
                                placeholder="https://..." sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                            {editFormData.fotoAbsenPulang && editFormData.fotoAbsenPulang.startsWith('http') && (
                                <Box component="img" src={editFormData.fotoAbsenPulang} alt="Preview"
                                    sx={{ mt: 1, width: 150, height: 150, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb' }}
                                    onError={(e) => { e.target.style.display = 'none'; }} />
                            )}
                        </Grid>
                    </Grid>
                    <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#f59e0b', mb: 1.5 }}>Remarks</Typography>
                    <TextField fullWidth size="small" label="Catatan" value={editFormData.remarks} onChange={(e) => handleEditFormChange('remarks', e.target.value)}
                        multiline rows={3} sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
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
            {/* DETAIL DIALOG */}
            <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Calendar size={20} /> Detail Absensi</Box>
                    <IconButton size="small" onClick={() => setDetailOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers sx={{ p: 0, maxHeight: 600, overflow: 'auto' }}>
                    {selectedRow && (
                        <Box sx={{ p: 2 }}>
                            <Typography sx={{ fontWeight: 700, fontSize: '1rem', color: '#111827', mb: 0.5 }}>{selectedRow.namaPersonil || '-'}</Typography>
                            <Typography sx={{ fontSize: '0.82rem', color: '#6b7280', mb: 2 }}>
                                {selectedRow.role || '-'} | {selectedRow.area || '-'} | {selectedRow.region || '-'} | User ID: {selectedRow.userid || '-'}
                            </Typography>
                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#3b82f6', mb: 1, mt: 2 }}>Informasi Waktu</Typography>
                            <Grid container spacing={1.5}>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Timestamp</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{formatTstamp(selectedRow.timestamp)}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Tanggal</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{formatDate(selectedRow.tanggal)}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Bulan / Tahun</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedRow.bulan || '-'} / {selectedRow.tahun || '-'}</Typography></Grid>
                            </Grid>
                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#10b981', mb: 1, mt: 3, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <UserCheck size={16} /> Absen Masuk
                            </Typography>
                            <Paper sx={{ p: 2, bgcolor: getStatusColor(selectedRow.statusAbsenMasuk) === 'success' ? '#f0fdf4' : getStatusColor(selectedRow.statusAbsenMasuk) === 'warning' ? '#fef3c7' : '#fef2f2', border: `1px solid ${getStatusColor(selectedRow.statusAbsenMasuk) === 'success' ? '#bbf7d0' : getStatusColor(selectedRow.statusAbsenMasuk) === 'warning' ? '#fde68a' : '#fecaca'}`, borderRadius: 2 }}>
                                <Grid container spacing={1.5}>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Status</Typography><Chip label={getStatusLabel(selectedRow.statusAbsenMasuk)} size="small" color={getStatusColor(selectedRow.statusAbsenMasuk)} sx={{ mt: 0.5, height: 24, fontWeight: 600, borderRadius: 999 }} /></Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Jam</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedRow.jamAbsenMasuk || '-'}</Typography></Grid>
                                    <Grid size={12}>
                                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Lokasi</Typography>
                                        <Typography sx={{ fontSize: '0.85rem', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 0.5 }}><MapPin size={14} /> {selectedRow.tagLokasiMasuk || '-'}</Typography>
                                        {renderMapSection(selectedRow.tagLokasiMasuk, 'Masuk', 'masuk')}
                                    </Grid>
                                    {selectedRow.fotoAbsenMasuk && selectedRow.fotoAbsenMasuk.startsWith('http') && (
                                        <Grid size={12}>
                                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Foto</Typography>
                                            <Box component="img" src={selectedRow.fotoAbsenMasuk} alt="Foto Masuk" onClick={() => setImagePreview(selectedRow.fotoAbsenMasuk)} sx={{ width: 150, height: 150, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.85, transform: 'scale(1.05)' }, transition: 'all 0.2s' }} onError={(e) => { e.target.style.display = 'none'; }} />
                                        </Grid>
                                    )}
                                </Grid>
                            </Paper>
                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#8b5cf6', mb: 1, mt: 3, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <UserCheck size={16} /> Absen Pulang
                            </Typography>
                            <Paper sx={{ p: 2, bgcolor: getStatusColor(selectedRow.statusAbsenPulang) === 'success' ? '#f0fdf4' : getStatusColor(selectedRow.statusAbsenPulang) === 'warning' ? '#fef3c7' : '#fef2f2', border: `1px solid ${getStatusColor(selectedRow.statusAbsenPulang) === 'success' ? '#bbf7d0' : getStatusColor(selectedRow.statusAbsenPulang) === 'warning' ? '#fde68a' : '#fecaca'}`, borderRadius: 2 }}>
                                <Grid container spacing={1.5}>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Status</Typography><Chip label={getStatusLabel(selectedRow.statusAbsenPulang)} size="small" color={getStatusColor(selectedRow.statusAbsenPulang)} sx={{ mt: 0.5, height: 24, fontWeight: 600, borderRadius: 999 }} /></Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Jam</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedRow.jamAbsenPulang || '-'}</Typography></Grid>
                                    <Grid size={12}>
                                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Lokasi</Typography>
                                        <Typography sx={{ fontSize: '0.85rem', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 0.5 }}><MapPin size={14} /> {selectedRow.tagLokasiPulang || '-'}</Typography>
                                        {renderMapSection(selectedRow.tagLokasiPulang, 'Pulang', 'pulang')}
                                    </Grid>
                                    {selectedRow.fotoAbsenPulang && selectedRow.fotoAbsenPulang.startsWith('http') && (
                                        <Grid size={12}>
                                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Foto</Typography>
                                            <Box component="img" src={selectedRow.fotoAbsenPulang} alt="Foto Pulang" onClick={() => setImagePreview(selectedRow.fotoAbsenPulang)} sx={{ width: 150, height: 150, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.85, transform: 'scale(1.05)' }, transition: 'all 0.2s' }} onError={(e) => { e.target.style.display = 'none'; }} />
                                        </Grid>
                                    )}
                                </Grid>
                            </Paper>
                            {selectedRow.remarks && (
                                <>
                                    <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#f59e0b', mb: 1, mt: 3 }}>Remarks</Typography>
                                    <Paper sx={{ p: 2, bgcolor: '#fffbeb', border: '1px solid #fde68a', borderRadius: 2 }}>
                                        <Typography sx={{ fontSize: '0.85rem', color: '#92400e' }}>{selectedRow.remarks}</Typography>
                                    </Paper>
                                </>
                            )}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    <Button onClick={() => openEditDialog(selectedRow)} sx={{ borderRadius: 999, color: '#f59e0b' }}>Edit</Button>
                    <Button variant="contained" onClick={() => setDetailOpen(false)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999 }}>Tutup</Button>
                </DialogActions>
            </Dialog>
            {/* COLUMN TOGGLE POPOVER */}
            <Popover open={columnOpen} anchorEl={columnAnchor} onClose={closeColumnPopover} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { width: 340, maxHeight: 560, display: 'flex', flexDirection: 'column', borderRadius: 2, boxShadow: '0 12px 40px rgba(15,23,42,0.12)', border: '1px solid #e5e7eb' } } }}>
                <Box sx={{ p: 1.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: '#3b82f6', color: 'white' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontWeight: 600, fontSize: '0.85rem' }}>Tampilkan Kolom</Typography><IconButton size="small" onClick={closeColumnPopover} sx={{ color: 'white', width: 24, height: 24 }}><X size={16} /></IconButton></Box>
                    <Typography sx={{ fontSize: '0.68rem', opacity: 0.9, mt: 0.25 }}>{visibleKeys.length} dari {ABSENSI_COLUMNS.length} kolom aktif</Typography>
                </Box>
                <Box sx={{ p: 1, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', gap: 0.5 }}><Button size="small" variant="text" onClick={selectAllColumns} sx={{ fontSize: '0.7rem', color: '#3b82f6', minWidth: 0, px: 1 }}>Tampilkan Semua</Button><Button size="small" variant="text" onClick={clearAllColumns} sx={{ fontSize: '0.7rem', color: '#ef4444', minWidth: 0, px: 1 }}>Sembunyikan Semua</Button></Box>
                <Box sx={{ p: 1, borderBottom: '1px solid', borderColor: 'divider' }}><TextField fullWidth size="small" placeholder="Cari kolom..." value={columnSearch} onChange={(e) => setColumnSearch(e.target.value)} slotProps={{ input: { startAdornment: (<InputAdornment position="start"><SearchIcon size={14} color="#9ca3af" /></InputAdornment>) } }} sx={{ '& .MuiInputBase-root': { fontSize: '0.78rem', borderRadius: 999 } }} /></Box>
                <Box sx={{ flex: 1, overflowY: 'auto' }}>
                    {filteredColumnList.length === 0 ? (<Box sx={{ p: 3, textAlign: 'center' }}><Typography sx={{ fontSize: '0.78rem', color: '#9ca3af' }}>Tidak ada kolom ditemukan</Typography></Box>) : (
                        filteredColumnList.map((col) => {
                            const isChecked = visibleKeys.includes(col.key);
                            return (
                                <Box key={col.key} onClick={() => toggleColumn(col.key)} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.25, py: 0.75, cursor: 'pointer', borderBottom: '1px solid', borderColor: 'rgba(229,231,235,0.6)', bgcolor: isChecked ? 'rgba(59,130,246,0.04)' : 'transparent', '&:hover': { bgcolor: 'rgba(59,130,246,0.08)' } }}>
                                    <input type="checkbox" checked={isChecked} onChange={() => toggleColumn(col.key)} style={{ accentColor: '#3b82f6' }} />
                                    <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontSize: '0.75rem', fontWeight: isChecked ? 600 : 400, color: isChecked ? '#111827' : '#6b7280', lineHeight: 1.3 }} noWrap>{col.label}</Typography><Typography sx={{ fontSize: '0.62rem', color: '#9ca3af' }} noWrap>{col.type}</Typography></Box>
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
