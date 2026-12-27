import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    Box, Typography, Button, TextField, Paper, IconButton, Checkbox,
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
    Chip, CircularProgress, Alert, Grid, InputAdornment, Dialog,
    DialogTitle, DialogContent, DialogActions,
    LinearProgress, Tooltip, Pagination, Collapse, Select, MenuItem,
    FormControl, InputLabel, Popover, Autocomplete
} from '@mui/material';
import {
    Upload, Download, Trash2, Eye, Edit, Save, Plus,
    CloudUpload, X, Check, Info, ChevronLeft, ChevronRight,
    Filter, RotateCcw, ChevronDown, ChevronUp,
    Columns3, Search as SearchIcon, Truck, TrendingUp,
    CheckCircle, AlertTriangle, XCircle, DollarSign, Gift, Lock, FileDown,
    Store, Users, CalendarDays, Clock, MapPin, Building2, User, BadgeCheck,
    FileText, Calendar, AlertCircle, Package, Droplet, ArrowDownUp, School
} from 'lucide-react';
import { ref, onValue, push, set, remove, update } from 'firebase/database';
import { db } from '../firebase';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';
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
    namaPersonil: '', userid: '', role: '',
    statusTerkirim: '', statusKompensasi: '',
    bulan: '', tahun: '', tanggalDari: '', tanggalSampai: ''
};
const FILTER_CATEGORIES = [
    { key: 'outlet', label: 'Outlet', icon: Store, fields: ['namaKantin', 'namaSekolah', 'area'] },
    { key: 'employee', label: 'Employee', icon: Users, fields: ['namaPersonil', 'userid', 'role'] },
    { key: 'po', label: 'PO', icon: FileText, fields: ['nomorPO', 'statusTerkirim', 'statusKompensasi'] },
    { key: 'time', label: 'Time', icon: CalendarDays, fields: ['tahun', 'bulan', 'tanggalDari', 'tanggalSampai'] },
];
const EMPTY_FORM = {
    nomorPO: '', tanggalPODatang: '', tglFakturTerbit: '', namaSekolah: '', namaKantin: '',
    area: '', userid: '', namaPersonil: '', role: '', region: '',
    uhtCokelat: 0, uhtCokelatLess: 0, uhtStroberi: 0, uhtVanila: 0, uhtFullCream: 0,
    botolStroberi: 0, botolCokelat: 0, botolMelon: 0,
    yogurtOriginal: 0, yogurtBlueberry: 0, yogurtStrawberry: 0,
    nominalInvoice: 0,
    fotoSuratJalan: '', fotoInvoice: '', fotoBuktiPembayaran: '', fotoBarangPODiantar: '',
    kompensasiDiberikan: false, jenisKompensasi: '', jumlahKompensasi: 0,
    fotoKompensasi: '', catatanKompensasi: '',
};

// ===== BARU: Field Identitas Sekolah untuk Edit =====
const EDIT_IDENTITAS_FIELDS = [
    { key: 'namaSekolah', label: 'Nama Sekolah', type: 'text' },
    { key: 'namaKantin', label: 'Nama Kantin', type: 'text' },
    { key: 'area', label: 'Area', type: 'text' },
    { key: 'namaPersonil', label: 'Nama Personil', type: 'text' },
];

const JENIS_KOMPENSASI = ['Stiker Chiller', 'Banner Kantin', 'Taplak Meja', 'Floor Mat', 'Rak Display', 'Uang Tunai', 'Produk Gratis', 'Lainnya'];
const ROLE_OPTIONS = ['SPG', 'TEAMLEADER', 'MD', 'SUPERVISOR'];
const BULAN_OPTIONS = ['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'];
const TAHUN_OPTIONS = [2024, 2025, 2026, 2027];
const STATUS_SL_OPTIONS = [
    { value: 'Excellent', label: 'Excellent (≥95%)' },
    { value: 'Good', label: 'Good (80-94%)' },
    { value: 'Warning', label: 'Warning (60-79%)' },
    { value: 'Critical', label: 'Critical (<60%)' },
];
const STATUS_KOMPENSASI_OPTIONS = [
    { value: 'sudah', label: 'Sudah Diberikan' },
    { value: 'belum', label: 'Belum Diberikan' },
];
const getCurrentUser = () => {
    try {
        const saved = localStorage.getItem('indomilk_current_user');
        return saved ? JSON.parse(saved) : null;
    } catch { return null; }
};

/* =====================================================================
KONVERSI TANGGAL AMAN (Fix error 46321)
===================================================================== */
const pad2 = (n) => String(n).padStart(2, '0');
const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);
const isValidYMD = (year, month, day) => {
    if (!year || month < 1 || month > 12 || day < 1 || day > 31) return false;
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const excelSerialToDate = (value) => {
    const serial = typeof value === 'number'
        ? value
        : (typeof value === 'string' && /^\d{5}(?:\.\d+)?$/.test(value.trim()) ? Number(value.trim()) : NaN);
    if (!Number.isFinite(serial) || serial < 25569 || serial >= 60000) return null;
    const date = new Date(EXCEL_EPOCH_UTC + Math.floor(serial) * 86400000);
    return Number.isNaN(date.getTime()) ? null : date;
};
const toISOInput = (value) => {
    if (value === null || value === undefined || value === '') return '';
    const serialDate = excelSerialToDate(value);
    if (serialDate) {
        return `${serialDate.getUTCFullYear()}-${pad2(serialDate.getUTCMonth() + 1)}-${pad2(serialDate.getUTCDate())}`;
    }
    const text = String(value).trim();
    let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/);
    if (match) {
        const [, y, m, d] = match.map(Number);
        return isValidYMD(y, m, d) ? `${y}-${pad2(m)}-${pad2(d)}` : '';
    }
    match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (match) {
        const [, d, m, y] = match.map(Number);
        return isValidYMD(y, m, d) ? `${y}-${pad2(m)}-${pad2(d)}` : '';
    }
    const parsed = parseTanggal(value);
    if (parsed instanceof Date && !Number.isNaN(parsed.getTime())) {
        return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
    }
    return '';
};
const toDMY = (value) => {
    if (value === null || value === undefined || value === '') return '';
    const iso = toISOInput(value);
    if (!iso) return '';
    const [year, month, day] = iso.split('-');
    return `${day}/${month}/${year}`;
};
const parseTanggalSafe = (value) => {
    const iso = toISOInput(value);
    if (!iso) return null;
    const [year, month, day] = iso.split('-').map(Number);
    const parsed = new Date(year, month - 1, day);
    return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day
        ? parsed
        : null;
};

/* =====================================================================
MUI STYLES - Modern & Professional
===================================================================== */
const filterFieldSx = {
    '& .MuiOutlinedInput-root': {
        fontSize: '0.82rem',
        borderRadius: 2,
        bgcolor: 'background.paper',
        '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#3b82f6' },
        '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: '#3b82f6', borderWidth: 2 },
    },
    '& .MuiInputLabel-root': {
        fontSize: '0.75rem',
        color: '#6b7280',
        '&.Mui-focused': { color: '#3b82f6' },
    },
};
const selectFieldSx = {
    '& .MuiOutlinedInput-root': {
        fontSize: '0.82rem',
        borderRadius: 2,
        bgcolor: 'background.paper',
        '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#3b82f6' },
        '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: '#3b82f6', borderWidth: 2 },
    },
};
const iconAdornmentSx = { color: '#9ca3af', mr: 0.5 };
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
    <ArrowDownUp size={11} color="#9ca3af" style={{ marginLeft: 4, display: 'inline-block', verticalAlign: 'middle' }} />
);

export default function POKirim() {
    const currentUser = useMemo(() => getCurrentUser(), []);
    const normalizedRole = String(currentUser?.role || '').trim().toLowerCase();
    const isViewer = normalizedRole === 'viewer';
    const canAddPO = ['admin', 'editor', 'edittor'].includes(normalizedRole);
    const [poOrderData, setPoOrderData] = useState([]);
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
    const [selectedRow, setSelectedRow] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [page, setPage] = useState(1);
    const [filterOpen, setFilterOpen] = useState(false);
    const [filterCategory, setFilterCategory] = useState('outlet');
    const [filterDraft, setFilterDraft] = useState({ ...EMPTY_FILTER });
    const [activeFilter, setActiveFilter] = useState({ ...EMPTY_FILTER });
    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [editLoading, setEditLoading] = useState(false);
    const [editForm, setEditForm] = useState(EMPTY_FORM);
    const [editId, setEditId] = useState('');
    const [editError, setEditError] = useState('');
    const [editTotals, setEditTotals] = useState({ totalUHT: 0, totalBotolCair: 0, totalYogurt: 0, totalQty: 0 });
    const [editSelectedFields, setEditSelectedFields] = useState({});
    const [editTab, setEditTab] = useState('pengiriman');
    const [addDialogOpen, setAddDialogOpen] = useState(false);
    const [addLoading, setAddLoading] = useState(false);
    const [addForm, setAddForm] = useState(EMPTY_FORM);
    const [addError, setAddError] = useState('');
    const [addTotals, setAddTotals] = useState({ totalUHT: 0, totalBotolCair: 0, totalYogurt: 0, totalQty: 0 });
    const [scoreDialogOpen, setScoreDialogOpen] = useState(false);
    const [scoreData, setScoreData] = useState([]);
    const [scoreTitle, setScoreTitle] = useState('');
    const [confirmExportOpen, setConfirmExportOpen] = useState(false);
    const [confirmExportInfo, setConfirmExportInfo] = useState({ count: 0, isFiltered: false });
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
    // ===== STATE SORTING =====
const [sortConfig, setSortConfig] = useState({ key: 'tanggalPODatang', direction: 'desc' });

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
        }, (err) => { console.error(err); setError('Gagal memuat PO Kirim.'); });
        const unsub3 = onValue(ref(db, 'data_personil'), (snap) => {
            const d = snap.val();
            if (d) {
                const list = Object.keys(d).map(key => ({ id: key, ...d[key] }));
                list.sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));
                setDaftarPersonil(list);
            }
            setLoading(false);
        }, (err) => { console.error(err); setLoading(false); });
        return () => { unsub1(); unsub2(); unsub3(); };
    }, []);

    const poOrderMap = useMemo(() => {
        const map = {};
        poOrderData.forEach(po => {
            const key = (po.nomorPO || '').toUpperCase().trim();
            if (key) map[key] = po;
        });
        return map;
    }, [poOrderData]);

    // ===== MERGED DATA =====
    const mergedData = useMemo(() => {
        const today = new Date(); today.setHours(0, 0, 0, 0);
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
            const tglDatang = parseTanggalSafe(k.tanggalPODatang);
            const sisaHari = tglDatang ? Math.ceil((tglDatang - today) / (1000 * 60 * 60 * 24)) : null;
            return {
                ...k,
                qtyOrderUHT, qtyOrderBotol, qtyOrderYogurt, qtyOrderTotal,
                qtyTerkirimUHT, qtyTerkirimBotol, qtyTerkirimYogurt, qtyTerkirimTotal,
                serviceLevelUHT: slUHT, serviceLevelBotol: slBotol, serviceLevelYogurt: slYogurt,
                serviceLevelTotal: slTotal,
                statusLabel: status.label, statusColor: status.color, statusBg: status.bg,
                sisaHari,
                // ===== BARU: Total Kirim + Kompensasi =====
                totalQtyKirimKompensasi: qtyTerkirimTotal + (Number(k.jumlahKompensasi) || 0),
            };
        }).sort((a, b) => (parseTanggalSafe(b.tanggalPODatang)?.getTime() || 0) - (parseTanggalSafe(a.tanggalPODatang)?.getTime() || 0));
    }, [poKirimData, poOrderMap]);

    // ===== FILTER HANDLERS =====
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
    const categoryFilterCount = useMemo(() => {
        const counts = {};
        FILTER_CATEGORIES.forEach(cat => {
            counts[cat.key] = cat.fields.filter(f => activeFilter[f] !== '' && activeFilter[f] !== null && activeFilter[f] !== undefined).length;
        });
        return counts;
    }, [activeFilter]);
    const filteredData = useMemo(() => {
        return mergedData.filter(d => {
            const f = activeFilter;
            if (f.nomorPO && !(d.nomorPO || '').toLowerCase().includes(f.nomorPO.toLowerCase())) return false;
            if (f.namaSekolah && !(d.namaSekolah || '').toLowerCase().includes(f.namaSekolah.toLowerCase())) return false;
            if (f.namaKantin && !(d.namaKantin || '').toLowerCase().includes(f.namaKantin.toLowerCase())) return false;
            if (f.area && !(d.area || '').toLowerCase().includes(f.area.toLowerCase())) return false;
            if (f.namaPersonil && !(d.namaPersonil || '').toLowerCase().includes(f.namaPersonil.toLowerCase())) return false;
            if (f.userid && !(d.userid || '').toLowerCase().includes(f.userid.toLowerCase())) return false;
            if (f.role && d.role !== f.role) return false;
            if (f.statusTerkirim && d.statusLabel !== f.statusTerkirim) return false;
            if (f.statusKompensasi === 'sudah' && !d.kompensasiDiberikan) return false;
            if (f.statusKompensasi === 'belum' && d.kompensasiDiberikan) return false;
            if (f.bulan && d.bulan !== f.bulan) return false;
            if (f.tahun && String(d.tahun) !== String(f.tahun)) return false;
            if (f.tanggalDari) {
                const dari = parseTanggalSafe(f.tanggalDari);
                const tgl = parseTanggalSafe(d.tanggalPODatang);
                if (dari && tgl) {
                    const dariStart = new Date(dari.getFullYear(), dari.getMonth(), dari.getDate());
                    const tglStart = new Date(tgl.getFullYear(), tgl.getMonth(), tgl.getDate());
                    if (tglStart < dariStart) return false;
                } else if (!tgl) {
                    return false;
                }
            }
            if (f.tanggalSampai) {
                const sampai = parseTanggalSafe(f.tanggalSampai);
                const tgl = parseTanggalSafe(d.tanggalPODatang);
                if (sampai && tgl) {
                    const sampaiEnd = new Date(sampai.getFullYear(), sampai.getMonth(), sampai.getDate(), 23, 59, 59);
                    const tglStart = new Date(tgl.getFullYear(), tgl.getMonth(), tgl.getDate());
                    if (tglStart > sampaiEnd) return false;
                } else if (!tgl) {
                    return false;
                }
            }
            return true;
        });
    }, [mergedData, activeFilter]);
    const totalPages = Math.ceil(filteredData.length / ROWS_PER_PAGE) || 1;
    // ===== SORT DATA SEBELUM PAGINATION =====
const sortedData = useMemo(() => {
    const sorted = [...filteredData];
    const { key, direction } = sortConfig;
    sorted.sort((a, b) => {
        const dateA = parseTanggalSafe(a[key]);
        const dateB = parseTanggalSafe(b[key]);
        const valA = dateA ? dateA.getTime() : 0;
        const valB = dateB ? dateB.getTime() : 0;
        return direction === 'asc' ? valA - valB : valB - valA;
    });
    return sorted;
}, [filteredData, sortConfig]);

const paginatedData = sortedData.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);
    const stats = useMemo(() => {
        const total = filteredData.length;
        const sudahKompensasi = filteredData.filter(d => d.kompensasiDiberikan).length;
        const belumKompensasi = total - sudahKompensasi;
        const sisa1630 = filteredData.filter(d => d.sisaHari !== null && d.sisaHari >= 16 && d.sisaHari <= 30).length;
        const sisa815 = filteredData.filter(d => d.sisaHari !== null && d.sisaHari >= 8 && d.sisaHari <= 15).length;
        const sisa7 = filteredData.filter(d => d.sisaHari !== null && d.sisaHari <= 7).length;
        const avgSL = total > 0 ? Math.round(filteredData.reduce((s, d) => s + d.serviceLevelTotal, 0) / total) : 0;
        const totalNominal = filteredData.reduce((s, d) => s + (Number(d.nominalInvoice) || 0), 0);
        return { total, sudahKompensasi, belumKompensasi, sisa1630, sisa815, sisa7, avgSL, totalNominal };
    }, [filteredData]);

    // ===== SCORECARD CLICK =====
    const openScoreDetail = (type) => {
        let data = []; let title = '';
        if (type === 'total') { data = filteredData; title = 'Detail Semua PO Terkirim'; }
        else if (type === 'kompSudah') { data = filteredData.filter(d => d.kompensasiDiberikan); title = 'Detail Sudah Kompensasi'; }
        else if (type === 'kompBelum') { data = filteredData.filter(d => !d.kompensasiDiberikan); title = 'Detail Belum Kompensasi'; }
        else if (type === 'sisa1630') { data = filteredData.filter(d => d.sisaHari !== null && d.sisaHari >= 16 && d.sisaHari <= 30); title = 'Detail Sisa 16-30 Hari (Aman)'; }
        else if (type === 'sisa815') { data = filteredData.filter(d => d.sisaHari !== null && d.sisaHari >= 8 && d.sisaHari <= 15); title = 'Detail Sisa 8-15 Hari (Perhatian)'; }
        else if (type === 'sisa7') { data = filteredData.filter(d => d.sisaHari !== null && d.sisaHari <= 7); title = 'Detail Sisa ≤7 Hari (Urgent)'; }
        else if (type === 'avgSL') { data = filteredData.filter(d => d.serviceLevelTotal < 95); title = 'Detail SL < 95% (Perlu Perbaikan)'; }
        else if (type === 'nominal') { data = filteredData.filter(d => Number(d.nominalInvoice) > 0); title = 'Detail Nominal Invoice'; }
        setScoreData(data); setScoreTitle(title); setScoreDialogOpen(true);
    };

    // ===== AUTO-FILL USER ID =====
    const applyPersonil = (userId, setFormFn) => {
        const p = daftarPersonil.find(x => x.userid === userId || x.uid === userId || x.id === userId);
        setFormFn(prev => ({
            ...prev,
            userid: p?.userid || userId,
            namaPersonil: p?.nama || '',
            role: p?.role || '',
            area: p?.area || prev.area,
            region: p?.region || prev.region,
        }));
    };
    const recalc = (updated, setTotals) => {
        const totals = calculateAllTotalsKirim(updated);
        setTotals(totals);
        updated.totalUHT = totals.totalUHT;
        updated.totalBotolCair = totals.totalBotolCair;
        updated.totalYogurt = totals.totalYogurt;
        updated.totalQty = totals.totalQty;
    };
    const makeFormChangeHandler = (setForm, setTotals) => (field, value) => {
        setForm(prev => {
            const updated = { ...prev, [field]: value };
            if (field.startsWith('uht') || field.startsWith('botol') || field.startsWith('yogurt')) recalc(updated, setTotals);
            return updated;
        });
    };
    const handleAddFormChange = useCallback(makeFormChangeHandler(setAddForm, setAddTotals), []);
    const handleEditFormChange = useCallback(makeFormChangeHandler(setEditForm, setEditTotals), []);
    const handleFotoUpload = (e, field, setForm) => {
        const file = e.target.files[0]; if (!file) return;
        if (!file.type.startsWith('image/')) { toast.error('File harus gambar.'); return; }
        if (file.size > 5 * 1024 * 1024) { toast.error('Maksimal 5MB.'); return; }
        const reader = new FileReader();
        reader.onload = (ev) => setForm(prev => ({ ...prev, [field]: ev.target.result }));
        reader.readAsDataURL(file);
    };

    // ===== ADD PO KIRIM =====
    const openAddDialog = () => {
        if (!canAddPO) { toast.error('Menu Tambah PO hanya tersedia untuk role Admin atau Editor.'); return; }
        setAddForm({ ...EMPTY_FORM, userid: currentUser?.userid || '', namaPersonil: currentUser?.nama || '', role: currentUser?.role || '', area: currentUser?.area || '', region: currentUser?.region || '' });
        setAddTotals({ totalUHT: 0, totalBotolCair: 0, totalYogurt: 0, totalQty: 0 });
        setAddError(''); setAddDialogOpen(true);
    };
    const handleSaveAdd = async () => {
        setAddError('');
        if (!addForm.nomorPO || !addForm.namaSekolah || !addForm.namaKantin || !addForm.tanggalPODatang) {
            setAddError('Nomor PO, Sekolah, Kantin, dan Tgl PO Datang wajib diisi!'); return;
        }
        setAddLoading(true);
        try {
            const totals = calculateAllTotalsKirim(addForm);
            const now = new Date();
            await set(push(ref(db, 'po_kirim_data')), {
                ...addForm, ...totals,
                timestamp: now.toISOString(),
                tanggal: formatTanggal(now), bulan: getNamaBulan(now), tahun: String(now.getFullYear()),
                namaCreatorKirim: currentUser?.nama || '', useridCreatorKirim: currentUser?.userid || '',
                namaKompensator: addForm.kompensasiDiberikan ? (currentUser?.nama || '') : '',
                useridKompensator: addForm.kompensasiDiberikan ? (currentUser?.userid || '') : '',
                createdAt: now.toISOString(),
            });
            toast.success(`✅ PO Kirim ${addForm.nomorPO} berhasil ditambahkan!`);
            setAddDialogOpen(false); setAddForm(EMPTY_FORM);
        } catch (err) { setAddError('Gagal menyimpan: ' + err.message); }
        finally { setAddLoading(false); }
    };

    // ===== EDIT PO KIRIM =====
    const openEditDialog = (row) => {
        if (isViewer) { toast.error('Viewer tidak memiliki akses mengedit data.'); return; }
        setEditId(row.id); setEditForm({ ...EMPTY_FORM, ...row });
        setEditTotals(calculateAllTotalsKirim(row));
        // ===== FIX: Include field identitas di selected fields =====
        const allFields = {};
        [...EDIT_KIRIM_FIELDS, ...EDIT_KOMPENSASI_FIELDS, ...EDIT_IDENTITAS_FIELDS].forEach(f => { allFields[f.key] = false; });
        allFields.kompensasiDiberikan = true;
        setEditSelectedFields(allFields);
        setEditTab('pengiriman');
        setEditError(''); setEditDialogOpen(true);
    };
    const toggleEditField = (fieldKey) => {
        setEditSelectedFields(prev => ({ ...prev, [fieldKey]: !prev[fieldKey] }));
    };
    const selectAllFieldsInTab = (tabKey) => {
        const fields = tabKey === 'pengiriman' ? EDIT_KIRIM_FIELDS :
            tabKey === 'kompensasi' ? EDIT_KOMPENSASI_FIELDS : EDIT_IDENTITAS_FIELDS;
        const newSelected = { ...editSelectedFields };
        fields.forEach(f => { newSelected[f.key] = true; });
        if (tabKey === 'kompensasi') newSelected.kompensasiDiberikan = true;
        setEditSelectedFields(newSelected);
    };
    const clearAllFieldsInTab = (tabKey) => {
        const fields = tabKey === 'pengiriman' ? EDIT_KIRIM_FIELDS :
            tabKey === 'kompensasi' ? EDIT_KOMPENSASI_FIELDS : EDIT_IDENTITAS_FIELDS;
        const newSelected = { ...editSelectedFields };
        fields.forEach(f => { newSelected[f.key] = false; });
        setEditSelectedFields(newSelected);
    };
    const handleSaveEdit = async () => {
        const selectedCount = Object.values(editSelectedFields).filter(Boolean).length;
        if (selectedCount === 0) {
            setEditError('Pilih minimal 1 kolom untuk diupdate!');
            return;
        }
        const user = getCurrentUser();
        setEditLoading(true);
        try {
            const kirimKeys = EDIT_KIRIM_FIELDS.map(f => f.key);
            const kompensasiKeys = EDIT_KOMPENSASI_FIELDS.map(f => f.key);
            const identitasKeys = EDIT_IDENTITAS_FIELDS.map(f => f.key);
            const payload = {};
            Object.keys(editSelectedFields).forEach(key => {
                if (!editSelectedFields[key]) return;
                const val = editForm[key];
                if (kirimKeys.includes(key)) {
                    payload[key] = (key === 'nominalInvoice' || key.startsWith('total') || key.startsWith('uht') || key.startsWith('botol') || key.startsWith('yogurt') || key === 'jumlahKompensasi') ? Number(val) || 0 : val;
                } else if (kompensasiKeys.includes(key)) {
                    payload[key] = key === 'jumlahKompensasi' ? Number(val) || 0 : val;
                } else if (identitasKeys.includes(key)) {
                    // ===== FIX: Simpan field identitas =====
                    payload[key] = val;
                } else if (key === 'kompensasiDiberikan') {
                    payload.kompensasiDiberikan = !!val;
                }
            });
            const qtyKeys = EDIT_KIRIM_FIELDS.filter(f => f.group === 'qty').map(f => f.key);
            if (qtyKeys.some(k => editSelectedFields[k])) {
                const merged = { ...editForm, ...payload };
                const totals = calculateAllTotalsKirim(merged);
                Object.assign(payload, totals);
            }
            if (payload.kompensasiDiberikan !== undefined || kompensasiKeys.some(k => editSelectedFields[k])) {
                payload.namaKompensator = user?.nama || '';
                payload.useridKompensator = user?.userid || '';
            }
            payload.updatedAt = new Date().toISOString();
            await update(ref(db, `po_kirim_data/${editId}`), payload);
            toast.success(`✅ PO Kirim ${editForm.nomorPO} berhasil diupdate!`);
            setEditDialogOpen(false);
        } catch (err) { setEditError('Gagal mengupdate: ' + err.message); }
        finally { setEditLoading(false); }
    };
    const handleDelete = async (id) => {
        if (isViewer) { toast.error('Viewer tidak memiliki akses menghapus data.'); return; }
        if (window.confirm('Yakin ingin menghapus data pengiriman ini?')) {
            try { await remove(ref(db, `po_kirim_data/${id}`)); toast.success('🗑️ Data berhasil dihapus!'); } catch { toast.error('Gagal menghapus data.'); }
        }
    };

    // ===== TEMPLATE & UPLOAD =====
    const handleDownloadTemplate = () => {
        const headers = PO_KIRIM_COLUMNS.map(c => c.excel);
        const ws = XLSX.utils.aoa_to_sheet([headers]);
        ws['!cols'] = PO_KIRIM_COLUMNS.map(c => ({ wch: Math.max(15, c.excel.length + 2) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Template PO Kirim');
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), 'Template_PO_Kirim_Indomilk.xlsx');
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
                    if (mapped.tanggal) { const d = parseTanggalSafe(mapped.tanggal); if (d) { if (!mapped.bulan) mapped.bulan = getNamaBulan(d); if (!mapped.tahun) mapped.tahun = d.getFullYear(); } }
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
            const kirimRef = ref(db, 'po_kirim_data');
            for (let i = 0; i < previewData.length; i++) {
                await set(push(kirimRef), { ...previewData[i], namaCreatorKirim: currentUser?.nama || '', useridCreatorKirim: currentUser?.userid || '', createdAt: new Date().toISOString() });
                setUploadProgress(Math.round(((i + 1) / previewData.length) * 100));
            }
            toast.success(`✅ ${previewData.length} data PO Kirim berhasil disimpan!`);
            setUploadDialogOpen(false); setPreviewData([]); setPage(1);
        } catch (err) { setUploadError('Gagal menyimpan: ' + err.message); }
        finally { setUploading(false); }
    };

    // ===== EXPORT =====
    const triggerExport = () => {
        const dataToExport = filteredData;
        if (dataToExport.length === 0) { toast.error('❌ Tidak ada data untuk di-export.'); return; }
        setConfirmExportInfo({ count: dataToExport.length, isFiltered: activeFilterCount > 0 });
        setConfirmExportOpen(true);
    };
    const executeExport = async () => {
        setConfirmExportOpen(false);
        const headers = [
            ...PO_KIRIM_COLUMNS.map(c => c.excel),
            'QTY ORDER UHT', 'QTY ORDER BOTOL', 'QTY ORDER YOGURT', 'QTY ORDER TOTAL',
            'QTY TERKIRIM UHT', 'QTY TERKIRIM BOTOL', 'QTY TERKIRIM YOGURT', 'QTY TERKIRIM TOTAL',
            'SERVICE LEVEL UHT (%)', 'SERVICE LEVEL BOTOL (%)', 'SERVICE LEVEL YOGURT (%)', 'SERVICE LEVEL TOTAL (%)',
            'STATUS SERVICE LEVEL','TOTAL KIRIM + KOMPENSASI'   // ← BARU
        ];
        const rows = filteredData.map(d => {
            const row = PO_KIRIM_COLUMNS.map(col => {
                const value = d[col.key];
                const isDateColumn = col.type === 'date' || col.type === 'datetime' || /tanggal|tgl/i.test(`${col.key} ${col.excel || col.label || ''}`);
                if (isDateColumn) return value ? (toDMY(value) || '') : '';
                if (col.type === 'number') return Number(value) || 0;
                if (col.key === 'kompensasiDiberikan') return d.kompensasiDiberikan ? 'Ya' : 'Tidak';
                return value ?? '';
            });
            return [
                ...row,
                d.qtyOrderUHT, d.qtyOrderBotol, d.qtyOrderYogurt, d.qtyOrderTotal,
                d.qtyTerkirimUHT, d.qtyTerkirimBotol, d.qtyTerkirimYogurt, d.qtyTerkirimTotal,
                d.serviceLevelUHT, d.serviceLevelBotol, d.serviceLevelYogurt, d.serviceLevelTotal,
                d.statusLabel,d.totalQtyKirimKompensasi || 0   // ← BARU
            ];
        });
        const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
        ws['!cols'] = headers.map(h => ({ wch: Math.max(14, String(h).length + 2) }));
        PO_KIRIM_COLUMNS.forEach((col, c) => {
            const isDateColumn = col.type === 'date' || col.type === 'datetime' || /tanggal|tgl/i.test(`${col.key} ${col.excel || col.label || ''}`);
            if (!isDateColumn) return;
            for (let r = 1; r <= rows.length; r++) {
                const cellRef = XLSX.utils.encode_cell({ r, c });
                if (ws[cellRef]) { ws[cellRef].t = 's'; ws[cellRef].v = String(ws[cellRef].v ?? ''); delete ws[cellRef].z; }
            }
        });
        const baseLen = PO_KIRIM_COLUMNS.length;
        for (let r = 1; r <= rows.length; r++) {
            for (let c = baseLen; c < headers.length - 1; c++) {
                const cellRef = XLSX.utils.encode_cell({ r, c });
                if (ws[cellRef]) ws[cellRef].t = 'n';
            }
        }
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'PO Kirim');
        const filterSuffix = activeFilterCount > 0 ? '_Filtered' : '';
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), `PO_Kirim${filterSuffix}_${new Date().toISOString().split('T')[0]}.xlsx`);
        toast.success(`✅ Berhasil export ${filteredData.length} data PO Kirim!${activeFilterCount > 0 ? ' (sesuai filter)' : ''}`);
    };
    const formatDate = (dateStr) => { if (dateStr === null || dateStr === undefined || dateStr === '') return '-'; return toDMY(dateStr) || '-'; };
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
        if (col.type === 'datetime') return <span style={{ fontSize: '0.72rem' }}>{formatDate(value)}</span>;
        if (col.type === 'number') {
            const num = Number(value);
            return <span style={{ fontSize: '0.75rem', fontWeight: num > 0 ? 600 : 400, color: num > 0 ? '#374151' : '#9ca3af' }}>{num.toLocaleString('en-US')}</span>;
        }
        const strVal = String(value);
        if (strVal.length > 28) return <Tooltip title={strVal} arrow placement="top"><span style={{ cursor: 'help', fontSize: '0.75rem' }}>{strVal.substring(0, 28)}...</span></Tooltip>;
        // ===== BARU: Handle kolom Total Kirim+Kompensasi =====
if (col.key === 'totalQtyKirimKompensasi') {
    const num = Number(value) || 0;
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#8b5cf6' }}>
                {num.toLocaleString('en-US')}
            </Typography>
            <Chip
                label={`+${Number(row.jumlahKompensasi) || 0}`}
                size="small"
                sx={{
                    height: 16, fontSize: '0.6rem', fontWeight: 600,
                    bgcolor: '#f5f3ff', color: '#7c3aed', borderRadius: 999
                }}
            />
        </Box>
    );
}

        return <span style={{ fontSize: '0.75rem' }}>{strVal}</span>;
    };
    const colMinWidth = (col) => {
        if (col.key === 'totalQtyKirimKompensasi') return 130;  // ← BARU
        if (col.type === 'url') return 60;
        if (col.type === 'date') return 100;
        if (col.type === 'datetime') return 140;
        return col.width || 100;
    };

    // ===== SORTING HANDLER =====
const handleSort = (key) => {
    setSortConfig(prev => {
        if (prev.key === key) {
            return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
        }
        return { key, direction: 'desc' };
    });
};

const SortArrow = ({ columnKey }) => {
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
    const fieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 999, bgcolor: 'background.paper' } };
    const formFieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 2 } };

    // ===== RENDER FILTER FIELD =====
    const renderFilterField = (fieldKey) => {
        switch (fieldKey) {
            case 'nomorPO':
                return (
                    <TextField fullWidth size="small" placeholder="Nomor PO" value={filterDraft.nomorPO}
                        onChange={(e) => handleFilterChange('nomorPO', e.target.value)} sx={filterFieldSx}
                        slotProps={{ input: { startAdornment: (<InputAdornment position="start"><FileText size={15} style={iconAdornmentSx} /></InputAdornment>) } }} />
                );
            case 'namaSekolah':
                return (
                    <TextField fullWidth size="small" placeholder="Nama Sekolah" value={filterDraft.namaSekolah}
                        onChange={(e) => handleFilterChange('namaSekolah', e.target.value)} sx={filterFieldSx}
                        slotProps={{ input: { startAdornment: (<InputAdornment position="start"><Building2 size={15} style={iconAdornmentSx} /></InputAdornment>) } }} />
                );
            case 'namaKantin':
                return (
                    <TextField fullWidth size="small" placeholder="Nama Kantin" value={filterDraft.namaKantin}
                        onChange={(e) => handleFilterChange('namaKantin', e.target.value)} sx={filterFieldSx}
                        slotProps={{ input: { startAdornment: (<InputAdornment position="start"><MapPin size={15} style={iconAdornmentSx} /></InputAdornment>) } }} />
                );
            case 'area':
                return (
                    <TextField fullWidth size="small" placeholder="Area" value={filterDraft.area}
                        onChange={(e) => handleFilterChange('area', e.target.value)} sx={filterFieldSx}
                        slotProps={{ input: { startAdornment: (<InputAdornment position="start"><Store size={15} style={iconAdornmentSx} /></InputAdornment>) } }} />
                );
            case 'namaPersonil':
                return (
                    <TextField fullWidth size="small" placeholder="Nama Personil" value={filterDraft.namaPersonil}
                        onChange={(e) => handleFilterChange('namaPersonil', e.target.value)} sx={filterFieldSx}
                        slotProps={{ input: { startAdornment: (<InputAdornment position="start"><User size={15} style={iconAdornmentSx} /></InputAdornment>) } }} />
                );
            case 'userid':
                return (
                    <TextField fullWidth size="small" placeholder="User ID" value={filterDraft.userid}
                        onChange={(e) => handleFilterChange('userid', e.target.value)} sx={filterFieldSx}
                        slotProps={{ input: { startAdornment: (<InputAdornment position="start"><BadgeCheck size={15} style={iconAdornmentSx} /></InputAdornment>) } }} />
                );
            case 'role':
                return (
                    <FormControl fullWidth size="small" sx={selectFieldSx}>
                        <InputLabel id="filter-role-label">Role</InputLabel>
                        <Select labelId="filter-role-label" value={filterDraft.role} label="Role"
                            onChange={(e) => handleFilterChange('role', e.target.value)} displayEmpty
                            startAdornment={<InputAdornment position="start" sx={{ ml: 1 }}><Users size={15} style={iconAdornmentSx} /></InputAdornment>}>
                            <MenuItem value="">Semua Role</MenuItem>
                            {ROLE_OPTIONS.map(opt => <MenuItem key={opt} value={opt}>{opt}</MenuItem>)}
                        </Select>
                    </FormControl>
                );
            case 'statusTerkirim':
                return (
                    <FormControl fullWidth size="small" sx={selectFieldSx}>
                        <InputLabel id="filter-status-sl-label">Status SL</InputLabel>
                        <Select labelId="filter-status-sl-label" value={filterDraft.statusTerkirim} label="Status SL"
                            onChange={(e) => handleFilterChange('statusTerkirim', e.target.value)} displayEmpty
                            startAdornment={<InputAdornment position="start" sx={{ ml: 1 }}><TrendingUp size={15} style={iconAdornmentSx} /></InputAdornment>}>
                            <MenuItem value="">Semua Status</MenuItem>
                            {STATUS_SL_OPTIONS.map(opt => <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>)}
                        </Select>
                    </FormControl>
                );
            case 'statusKompensasi':
                return (
                    <FormControl fullWidth size="small" sx={selectFieldSx}>
                        <InputLabel id="filter-kompensasi-label">Kompensasi</InputLabel>
                        <Select labelId="filter-kompensasi-label" value={filterDraft.statusKompensasi} label="Kompensasi"
                            onChange={(e) => handleFilterChange('statusKompensasi', e.target.value)} displayEmpty
                            startAdornment={<InputAdornment position="start" sx={{ ml: 1 }}><Gift size={15} style={iconAdornmentSx} /></InputAdornment>}>
                            <MenuItem value="">Semua Status</MenuItem>
                            {STATUS_KOMPENSASI_OPTIONS.map(opt => <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>)}
                        </Select>
                    </FormControl>
                );
            case 'tahun':
                return (
                    <FormControl fullWidth size="small" sx={selectFieldSx}>
                        <InputLabel id="filter-tahun-label">Tahun</InputLabel>
                        <Select labelId="filter-tahun-label" value={filterDraft.tahun} label="Tahun"
                            onChange={(e) => handleFilterChange('tahun', e.target.value)} displayEmpty
                            startAdornment={<InputAdornment position="start" sx={{ ml: 1 }}><Calendar size={15} style={iconAdornmentSx} /></InputAdornment>}>
                            <MenuItem value="">Semua Tahun</MenuItem>
                            {TAHUN_OPTIONS.map(opt => <MenuItem key={opt} value={String(opt)}>{opt}</MenuItem>)}
                        </Select>
                    </FormControl>
                );
            case 'bulan':
                return (
                    <FormControl fullWidth size="small" sx={selectFieldSx}>
                        <InputLabel id="filter-bulan-label">Bulan</InputLabel>
                        <Select labelId="filter-bulan-label" value={filterDraft.bulan} label="Bulan"
                            onChange={(e) => handleFilterChange('bulan', e.target.value)} displayEmpty
                            startAdornment={<InputAdornment position="start" sx={{ ml: 1 }}><CalendarDays size={15} style={iconAdornmentSx} /></InputAdornment>}>
                            <MenuItem value="">Semua Bulan</MenuItem>
                            {BULAN_OPTIONS.map(opt => <MenuItem key={opt} value={opt}>{opt}</MenuItem>)}
                        </Select>
                    </FormControl>
                );
            case 'tanggalDari':
                return (
                    <TextField fullWidth size="small" type="date" label="Dari Tanggal" value={toISOInput(filterDraft.tanggalDari)}
                        onChange={(e) => handleFilterChange('tanggalDari', e.target.value)} sx={filterFieldSx}
                        slotProps={{ inputLabel: { shrink: true }, input: { startAdornment: (<InputAdornment position="start"><Clock size={15} style={iconAdornmentSx} /></InputAdornment>) } }} />
                );
            case 'tanggalSampai':
                return (
                    <TextField fullWidth size="small" type="date" label="Sampai Tanggal" value={toISOInput(filterDraft.tanggalSampai)}
                        onChange={(e) => handleFilterChange('tanggalSampai', e.target.value)} sx={filterFieldSx}
                        slotProps={{ inputLabel: { shrink: true }, input: { startAdornment: (<InputAdornment position="start"><Clock size={15} style={iconAdornmentSx} /></InputAdornment>) } }} />
                );
            default: return null;
        }
    };

    // ===== RENDER FORM (Add & Edit) =====
    const renderFormSection = (form, onFormChange, totals, setFormFn, error, loading, onSave, onCancel, title, personilList) => (
        <>
            <DialogTitle sx={{ bgcolor: '#10b981', color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Plus size={20} /> {title}</Box>
                <IconButton size="small" onClick={onCancel} sx={{ color: 'white' }}><X size={20} /></IconButton>
            </DialogTitle>
            <DialogContent dividers sx={{ maxHeight: 600, overflow: 'auto' }}>
                {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#3b82f6', mb: 1.5, mt: 1 }}><FileText size={16} /> Informasi Pengiriman</Typography>
                <Grid container spacing={1.5}>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nomor PO *" value={form.nomorPO} onChange={(e) => onFormChange('nomorPO', e.target.value)} required sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Tgl PO Datang *" type="date" value={toISOInput(form.tanggalPODatang)} onChange={(e) => onFormChange('tanggalPODatang', e.target.value)} required slotProps={{ inputLabel: { shrink: true } }} sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Tgl Faktur Terbit" type="date" value={toISOInput(form.tglFakturTerbit)} onChange={(e) => onFormChange('tglFakturTerbit', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nominal Invoice" type="number" value={form.nominalInvoice || 0} onChange={(e) => onFormChange('nominalInvoice', Number(e.target.value) || 0)} inputProps={{ min: 0 }} sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nama Sekolah" value={form.namaSekolah} onChange={(e) => onFormChange('namaSekolah', e.target.value)} required sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nama Kantin" value={form.namaKantin} onChange={(e) => onFormChange('namaKantin', e.target.value)} required sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                        <FormControl fullWidth size="small" sx={formFieldStyle}>
                            <InputLabel id={`user-id-label-${title}`}>User ID</InputLabel>
                            <Select labelId={`user-id-label-${title}`} value={form.userid || ''} label="User ID"
                                onChange={(e) => applyPersonil(e.target.value, setFormFn)} displayEmpty>
                                <MenuItem value="" disabled>-- Pilih User ID --</MenuItem>
                                {personilList.map(p => (<MenuItem key={p.id} value={p.userid || p.uid || p.id}>{p.userid || p.uid} - {p.nama || '-'} ({p.role || '-'})</MenuItem>))}
                            </Select>
                        </FormControl>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nama Personil" value={form.namaPersonil} disabled sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Role" value={form.role} disabled sx={formFieldStyle} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Area" value={form.area} onChange={(e) => onFormChange('area', e.target.value)} sx={formFieldStyle} /></Grid>
                </Grid>
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#10b981', mb: 1.5, mt: 3 }}><Package size={16} /> Qty Terkirim UHT</Typography>
                <Grid container spacing={1.5}>
                    {['uhtCokelat', 'uhtCokelatLess', 'uhtStroberi', 'uhtVanila', 'uhtFullCream'].map(key => (
                        <Grid size={{ xs: 12, sm: 6, md: 4 }} key={key}><TextField fullWidth size="small" type="number" label={PO_KIRIM_COLUMNS.find(c => c.key === key)?.label || key} value={form[key] || 0} onChange={(e) => onFormChange(key, Number(e.target.value) || 0)} inputProps={{ min: 0 }} sx={formFieldStyle} /></Grid>
                    ))}
                    <Grid size={12}><Paper sx={{ p: 1.5, bgcolor: '#f0fdf4', borderRadius: 2, border: '1px solid #bbf7d0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#065f46' }}>Total UHT:</Typography><Typography sx={{ fontSize: '1.1rem', fontWeight: 700, color: '#10b981' }}>{totals.totalUHT}</Typography></Paper></Grid>
                </Grid>
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#3b82f6', mb: 1.5, mt: 3 }}><Package size={16} /> Qty Terkirim Botol Cair</Typography>
                <Grid container spacing={1.5}>
                    {['botolStroberi', 'botolCokelat', 'botolMelon'].map(key => (
                        <Grid size={{ xs: 12, sm: 6, md: 4 }} key={key}><TextField fullWidth size="small" type="number" label={PO_KIRIM_COLUMNS.find(c => c.key === key)?.label || key} value={form[key] || 0} onChange={(e) => onFormChange(key, Number(e.target.value) || 0)} inputProps={{ min: 0 }} sx={formFieldStyle} /></Grid>
                    ))}
                    <Grid size={12}><Paper sx={{ p: 1.5, bgcolor: '#eff6ff', borderRadius: 2, border: '1px solid #bfdbfe', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#1e3a8a' }}>Total Botol Cair:</Typography><Typography sx={{ fontSize: '1.1rem', fontWeight: 700, color: '#3b82f6' }}>{totals.totalBotolCair}</Typography></Paper></Grid>
                </Grid>
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#f59e0b', mb: 1.5, mt: 3 }}><Droplet size={16} /> Qty Terkirim Yogurt</Typography>
                <Grid container spacing={1.5}>
                    {['yogurtOriginal', 'yogurtBlueberry', 'yogurtStrawberry'].map(key => (
                        <Grid size={{ xs: 12, sm: 6, md: 4 }} key={key}><TextField fullWidth size="small" type="number" label={PO_KIRIM_COLUMNS.find(c => c.key === key)?.label || key} value={form[key] || 0} onChange={(e) => onFormChange(key, Number(e.target.value) || 0)} inputProps={{ min: 0 }} sx={formFieldStyle} /></Grid>
                    ))}
                    <Grid size={12}><Paper sx={{ p: 1.5, bgcolor: '#fffbeb', borderRadius: 2, border: '1px solid #fde68a', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#92400e' }}>Total Yogurt:</Typography><Typography sx={{ fontSize: '1.1rem', fontWeight: 700, color: '#f59e0b' }}>{totals.totalYogurt}</Typography></Paper></Grid>
                </Grid>
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '1rem', color: '#8b5cf6', mb: 1.5, mt: 3 }}><TrendingUp size={16} /> Grand Total & Service Level</Typography>
                <Paper sx={{ p: 2, bgcolor: '#f5f3ff', borderRadius: 2, border: '2px solid #c4b5fd' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                        <Typography sx={{ fontSize: '1rem', fontWeight: 700, color: '#5b21b6' }}>TOTAL QTY TERKIRIM:</Typography>
                        <Typography sx={{ fontSize: '1.5rem', fontWeight: 800, color: '#8b5cf6' }}>{totals.totalQty}</Typography>
                    </Box>
                    {(() => {
                        const order = poOrderMap[(form.nomorPO || '').toUpperCase().trim()] || {};
                        const qOrder = (Number(order.totalUHT) || 0) + (Number(order.totalBotolCair) || 0) + (Number(order.totalYogurt) || 0);
                        if (!qOrder) return <Typography sx={{ fontSize: '0.75rem', color: '#9ca3af' }}>Nomor PO belum ada di data order — Service Level akan dihitung saat nomor cocok.</Typography>;
                        const sl = hitungServiceLevel(qOrder, totals.totalQty);
                        const st = getStatusTerkirim(sl);
                        return (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
                                <Typography sx={{ fontSize: '0.8rem', color: '#6b7280' }}>Qty Order: {qOrder} → Service Level:</Typography>
                                <Chip label={`${sl}% ${st.label}`} size="small" sx={{ height: 24, fontWeight: 700, bgcolor: st.bg, color: st.color }} />
                            </Box>
                        );
                    })()}
                </Paper>
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#8b5cf6', mb: 1.5, mt: 3 }}><Upload size={16} /> Dokumentasi Pengiriman</Typography>
                {[
                    { key: 'fotoSuratJalan', label: 'Foto Surat Jalan' },
                    { key: 'fotoInvoice', label: 'Foto Invoice' },
                    { key: 'fotoBuktiPembayaran', label: 'Foto Bukti Pembayaran' },
                    { key: 'fotoBarangPODiantar', label: 'Foto Barang PO Diantar' },
                ].map(item => (
                    <Grid container spacing={1} key={item.key} sx={{ mb: 1.5 }}>
                        <Grid size={12}>
                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>{item.label}</Typography>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                                <Button variant="outlined" size="small" component="label" startIcon={<FileText size={15} />} sx={{ borderRadius: 2, borderColor: '#d1d5db', flexShrink: 0 }}>
                                    Upload
                                    <input type="file" hidden accept="image/*" onChange={(e) => handleFotoUpload(e, item.key, setFormFn)} />
                                </Button>
                                <TextField fullWidth size="small" placeholder="atau paste URL https://..." value={form[item.key] || ''} onChange={(e) => onFormChange(item.key, e.target.value)} sx={{ ...formFieldStyle, flex: 1, minWidth: 200 }} />
                                {form[item.key] && (form[item.key].startsWith('http') || form[item.key].startsWith('data:')) && (
                                    <>
                                        <Box component="img" src={form[item.key]} alt={item.label} onClick={() => setImagePreview(form[item.key])}
                                            sx={{ width: 50, height: 50, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', flexShrink: 0 }}
                                            onError={(e) => { e.target.style.display = 'none'; }} />
                                        <Button size="small" onClick={() => onFormChange(item.key, '')} sx={{ color: '#ef4444', minWidth: 'auto' }}><X size={14} /></Button>
                                    </>
                                )}
                            </Box>
                        </Grid>
                    </Grid>
                ))}
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#f97316', mb: 1.5, mt: 3, display: 'flex', alignItems: 'center', gap: 0.75 }}><Gift size={16} /> Kompensasi Kantin</Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                    <Checkbox checked={!!form.kompensasiDiberikan} onChange={(e) => onFormChange('kompensasiDiberikan', e.target.checked)} sx={{ color: '#10b981', '&.Mui-checked': { color: '#10b981' } }} />
                    <Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>Kompensasi Diberikan</Typography>
                </Box>
                {form.kompensasiDiberikan && (
                    <Grid container spacing={1.5}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <FormControl fullWidth size="small" sx={formFieldStyle}>
                                <InputLabel id={`jenis-kompensasi-label-${title}`}>Jenis Kompensasi</InputLabel>
                                <Select labelId={`jenis-kompensasi-label-${title}`} value={form.jenisKompensasi || ''} label="Jenis Kompensasi"
                                    onChange={(e) => onFormChange('jenisKompensasi', e.target.value)} displayEmpty>
                                    <MenuItem value="" disabled>-- Pilih Jenis --</MenuItem>
                                    {JENIS_KOMPENSASI.map(j => <MenuItem key={j} value={j}>{j}</MenuItem>)}
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" type="number" label="Jumlah" value={form.jumlahKompensasi || 0} onChange={(e) => onFormChange('jumlahKompensasi', Number(e.target.value) || 0)} inputProps={{ min: 0 }} sx={formFieldStyle} /></Grid>
                        <Grid size={12}>
                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Foto Dokumentasi Kompensasi</Typography>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                                <Button variant="outlined" size="small" component="label" startIcon={<FileText size={15} />} sx={{ borderRadius: 2, borderColor: '#d1d5db', flexShrink: 0 }}>
                                    Upload
                                    <input type="file" hidden accept="image/*" onChange={(e) => handleFotoUpload(e, 'fotoKompensasi', setFormFn)} />
                                </Button>
                                <TextField fullWidth size="small" placeholder="atau paste URL https://..." value={form.fotoKompensasi || ''} onChange={(e) => onFormChange('fotoKompensasi', e.target.value)} sx={{ ...formFieldStyle, flex: 1, minWidth: 200 }} />
                                {form.fotoKompensasi && (form.fotoKompensasi.startsWith('http') || form.fotoKompensasi.startsWith('data:')) && (
                                    <>
                                        <Box component="img" src={form.fotoKompensasi} alt="Kompensasi" onClick={() => setImagePreview(form.fotoKompensasi)}
                                            sx={{ width: 50, height: 50, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', flexShrink: 0 }}
                                            onError={(e) => { e.target.style.display = 'none'; }} />
                                        <Button size="small" onClick={() => onFormChange('fotoKompensasi', '')} sx={{ color: '#ef4444', minWidth: 'auto' }}><X size={14} /></Button>
                                    </>
                                )}
                            </Box>
                        </Grid>
                        <Grid size={12}><TextField fullWidth size="small" label="Catatan" value={form.catatanKompensasi || ''} onChange={(e) => onFormChange('catatanKompensasi', e.target.value)} multiline rows={2} sx={formFieldStyle} /></Grid>
                    </Grid>
                )}
            </DialogContent>
            <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                <Button onClick={onCancel} disabled={loading} sx={{ borderRadius: 999, color: '#6b7280' }}>Batal</Button>
                <Button variant="contained" onClick={onSave} disabled={loading}
                    startIcon={loading ? <CircularProgress size={16} /> : <Save size={16} />}
                    sx={{ bgcolor: '#10b981', '&:hover': { bgcolor: '#059669' }, borderRadius: 999, px: 2.5 }}>
                    {loading ? 'Menyimpan...' : 'Simpan'}
                </Button>
            </DialogActions>
        </>
    );

    // ===== BARU: Render field edit untuk Identitas Sekolah =====
    const renderIdentitasField = (field) => {
        const isSelected = editSelectedFields[field.key];
        const value = editForm[field.key];
        const isDisabled = !isSelected;
        return (
            <Grid size={{ xs: 12, sm: 6 }} key={field.key}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5 }}>
                    <Checkbox checked={isSelected} onChange={() => toggleEditField(field.key)} size="small"
                        sx={{ p: 0.25, color: '#3b82f6', '&.Mui-checked': { color: '#3b82f6' } }} />
                    <Typography sx={{ fontSize: '0.75rem', fontWeight: 600, color: isSelected ? '#111827' : '#9ca3af' }}>{field.label}</Typography>
                </Box>
                {field.type === 'select' ? (
                    <FormControl fullWidth size="small">
                        <Select value={value || ''} onChange={(e) => handleEditFormChange(field.key, e.target.value)} disabled={isDisabled}
                            sx={{ '& .MuiInputBase-root': { borderRadius: 2, bgcolor: isDisabled ? '#f3f4f6' : 'white' } }}>
                            <MenuItem value="" disabled>-- Pilih --</MenuItem>
                            {field.options.map((opt, i) => <MenuItem key={i} value={opt}>{opt}</MenuItem>)}
                        </Select>
                    </FormControl>
                ) : (
                    <TextField fullWidth size="small" value={value || ''} onChange={(e) => handleEditFormChange(field.key, e.target.value)} disabled={isDisabled}
                        sx={{ '& .MuiInputBase-root': { borderRadius: 2, bgcolor: isDisabled ? '#f3f4f6' : 'white' } }} />
                )}
            </Grid>
        );
    };

    const renderEditField = (field) => {
        const isSelected = editSelectedFields[field.key];
        const value = editForm[field.key];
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
                return <TextField fullWidth size="small" type="date" value={toISOInput(value)} onChange={(e) => handleEditFormChange(field.key, e.target.value)} disabled={isDisabled}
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
                    {isViewer && (
                        <Chip icon={<Lock size={12} />} label="Mode Viewer (Read-Only)" size="small"
                            sx={{ mt: 0.5, height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999, bgcolor: '#fef3c7', color: '#92400e' }} />
                    )}
                </Box>
            </Box>
            {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

            {/* POPUP KONFIRMASI EXPORT */}
            <Dialog open={confirmExportOpen} onClose={() => setConfirmExportOpen(false)} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: 3, overflow: 'hidden' } }}>
                <Box sx={{ p: 3, textAlign: 'center' }}>
                    <Box sx={{ width: 70, height: 70, borderRadius: '50%', bgcolor: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', mx: 'auto', mb: 2 }}>
                        <FileDown size={32} color="#3b82f6" />
                    </Box>
                    <Typography variant="h6" sx={{ fontWeight: 700, color: '#1e293b', mb: 1 }}>
                        {confirmExportInfo.count} data telah ditemukan
                    </Typography>
                    <Typography sx={{ fontSize: '0.85rem', color: '#6b7280', mb: 2 }}>
                        {confirmExportInfo.isFiltered ? 'Data sesuai filter aktif akan di-export.' : 'Semua data PO Kirim akan di-export.'}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
                        <Button variant="outlined" onClick={() => setConfirmExportOpen(false)} sx={{ borderRadius: 999, px: 3, borderColor: '#d1d5db', color: '#6b7280' }}>Batal</Button>
                        <Button variant="contained" onClick={executeExport} sx={{ borderRadius: 999, px: 3, bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' } }}>Export</Button>
                    </Box>
                </Box>
            </Dialog>

            <Paper sx={{ p: 3, mb: 2, bgcolor: 'white', borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                    {canAddPO && (
                        <Button variant="contained" size="small" startIcon={<Plus size={16} />} onClick={openAddDialog} sx={{ bgcolor: '#10b981', '&:hover': { bgcolor: '#059669' }, borderRadius: 999, px: 2 }}>Tambah PO Kirim</Button>
                    )}
                    <Button variant="outlined" size="small" startIcon={<Download size={15} />} onClick={handleDownloadTemplate} sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>Template</Button>
                    <Button variant="contained" size="small" startIcon={<FileDown size={15} />} onClick={triggerExport} disabled={filteredData.length === 0} sx={{ bgcolor: '#10b981', color: 'white', '&:hover': { bgcolor: '#059669' }, borderRadius: 999, px: 2 }}>
                        Export {activeFilterCount > 0 && `(${filteredData.length})`}
                    </Button>
                    {!isViewer && (
                        <Button variant="contained" size="small" startIcon={<Upload size={16} />} onClick={() => setUploadDialogOpen(true)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2 }}>Upload Excel</Button>
                    )}
                    <Button variant="outlined" size="small" startIcon={<Columns3 size={15} />} endIcon={<ChevronDown size={14} />} onClick={(e) => setColumnAnchor(e.currentTarget)} sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>Kolom ({visibleKeys.length}/{PO_KIRIM_COLUMNS.length})</Button>
                </Box>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5, alignItems: 'center' }}>
                    <PillButton icon={Filter} label="Filter" badge={activeFilterCount} color="primary" onClick={() => setFilterOpen(!filterOpen)} endIcon={filterOpen ? ChevronUp : ChevronDown} />
                    {activeFilterCount > 0 && (<Chip label={`${filteredData.length} data ditemukan`} size="small" sx={{ height: 26, fontSize: '0.72rem', fontWeight: 600, borderRadius: 999, bgcolor: '#10b981', color: 'white' }} />)}
                </Box>
                {activeFilterCount > 0 && (
                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mb: 1.5 }}>
                        {Object.entries(activeFilter).map(([key, value]) => {
                            if (!value) return null;
                            const labelMap = { nomorPO: 'No. PO', namaSekolah: 'Sekolah', namaKantin: 'Kantin', area: 'Area', namaPersonil: 'Personil', userid: 'User ID', role: 'Role', statusTerkirim: 'Status SL', statusKompensasi: 'Kompensasi', bulan: 'Bulan', tahun: 'Tahun', tanggalDari: 'Dari', tanggalSampai: 'Sampai' };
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
                                    <Button key={cat.key} onClick={() => setFilterCategory(cat.key)} size="small"
                                        variant={isActive ? 'contained' : 'outlined'} startIcon={<CatIcon size={15} />}
                                        sx={{ borderRadius: 999, px: 2, py: 0.6, textTransform: 'none', fontWeight: 600, fontSize: '0.82rem', bgcolor: isActive ? '#3b82f6' : 'white', color: isActive ? 'white' : '#374151', borderColor: isActive ? '#3b82f6' : '#d1d5db', '&:hover': { bgcolor: isActive ? '#2563eb' : '#f9fafb' } }}>
                                        {cat.label}
                                        {count > 0 && (
                                            <Box sx={{ ml: 0.75, minWidth: 18, height: 18, borderRadius: 999, bgcolor: isActive ? 'rgba(255,255,255,0.25)' : '#10b981', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700, px: 0.5 }}>{count}</Box>
                                        )}
                                    </Button>
                                );
                            })}
                        </Box>
                        <Grid container spacing={1.5}>
                            {FILTER_CATEGORIES.find(c => c.key === filterCategory).fields.map(fieldKey => (
                                <Grid size={{ xs: 12, sm: 6, md: 3 }} key={fieldKey}>{renderFilterField(fieldKey)}</Grid>
                            ))}
                        </Grid>
                        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', pt: 2, borderTop: '1px solid', borderColor: 'divider', mt: 2 }}>
                            <Button variant="outlined" size="small" startIcon={<RotateCcw size={14} />} onClick={handleResetFilter} sx={{ borderColor: '#ef4444', color: '#ef4444', borderRadius: 999 }}>Reset</Button>
                            <Button variant="contained" size="small" startIcon={<Check size={14} />} onClick={handleApplyFilter} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2.5 }}>Terapkan Filter</Button>
                        </Box>
                    </Box>
                </Collapse>
            </Paper>

            {/* SCORECARDS */}
            <Grid container spacing={2} sx={{ mb: 2.5 }}>
                {[
                    { label: 'Total PO Terkirim', value: stats.total, color: '#3b82f6', icon: Truck, desc: 'Tgl Datang ≤ Today', type: 'total' },
                    { label: 'Sudah Kompensasi', value: stats.sudahKompensasi, color: '#10b981', icon: CheckCircle, desc: 'Kompensasi diberikan', type: 'kompSudah' },
                    { label: 'Belum Kompensasi', value: stats.belumKompensasi, color: '#f59e0b', icon: Clock, desc: 'Perlu ditindaklanjuti', type: 'kompBelum' },

                    { label: 'Total Nominal', value: formatCurrency(stats.totalNominal), color: '#f97316', icon: Gift, desc: 'Sum nominal invoice', type: 'nominal' },
                ].map((card) => {
                    const Icon = card.icon;
                    return (
                        <Grid size={{ xs: 6, sm: 6, md: 3 }} key={card.label}>
                            <Paper onClick={() => openScoreDetail(card.type)} sx={{ p: 2, cursor: 'pointer', border: '1px solid #e5e7eb', borderRadius: 2, transition: 'all 0.2s', '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 8px 24px rgba(0,0,0,0.08)', borderColor: card.color } }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Box sx={{ minWidth: 0, flex: 1 }}>
                                        <Typography sx={{ fontSize: '0.68rem', fontWeight: 500, color: '#6b7280', mb: 0.4 }}>{card.label}</Typography>
                                        <Typography sx={{ fontSize: card.label === 'Total Nominal' ? '1.15rem' : '1.5rem', fontWeight: 700, color: card.color, lineHeight: 1 }}>{card.value}</Typography>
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
        {visibleColumns.map((col) => {
            const isSortable = col.key === 'tanggalPODatang';
            const isActive = sortConfig.key === col.key;
            return (
                <TableCell
                    key={col.key}
                    onClick={isSortable ? () => handleSort(col.key) : undefined}
                    sx={{
                        bgcolor: '#f9fafb',
                        fontWeight: 600,
                        fontSize: '0.78rem',
                        color: '#374151',
                        padding: '10px 14px',
                        minWidth: colMinWidth(col),
                        whiteSpace: 'normal',
                        lineHeight: 1.3,
                        cursor: isSortable ? 'pointer' : 'default',
                        '&:hover': isSortable ? { bgcolor: '#f1f5f9' } : {},
                        ...(isActive && { color: '#3b82f6', fontWeight: 700 }),
                    }}
                >
                    {col.label} {isSortable ? <SortArrow columnKey={col.key} /> : <SortIcon />}
                </TableCell>
            );
        })}
        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', textAlign: 'center', minWidth: 130 }}>Service Level</TableCell>
        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem', color: '#374151', textAlign: 'center', position: 'sticky', right: 0, zIndex: 4, minWidth: isViewer ? 60 : 110 }}>Aksi</TableCell>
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
                                        {!isViewer && (<Tooltip title="Edit"><IconButton size="small" onClick={() => openEditDialog(d)} sx={{ color: '#f59e0b', padding: '4px' }}><Edit size={16} /></IconButton></Tooltip>)}
                                        <Tooltip title="Detail"><IconButton size="small" onClick={() => { setSelectedRow(d); setDetailOpen(true); }} sx={{ color: '#3b82f6', padding: '4px' }}><Eye size={16} /></IconButton></Tooltip>
                                        {!isViewer && (<Tooltip title="Hapus"><IconButton size="small" onClick={() => handleDelete(d.id)} sx={{ color: '#ef4444', padding: '4px' }}><Trash2 size={16} /></IconButton></Tooltip>)}
                                    </TableCell>
                                </TableRow>
                            )) : (
                                <TableRow><TableCell colSpan={visibleColumns.length + 3} align="center" sx={{ py: 8, color: '#9ca3af', fontSize: '0.85rem' }}>Tidak ada data pengiriman. Upload file Excel atau klik "Tambah PO Kirim".</TableCell></TableRow>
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
                <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <Info size={13} /> Kolom: {visibleKeys.length}/{PO_KIRIM_COLUMNS.length} | Filter aktif: {activeFilterCount}
                    {isViewer && <Chip label="Viewer" size="small" sx={{ ml: 1, height: 18, fontSize: '0.65rem', bgcolor: '#fef3c7', color: '#92400e' }} />}
                </Typography>
            </Box>

            {/* DIALOG DETAIL SCORECARD */}
            <Dialog open={scoreDialogOpen} onClose={() => setScoreDialogOpen(false)} maxWidth="lg" fullWidth>
                <DialogTitle sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Eye size={20} /> {scoreTitle} ({scoreData.length})</Box>
                    <IconButton size="small" onClick={() => setScoreDialogOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers sx={{ p: 0 }}>
                    <Box sx={{ px: 2, py: 1.25, bgcolor: '#eff6ff', borderBottom: '1px solid #dbeafe' }}>
                        <Typography sx={{ fontSize: '0.78rem', color: '#1e40af' }}>
                            Rincian PO sesuai filter aktif, termasuk perbandingan jumlah order dan jumlah terkirim untuk setiap kategori produk.
                        </Typography>
                    </Box>
                    <TableContainer sx={{ maxHeight: 480 }}>
                        <Table size="small" stickyHeader>
                            <TableHead>
                                <TableRow>
                                    {['No', 'Nomor PO', 'Sekolah', 'Kantin', 'Area', 'Personil', 'Order UHT', 'Kirim UHT', 'Order Botol', 'Kirim Botol', 'Order Yogurt', 'Kirim Yogurt', 'Total Order', 'Total Kirim', 'SL', 'Status', 'Tgl Datang', 'Sisa Hari', 'Kompensasi'].map(h => (
                                        <TableCell key={h} sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem', whiteSpace: 'nowrap' }}>{h}</TableCell>
                                    ))}
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {scoreData.length > 0 ? scoreData.map((d, idx) => (
                                    <TableRow key={d.id} hover sx={{ '&:nth-of-type(even)': { bgcolor: '#f9fafb' } }}>
                                        <TableCell>{idx + 1}</TableCell>
                                        <TableCell sx={{ fontWeight: 600, color: '#3b82f6' }}>{d.nomorPO || '-'}</TableCell>
                                        <TableCell>{d.namaSekolah || '-'}</TableCell>
                                        <TableCell>{d.namaKantin || '-'}</TableCell>
                                        <TableCell>{d.area || '-'}</TableCell>
                                        <TableCell>{d.namaPersonil || '-'}</TableCell>
                                        <TableCell>{d.qtyOrderUHT}</TableCell>
                                        <TableCell>{d.qtyTerkirimUHT}</TableCell>
                                        <TableCell>{d.qtyOrderBotol}</TableCell>
                                        <TableCell>{d.qtyTerkirimBotol}</TableCell>
                                        <TableCell>{d.qtyOrderYogurt}</TableCell>
                                        <TableCell>{d.qtyTerkirimYogurt}</TableCell>
                                        <TableCell sx={{ fontWeight: 700 }}>{d.qtyOrderTotal}</TableCell>
                                        <TableCell sx={{ fontWeight: 700 }}>{d.qtyTerkirimTotal}</TableCell>
                                        <TableCell><Chip label={`${d.serviceLevelTotal}%`} size="small" sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700, bgcolor: d.statusBg, color: d.statusColor }} /></TableCell>
                                        <TableCell><Chip label={d.statusLabel} size="small" sx={{ height: 20, fontSize: '0.68rem', fontWeight: 600, bgcolor: d.statusBg, color: d.statusColor }} /></TableCell>
                                        <TableCell>{formatDate(d.tanggalPODatang)}</TableCell>
                                        <TableCell sx={{ fontWeight: 700, color: d.sisaHari === null ? '#9ca3af' : d.sisaHari <= 7 ? '#ef4444' : d.sisaHari <= 15 ? '#f59e0b' : '#10b981' }}>
                                            {d.sisaHari === null ? '-' : d.sisaHari}
                                        </TableCell>
                                        <TableCell><Chip label={d.kompensasiDiberikan ? 'Sudah' : 'Belum'} size="small" color={d.kompensasiDiberikan ? 'success' : 'default'} sx={{ height: 20, fontSize: '0.68rem' }} /></TableCell>
                                    </TableRow>
                                )) : (<TableRow><TableCell colSpan={19} align="center" sx={{ py: 4, color: '#9ca3af' }}>Tidak ada data pada kategori ini.</TableCell></TableRow>)}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    <Button variant="contained" onClick={() => setScoreDialogOpen(false)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999 }}>Tutup</Button>
                </DialogActions>
            </Dialog>

            {/* DIALOG ADD */}
            <Dialog open={addDialogOpen} onClose={() => !addLoading && setAddDialogOpen(false)} maxWidth="md" fullWidth>
                {renderFormSection(addForm, handleAddFormChange, addTotals, setAddForm, addError, addLoading, handleSaveAdd, () => setAddDialogOpen(false), 'Tambah PO Kirim', daftarPersonil)}
            </Dialog>

            {/* ===== DIALOG EDIT — DENGAN TAB IDENTITAS SEKOLAH ===== */}
            <Dialog open={editDialogOpen} onClose={() => !editLoading && setEditDialogOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#f59e0b', color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Edit size={20} /> Edit Data Kirim & Kompensasi</Box>
                    <IconButton size="small" onClick={() => setEditDialogOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers>
                    {editError && <Alert severity="error" sx={{ mb: 2 }}>{editError}</Alert>}
                    <Box sx={{ p: 1.5, bgcolor: '#f9fafb', borderRadius: 2, mb: 2 }}>
                        <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#111827' }}>{editForm.nomorPO || '-'} - {editForm.namaSekolah || '-'}</Typography>
                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>{editForm.namaKantin || '-'} | {editForm.area || '-'}</Typography>
                    </Box>
                    <Alert severity="info" sx={{ mb: 2, fontSize: '0.78rem' }}>
                        <strong>Cara Edit:</strong> Centang kolom yang ingin diupdate. Total Qty akan dihitung ulang otomatis.
                    </Alert>

                    {/* ===== TAB BUTTONS — 3 TAB ===== */}
                    <Box sx={{ display: 'flex', gap: 0.5, mb: 2, borderBottom: '1px solid #e5e7eb', pb: 1, flexWrap: 'wrap' }}>
                        <Button onClick={() => setEditTab('pengiriman')} size="small"
                            sx={{ borderRadius: 2, bgcolor: editTab === 'pengiriman' ? '#3b82f6' : '#f3f4f6', color: editTab === 'pengiriman' ? 'white' : '#374151', fontWeight: 600, fontSize: '0.78rem', '&:hover': { bgcolor: editTab === 'pengiriman' ? '#2563eb' : '#e5e7eb' } }}>
                            <Truck size={14} style={{ marginRight: 4 }} /> Data Pengiriman
                        </Button>
                        {/* ===== BARU: Tab Identitas Sekolah ===== */}
                        <Button onClick={() => setEditTab('identitas')} size="small"
                            sx={{ borderRadius: 2, bgcolor: editTab === 'identitas' ? '#8b5cf6' : '#f3f4f6', color: editTab === 'identitas' ? 'white' : '#374151', fontWeight: 600, fontSize: '0.78rem', '&:hover': { bgcolor: editTab === 'identitas' ? '#7c3aed' : '#e5e7eb' } }}>
                            <School size={14} style={{ marginRight: 4 }} /> Identitas Sekolah
                        </Button>
                        <Button onClick={() => setEditTab('kompensasi')} size="small"
                            sx={{ borderRadius: 2, bgcolor: editTab === 'kompensasi' ? '#f97316' : '#f3f4f6', color: editTab === 'kompensasi' ? 'white' : '#374151', fontWeight: 600, fontSize: '0.78rem', '&:hover': { bgcolor: editTab === 'kompensasi' ? '#ea580c' : '#e5e7eb' } }}>
                            <Gift size={14} style={{ marginRight: 4 }} /> Data Kompensasi
                        </Button>
                        <Box sx={{ ml: 'auto', display: 'flex', gap: 0.5 }}>
                            <Button size="small" variant="text" onClick={() => selectAllFieldsInTab(editTab)} sx={{ fontSize: '0.7rem', color: '#00796B', px: 1 }}>Centang Semua</Button>
                            <Button size="small" variant="text" onClick={() => clearAllFieldsInTab(editTab)} sx={{ fontSize: '0.7rem', color: '#dc2626', px: 1 }}>Hapus Semua</Button>
                        </Box>
                    </Box>

                    {/* Tab Pengiriman */}
                    {editTab === 'pengiriman' && (
                        <Grid container spacing={1.5}>
                            {EDIT_KIRIM_FIELDS.map(renderEditField)}
                        </Grid>
                    )}

                    {/* ===== BARU: Tab Identitas Sekolah ===== */}
                    {editTab === 'identitas' && (
                        <>
                            <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#8b5cf6', mb: 1.5, display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                <School size={16} /> Identitas Sekolah & Personil
                            </Typography>
                            <Alert severity="info" sx={{ mb: 2, fontSize: '0.75rem' }}>
                                Centang field yang ingin diupdate. Field identitas akan tersimpan ke data PO Kirim.
                            </Alert>
                            <Grid container spacing={1.5}>
                                {EDIT_IDENTITAS_FIELDS.map(renderIdentitasField)}
                            </Grid>
                        </>
                    )}

                    {/* Tab Kompensasi */}
                    {editTab === 'kompensasi' && (
                        <>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                                <Checkbox checked={editForm.kompensasiDiberikan}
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

            {/* DIALOG UPLOAD */}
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

            {/* DIALOG DETAIL */}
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
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Sisa Hari</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 700, color: selectedRow.sisaHari === null ? '#9ca3af' : selectedRow.sisaHari <= 7 ? '#ef4444' : selectedRow.sisaHari <= 15 ? '#f59e0b' : '#10b981' }}>{selectedRow.sisaHari === null ? '-' : `${selectedRow.sisaHari} hari`}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Pencatat</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedRow.namaCreatorKirim || '-'} ({selectedRow.useridCreatorKirim || '-'})</Typography></Grid>
                            </Grid>
                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#10b981', mb: 1, mt: 3 }}><TrendingUp size={16} /> Perbandingan Qty Order vs Terkirim</Typography>
                            <Paper sx={{ p: 2, bgcolor: '#f9fafb', borderRadius: 2, border: '1px solid #e5e7eb' }}>
                                <Table size="small">
                                    <TableHead>
                                        <TableRow>
                                            {['Produk', 'Qty Order', 'Qty Terkirim', 'Selisih', 'Service Level'].map(h => <TableCell key={h} sx={{ bgcolor: '#f9fafb', fontWeight: 600 }}>{h}</TableCell>)}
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
                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#f97316', mb: 1, mt: 3, display: 'flex', alignItems: 'center', gap: 0.5 }}><Gift size={16} /> Kompensasi Kantin</Typography>
                            <Paper sx={{ p: 2, bgcolor: selectedRow.kompensasiDiberikan ? '#f0fdf4' : '#fef3c7', border: `1px solid ${selectedRow.kompensasiDiberikan ? '#bbf7d0' : '#fde68a'}`, borderRadius: 2 }}>
                                <Grid container spacing={1.5}>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Status</Typography><Chip label={selectedRow.kompensasiDiberikan ? 'Sudah Diberikan' : 'Belum Diberikan'} size="small" color={selectedRow.kompensasiDiberikan ? 'success' : 'warning'} sx={{ mt: 0.5, height: 24, fontWeight: 600, borderRadius: 999 }} /></Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Pemberi Kompensasi</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedRow.namaKompensator || '-'}</Typography><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>ID: {selectedRow.useridKompensator || '-'}</Typography></Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Jenis</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedRow.jenisKompensasi || '-'}</Typography></Grid>
                                    <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Jumlah</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{selectedRow.jumlahKompensasi || 0}</Typography></Grid>
                                    <Grid size={12}><Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Catatan</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedRow.catatanKompensasi || '-'}</Typography></Grid>
                                    {selectedRow.fotoKompensasi && (selectedRow.fotoKompensasi.startsWith('http') || selectedRow.fotoKompensasi.startsWith('data:')) && (
                                        <Grid size={12}>
                                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>Foto Dokumentasi</Typography>
                                            <Box component="img" src={selectedRow.fotoKompensasi} alt="Kompensasi" onClick={() => setImagePreview(selectedRow.fotoKompensasi)} sx={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.9 } }} onError={(e) => { e.target.style.display = 'none'; }} />
                                        </Grid>
                                    )}
                                </Grid>
                            </Paper>
                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#8b5cf6', mb: 1, mt: 3 }}><Upload size={16} /> Dokumentasi Pengiriman</Typography>
                            <Grid container spacing={1.5}>
                                {[
                                    { label: 'Foto Surat Jalan', key: 'fotoSuratJalan' },
                                    { label: 'Foto Invoice', key: 'fotoInvoice' },
                                    { label: 'Foto Bukti Pembayaran', key: 'fotoBuktiPembayaran' },
                                    { label: 'Foto Barang Diantar', key: 'fotoBarangPODiantar' },
                                ].map(item => selectedRow[item.key] && (selectedRow[item.key].startsWith('http') || selectedRow[item.key].startsWith('data:')) && (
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
                    {!isViewer && (<Button onClick={() => { setDetailOpen(false); openEditDialog(selectedRow); }} sx={{ borderRadius: 999, color: '#f59e0b' }}>Edit</Button>)}
                    <Button variant="contained" onClick={() => setDetailOpen(false)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999 }}>Tutup</Button>
                </DialogActions>
            </Dialog>

            {/* COLUMN TOGGLE */}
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
