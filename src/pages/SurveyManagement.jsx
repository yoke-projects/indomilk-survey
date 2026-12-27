import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    Box, Typography, Button, TextField, Paper, IconButton, Checkbox,
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
    Chip, CircularProgress, Alert, Grid, InputAdornment, Dialog,
    DialogTitle, DialogContent, DialogActions,
    LinearProgress, Tooltip, Pagination, Collapse, Select, MenuItem, FormControl, Popover
} from '@mui/material';
import {
    Upload, Download, Trash2, Eye, ClipboardList,
    CloudUpload, X, Check, Info, ChevronLeft, ChevronRight,
    Filter, RotateCcw, ChevronDown, ChevronUp,
    Columns3, Search as SearchIcon, BarChart3, TrendingUp, CheckCircle, XCircle, Clock,
    Plus, Save, Camera, Award, Building2, MapPin, FileText, CreditCard,
    Gauge, Sticker, Flag, LayoutGrid, Grid3x3, User, Edit, School
} from 'lucide-react';
import { ref, onValue, push, set, remove, update } from 'firebase/database';
import { db } from '../firebase';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';
import {
    SURVEY_COLUMNS, IMAGE_TO_LINK_MAPPING, calculateGrade, calculateTotalSkor,
    buildExcelMapping, normalizeHeader, PHOTO_FIELDS, KATEGORI_OPTIONS
} from '../utils/surveyColumns';

const ROWS_PER_PAGE = 25;
const STORAGE_KEY = 'indomilk_survei_visible_columns';
const ALL_SURVEY_KEYS = SURVEY_COLUMNS.map(c => c.key);

// ===== FIX: Tambah field kategori =====
const EMPTY_FILTER = {
    namaSekolah: '', kantinName: '', area: '', namaPersonil: '', kategori: ''
};

const getCurrentUser = () => {
    try {
        const saved = localStorage.getItem('indomilk_current_user');
        return saved ? JSON.parse(saved) : null;
    } catch { return null; }
};

// ===== HELPER LOKAL TANGGAL =====
const pad2 = (n) => String(n).padStart(2, '0');
const formatDMY = (date) => `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
const getNamaBulan = (date) => ['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'][date.getMonth()];

// ===== HELPER: Status Tertarik =====
const isTertarik = (value) => {
    if (!value) return false;
    const v = String(value).toLowerCase().trim();
    return ['ya', 'tertarik', 'iya', 'yes', 'y', 'setuju', 'mau'].includes(v);
};
const isTidakTertarik = (value) => {
    if (!value) return false;
    const v = String(value).toLowerCase().trim();
    return ['tidak', 'no', 'n', 'tidak tertarik'].includes(v);
};
const isReschedule = (value) => {
    if (!value) return false;
    const v = String(value).toLowerCase().trim();
    return ['reschedule', 'nanti', 'tunda', 'pending'].includes(v);
};
const getTertarikColor = (value) => {
    if (isTertarik(value)) return 'success';
    if (isTidakTertarik(value)) return 'error';
    if (isReschedule(value)) return 'warning';
    return 'default';
};
const getGradeColor = (grade) => {
    if (grade === 'A') return 'success';
    if (grade === 'B') return 'warning';
    if (grade === 'C') return 'error';
    return 'default';
};

// ===== KONFIGURASI FORM =====
const ADD_SECTIONS = [
    {
        title: 'Informasi Umum', icon: User, color: '#64748b',
        fields: [
            { key: 'tanggal', label: 'Tanggal', span: 4, disabled: true },
            { key: 'bulan', label: 'Bulan', span: 4, disabled: true },
            { key: 'tahun', label: 'Tahun', span: 4, disabled: true },
            { key: 'userid', label: 'User ID', span: 4, disabled: true },
            { key: 'namaPersonil', label: 'Nama Personil', span: 4, disabled: true },
            { key: 'role', label: 'Role', span: 4, disabled: true },
            { key: 'area', label: 'Area', span: 12 },
        ]
    },
    {
        title: 'Kategori & Identitas Sekolah', icon: School, color: '#3b82f6',
        fields: [
            { key: 'kategori', label: 'Kategori Sekolah *', span: 6, type: 'select', options: KATEGORI_OPTIONS, required: true },
            { key: 'namaSekolah', label: 'Nama Sekolah *', span: 6, required: true },
            { key: 'kantinName', label: 'Nama Kantin *', span: 6, required: true },
            { key: 'alamatLengkap', label: 'Alamat Lengkap Sekolah', span: 12, type: 'textarea' },
            { key: 'kecamatan', label: 'Kecamatan', span: 6 },
            { key: 'kelurahan', label: 'Kelurahan', span: 6 },
        ]
    },
    {
        title: 'Kontak & Lokasi', icon: MapPin, color: '#0ea5e9',
        fields: [
            { key: 'bertemuDengan', label: 'Bertemu Dengan', span: 6 },
            { key: 'sebagai', label: 'Sebagai', span: 6 },
            { key: 'noTlp', label: 'No TLP / WA', span: 6 },
            { key: 'pemilikTinggal', label: 'Pemilik Tinggal di Sekitar Sekolah?', span: 6, type: 'select', options: ['Ya', 'Tidak'] },
            { key: 'tagLokasi', label: 'Tag Lokasi (latitude, longitude)', span: 12, placeholder: '-6.9175, 107.6191' },
        ]
    },
    {
        title: 'Program & Perizinan', icon: FileText, color: '#10b981',
        fields: [
            { key: 'tertarik', label: 'Tertarik Mengikuti Program? *', span: 6, type: 'select', options: ['Ya', 'Tidak', 'Reschedule'], required: true },
            { key: 'alasanTidakTertarik', label: 'Alasan Tidak Tertarik', span: 6 },
            { key: 'surveyProfile', label: 'Survey Profile Kantin & Perizinan', span: 12, type: 'textarea' },
            { key: 'pemberiIzinBranding', label: 'Pemberi Izin Branding (Banner/Taplak/Stiker)', span: 12, type: 'textarea' },
            { key: 'skemaKompensasi', label: 'Skema Kompensasi Branding', span: 12, type: 'textarea' },
        ]
    },
    {
        title: 'Data Rekening', icon: CreditCard, color: '#f59e0b',
        fields: [
            { key: 'noRekening', label: 'No Rekening Kantin', span: 6 },
            { key: 'namaBank', label: 'Nama Bank', span: 6 },
            { key: 'rekeningAtasNama', label: 'Rekening Atas Nama', span: 12 },
        ]
    },
    {
        title: 'Penilaian & Insight', icon: Gauge, color: '#8b5cf6',
        fields: [
            { key: 'jarakHomebase', label: 'Jarak Homebase ke Sekolah', span: 6 },
            { key: 'dukunganSekolah', label: 'Dukungan / Kooperasi Pihak Sekolah', span: 6 },
            { key: 'komitmenPedagang', label: 'Komitmen Pedagang & Target Order', span: 6 },
            { key: 'potensiTraffic', label: 'Potensi Traffic Siswa', span: 6 },
            { key: 'programMBG', label: 'Sasaran Program MBG?', span: 6, type: 'select', options: ['Ya', 'Tidak', 'Belum Tahu'] },
            { key: 'potensiDayaBeli', label: 'Potensi Daya Beli Kantin', span: 6 },
            { key: 'kesiapanChiller', label: 'Kesiapan Chiller', span: 6 },
            { key: 'riwayatProgram', label: 'Riwayat Program / Retensi', span: 6 },
            { key: 'kesiapanChillerDetail', label: 'Kesiapan Chiller (3 Indikator)', span: 12, type: 'textarea' },
            { key: 'insightKhusus', label: 'Insight Khusus', span: 12, type: 'textarea' },
        ]
    },
    {
        title: 'Branding - Stiker Chiller', icon: Sticker, color: '#ec4899',
        fields: [
            { key: 'bisaStikerChiller', label: 'Bisa Pasang Stiker Chiller?', span: 6, type: 'select', options: ['BISA', 'TIDAK BISA'] },
            { key: 'alasanTidakStiker', label: 'Alasan Tidak Bisa Pasang', span: 6 },
        ]
    },
    {
        title: 'Branding - Banner Kantin', icon: Flag, color: '#f97316',
        fields: [
            { key: 'bisaBanner', label: 'Bisa Pasang Banner?', span: 6, type: 'select', options: ['BISA', 'TIDAK BISA'] },
            { key: 'posisiBanner', label: 'Posisi Pasang Banner', span: 6 },
            { key: 'ukuranBanner', label: 'Ukuran Banner', span: 6 },
            { key: 'alasanTidakBanner', label: 'Alasan Tidak Bisa Pasang', span: 6 },
        ]
    },
    {
        title: 'Branding - Taplak Meja', icon: LayoutGrid, color: '#14b8a6',
        fields: [
            { key: 'ketersediaanMeja', label: 'Ketersediaan Meja Kantin', span: 6 },
            { key: 'bisaTaplak', label: 'Bisa Pasang Taplak?', span: 6, type: 'select', options: ['BISA', 'TIDAK BISA'] },
            { key: 'jumlahTaplak', label: 'Jumlah Taplak Diperlukan', span: 4, type: 'number' },
            { key: 'ukuranTaplak', label: 'Ukuran Taplak', span: 4 },
            { key: 'alasanTidakTaplak', label: 'Alasan Tidak Bisa Pasang', span: 4 },
        ]
    },
    {
        title: 'Branding - Floor Mat', icon: Grid3x3, color: '#6366f1',
        fields: [
            { key: 'bisaFloorMat', label: 'Bisa Pasang Floor Mat?', span: 6, type: 'select', options: ['BISA', 'TIDAK BISA'] },
            { key: 'alasanTidakFloorMat', label: 'Alasan Tidak Bisa Pasang', span: 6 },
        ]
    },
];

const SKOR_FIELDS = [
    { key: 'skorJarak', label: 'Skor Jarak Homebase' },
    { key: 'skorDukungan', label: 'Skor Dukungan Sekolah' },
    { key: 'skorKomitmen', label: 'Skor Komitmen Pedagang' },
    { key: 'skorTraffic', label: 'Skor Potensi Traffic' },
    { key: 'skorMBG', label: 'Skor Program MBG' },
    { key: 'skorDayaBeli', label: 'Skor Potensi Daya Beli' },
    { key: 'skorChiller', label: 'Skor Kesiapan Chiller' },
    { key: 'skorRiwayat', label: 'Skor Riwayat Program' },
];

const ADD_PHOTO_FIELDS = [
    { linkKey: 'linkAbsenSurvey', imgKey: 'imgAbsenSurvey', label: 'Foto Absen Survey' },
    { linkKey: 'linkFotoKantin', imgKey: 'imgFotoKantin', label: 'Foto Kantin' },
    { linkKey: 'linkFotoStiker', imgKey: 'imgFotoStiker', label: 'Foto Posisi Stiker Chiller' },
    { linkKey: 'linkFotoBanner', imgKey: 'imgFotoBanner', label: 'Foto Posisi Banner' },
    { linkKey: 'linkFotoTaplak', imgKey: 'imgFotoTaplak', label: 'Foto Posisi Taplak Meja' },
    { linkKey: 'linkFotoFloorMat', imgKey: 'imgFotoFloorMat', label: 'Foto Posisi Floor Mat' },
];

const getEmptySurveyForm = (user) => {
    const now = new Date();
    return {
        tanggal: formatDMY(now), bulan: getNamaBulan(now), tahun: String(now.getFullYear()),
        userid: user?.userid || '', namaPersonil: user?.nama || '', role: user?.role || '', area: user?.area || '',
        kategori: '',
        namaSekolah: '', kantinName: '', alamatLengkap: '', kecamatan: '', kelurahan: '',
        bertemuDengan: '', sebagai: '', noTlp: '', pemilikTinggal: '', tagLokasi: '',
        tertarik: '', alasanTidakTertarik: '', surveyProfile: '', pemberiIzinBranding: '', skemaKompensasi: '',
        noRekening: '', namaBank: '', rekeningAtasNama: '',
        jarakHomebase: '', dukunganSekolah: '', komitmenPedagang: '', potensiTraffic: '', programMBG: '',
        potensiDayaBeli: '', kesiapanChiller: '', riwayatProgram: '', kesiapanChillerDetail: '', insightKhusus: '',
        bisaStikerChiller: '', fotoPosisiStiker: '', alasanTidakStiker: '',
        bisaBanner: '', posisiBanner: '', fotoPosisiBanner: '', ukuranBanner: '', alasanTidakBanner: '',
        ketersediaanMeja: '', bisaTaplak: '', jumlahTaplak: '', ukuranTaplak: '', fotoPosisiTaplak: '', alasanTidakTaplak: '',
        bisaFloorMat: '', fotoPosisiFloorMat: '', alasanTidakFloorMat: '',
        skorJarak: '', skorDukungan: '', skorKomitmen: '', skorTraffic: '', skorMBG: '', skorDayaBeli: '', skorChiller: '', skorRiwayat: '',
        totalSkor: 0, gradeSekolah: '-',
        linkAbsenSurvey: '', imgAbsenSurvey: '',
        linkFotoKantin: '', imgFotoKantin: '',
        linkFotoStiker: '', imgFotoStiker: '',
        linkFotoBanner: '', imgFotoBanner: '',
        linkFotoTaplak: '', imgFotoTaplak: '',
        linkFotoFloorMat: '', imgFotoFloorMat: '',
    };
};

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

export default function SurveiManagement() {
    const currentUser = useMemo(() => getCurrentUser(), []);
    const normalizedRole = String(currentUser?.role || '').trim().toLowerCase();
    const isViewer = normalizedRole === 'viewer';
    const canEdit = ['admin', 'editor', 'edittor'].includes(normalizedRole);

    const [surveiData, setSurveiData] = useState([]);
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
    const [visibleKeys, setVisibleKeys] = useState(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) { const parsed = JSON.parse(saved); if (Array.isArray(parsed)) return ALL_SURVEY_KEYS.filter(k => parsed.includes(k)); }
        } catch { /* ignore */ }
        return ALL_SURVEY_KEYS.slice(0, 20);
    });
    const [columnAnchor, setColumnAnchor] = useState(null);
    const [columnSearch, setColumnSearch] = useState('');
    const columnOpen = Boolean(columnAnchor);

    // ===== STATE ADD SURVEI =====
    const [addDialogOpen, setAddDialogOpen] = useState(false);
    const [addLoading, setAddLoading] = useState(false);
    const [addError, setAddError] = useState('');
    const [addForm, setAddForm] = useState(() => getEmptySurveyForm(getCurrentUser()));

    // ===== STATE EDIT SURVEI =====
    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [editLoading, setEditLoading] = useState(false);
    const [editError, setEditError] = useState('');
    const [editId, setEditId] = useState('');
    const [editForm, setEditForm] = useState(() => getEmptySurveyForm(getCurrentUser()));

    useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(visibleKeys)); } catch { /* ignore */ } }, [visibleKeys]);

    const visibleColumns = useMemo(() => SURVEY_COLUMNS.filter(c => visibleKeys.includes(c.key)), [visibleKeys]);
    const toggleColumn = (key) => setVisibleKeys(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
    const selectAllColumns = () => setVisibleKeys([...ALL_SURVEY_KEYS]);
    const clearAllColumns = () => setVisibleKeys([]);
    const closeColumnPopover = () => { setColumnAnchor(null); setColumnSearch(''); };

    const filteredColumnList = useMemo(() => {
        if (!columnSearch) return SURVEY_COLUMNS;
        const q = columnSearch.toLowerCase();
        return SURVEY_COLUMNS.filter(c => c.label.toLowerCase().includes(q) || c.excel.toLowerCase().includes(q));
    }, [columnSearch]);

    // ===== LOAD DATA =====
    useEffect(() => {
        const surveiRef = ref(db, 'survei_data');
        const unsubscribe = onValue(surveiRef, (snapshot) => {
            const data = snapshot.val();
            if (data) {
                const arr = Object.keys(data).map((key) => ({ id: key, ...data[key] }));
                arr.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
                setSurveiData(arr);
            } else { setSurveiData([]); }
            setLoading(false);
        }, (err) => { console.error(err); setError('Gagal memuat data survei.'); setLoading(false); });
        return () => unsubscribe();
    }, []);

    // ===== FILTER (5 FIELD) =====
    const handleFilterChange = useCallback((field, value) => { setFilterDraft(prev => ({ ...prev, [field]: value })); }, []);
    const handleApplyFilter = useCallback(() => { setActiveFilter({ ...filterDraft }); setPage(1); toast.success('✅ Filter diterapkan!'); }, [filterDraft]);
    const handleResetFilter = useCallback(() => { setFilterDraft({ ...EMPTY_FILTER }); setActiveFilter({ ...EMPTY_FILTER }); setPage(1); toast('🔄 Filter direset', { icon: '🔄' }); }, []);

    const activeFilterCount = useMemo(() =>
        Object.values(activeFilter).filter(v => v !== '' && v !== null && v !== undefined).length,
    [activeFilter]);

    // ===== FIX: Tambah filter kategori =====
    const filteredSurvei = useMemo(() => {
        return surveiData.filter(s => {
            const f = activeFilter;
            if (f.namaSekolah && !(s.namaSekolah || '').toLowerCase().includes(f.namaSekolah.toLowerCase())) return false;
            if (f.kantinName && !(s.kantinName || '').toLowerCase().includes(f.kantinName.toLowerCase())) return false;
            if (f.area && !(s.area || '').toLowerCase().includes(f.area.toLowerCase())) return false;
            if (f.namaPersonil && !(s.namaPersonil || '').toLowerCase().includes(f.namaPersonil.toLowerCase())) return false;
            // FIX: Filter kategori
            if (f.kategori && s.kategori !== f.kategori) return false;
            return true;
        });
    }, [surveiData, activeFilter]);

    const totalPages = Math.ceil(filteredSurvei.length / ROWS_PER_PAGE) || 1;
    const paginatedSurvei = filteredSurvei.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);

    // ===== STATS (FIX: Hapus Avg Skor) =====
    const stats = useMemo(() => {
        const total = filteredSurvei.length;
        const tertarik = filteredSurvei.filter(s => isTertarik(s.tertarik)).length;
        const tidakTertarik = filteredSurvei.filter(s => isTidakTertarik(s.tertarik)).length;
        const reschedule = filteredSurvei.filter(s => isReschedule(s.tertarik)).length;
        return { total, tertarik, tidakTertarik, reschedule };
    }, [filteredSurvei]);

    // ===== ADD HANDLERS =====
    const openAddDialog = () => {
        if (isViewer) { toast.error('Viewer tidak memiliki akses untuk menambah survei.'); return; }
        setAddForm(getEmptySurveyForm(getCurrentUser()));
        setAddError('');
        setAddDialogOpen(true);
    };

    const handleAddChange = useCallback((field, value) => {
        setAddForm(prev => {
            const updated = { ...prev, [field]: value };
            const imgKey = Object.entries(IMAGE_TO_LINK_MAPPING).find(([, linkKey]) => linkKey === field)?.[0];
            if (imgKey && typeof value === 'string' && (value.startsWith('http') || value.startsWith('data:'))) {
                updated[imgKey] = value;
            }
            if (field.startsWith('skor') && field !== 'skor') {
                updated.totalSkor = calculateTotalSkor(updated);
                updated.gradeSekolah = calculateGrade(updated.totalSkor);
            }
            return updated;
        });
    }, []);

    const handlePhotoUpload = (e, linkKey, imgKey, setFormFn) => {
        const file = e.target.files[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) { toast.error('File harus berupa gambar.'); return; }
        if (file.size > 5 * 1024 * 1024) { toast.error('Ukuran file maksimal 5MB.'); return; }
        const reader = new FileReader();
        reader.onload = (ev) => {
            const url = ev.target.result;
            setFormFn(prev => ({ ...prev, [linkKey]: url, [imgKey]: url }));
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    const handleSaveAdd = async () => {
        setAddError('');
        if (!addForm.namaSekolah || !addForm.kantinName || !addForm.tertarik) {
            setAddError('Nama Sekolah, Nama Kantin, dan Status Tertarik wajib diisi!');
            return;
        }
        setAddLoading(true);
        try {
            const now = new Date();
            const totalSkor = calculateTotalSkor(addForm);
            const payload = {
                ...addForm,
                timestamp: now.toISOString(),
                totalSkor,
                gradeSekolah: calculateGrade(totalSkor),
                namaUploader: currentUser?.nama || '',
                useridUploader: currentUser?.userid || '',
                createdAt: now.toISOString(),
            };
            await set(push(ref(db, 'survei_data')), payload);
            toast.success(`✅ Survei "${addForm.namaSekolah}" berhasil ditambahkan!`);
            setAddDialogOpen(false);
            setAddForm(getEmptySurveyForm(getCurrentUser()));
        } catch (err) {
            setAddError('Gagal menyimpan: ' + err.message);
        } finally {
            setAddLoading(false);
        }
    };

    // ===== EDIT HANDLERS =====
    const openEditDialog = (row) => {
        if (!canEdit) { toast.error('Hanya Admin/Editor yang bisa mengedit.'); return; }
        setEditId(row.id);
        setEditForm({ ...getEmptySurveyForm(currentUser), ...row });
        setEditError('');
        setEditDialogOpen(true);
    };

    const handleEditChange = useCallback((field, value) => {
        setEditForm(prev => {
            const updated = { ...prev, [field]: value };
            const imgKey = Object.entries(IMAGE_TO_LINK_MAPPING).find(([, linkKey]) => linkKey === field)?.[0];
            if (imgKey && typeof value === 'string' && (value.startsWith('http') || value.startsWith('data:'))) {
                updated[imgKey] = value;
            }
            if (field.startsWith('skor') && field !== 'skor') {
                updated.totalSkor = calculateTotalSkor(updated);
                updated.gradeSekolah = calculateGrade(updated.totalSkor);
            }
            return updated;
        });
    }, []);

    const handleSaveEdit = async () => {
        setEditError('');
        if (!editForm.namaSekolah || !editForm.kantinName || !editForm.tertarik) {
            setEditError('Nama Sekolah, Nama Kantin, dan Status Tertarik wajib diisi!');
            return;
        }
        setEditLoading(true);
        try {
            const totalSkor = calculateTotalSkor(editForm);
            const payload = {
                ...editForm,
                totalSkor,
                gradeSekolah: calculateGrade(totalSkor),
                updatedAt: new Date().toISOString(),
                updatedBy: currentUser?.nama || '',
            };
            await update(ref(db, `survei_data/${editId}`), payload);
            toast.success(`✅ Survei "${editForm.namaSekolah}" berhasil diupdate!`);
            setEditDialogOpen(false);
        } catch (err) {
            setEditError('Gagal mengupdate: ' + err.message);
        } finally {
            setEditLoading(false);
        }
    };

    // ===== DELETE =====
    const handleDelete = async (id, namaSekolah) => {
        if (isViewer) { toast.error('Viewer tidak memiliki akses menghapus.'); return; }
        if (window.confirm(`Yakin ingin menghapus survei "${namaSekolah}"?`)) {
            try {
                await remove(ref(db, `survei_data/${id}`));
                toast.success('🗑️ Data survei berhasil dihapus!');
            } catch { toast.error('Gagal menghapus data.'); }
        }
    };

    // ===== UPLOAD =====
    const handleDownloadTemplate = () => {
        const headers = SURVEY_COLUMNS.map(c => c.excel);
        const ws = XLSX.utils.aoa_to_sheet([headers]);
        ws['!cols'] = SURVEY_COLUMNS.map(c => ({ wch: Math.max(15, c.excel.length + 2) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Template Survei');
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), 'Template_Survei_Indomilk.xlsx');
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
                const mapping = buildExcelMapping();
                const mappedData = jsonData.map((row) => {
                    const mapped = {};
                    Object.keys(row).forEach(header => {
                        const key = mapping[normalizeHeader(header)];
                        if (key) mapped[key] = row[header];
                    });
                    Object.entries(IMAGE_TO_LINK_MAPPING).forEach(([imgKey, linkKey]) => {
                        if (mapped[linkKey] && typeof mapped[linkKey] === 'string' && mapped[linkKey].startsWith('http')) {
                            mapped[imgKey] = mapped[linkKey];
                        }
                    });
                    if (!mapped.totalSkor) mapped.totalSkor = calculateTotalSkor(mapped);
                    if (!mapped.gradeSekolah) mapped.gradeSekolah = calculateGrade(mapped.totalSkor);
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
            const surveiRef = ref(db, 'survei_data');
            for (let i = 0; i < previewData.length; i++) {
                const dataWithUser = {
                    ...previewData[i],
                    namaUploader: user?.nama || '',
                    useridUploader: user?.userid || '',
                    createdAt: new Date().toISOString(),
                };
                await set(push(surveiRef), dataWithUser);
                setUploadProgress(Math.round(((i + 1) / previewData.length) * 100));
            }
            toast.success(`✅ ${previewData.length} data survei berhasil disimpan!`);
            setUploadDialogOpen(false); setPreviewData([]); setPage(1);
        } catch (err) { setUploadError('Gagal menyimpan: ' + err.message); }
        finally { setUploading(false); }
    };

    // ===== EXPORT =====
    const handleExport = () => {
        if (filteredSurvei.length === 0) { toast.error('Tidak ada data untuk di-export.'); return; }
        const exportData = filteredSurvei.map(s => {
            const row = {};
            SURVEY_COLUMNS.forEach(col => { row[col.excel] = s[col.key] ?? ''; });
            return row;
        });
        const ws = XLSX.utils.json_to_sheet(exportData);
        ws['!cols'] = SURVEY_COLUMNS.map(c => ({ wch: Math.max(15, c.excel.length + 2) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Data Survei');
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), `Data_Survei_${new Date().toISOString().split('T')[0]}.xlsx`);
        toast.success(`✅ Berhasil export ${filteredSurvei.length} data survei!`);
    };

    // ===== RENDER HELPERS =====
    const renderCellValue = (col, value) => {
        if (value === null || value === undefined || value === '') return <span style={{ color: '#cbd5e1', fontSize: '0.75rem' }}>-</span>;
        if ((col.type === 'image' || col.type === 'url') && typeof value === 'string' && (value.startsWith('http') || value.startsWith('data:'))) {
            return (
                <Box component="img" src={value} alt={col.label} onClick={() => setImagePreview(value)}
                    sx={{ width: 40, height: 40, objectFit: 'cover', borderRadius: '6px', cursor: 'pointer', border: '1px solid #e5e7eb', '&:hover': { opacity: 0.8, transform: 'scale(1.15)' }, transition: 'all 0.2s', display: 'block' }}
                    onError={(e) => { e.target.style.display = 'none'; }} />
            );
        }
        if (col.type === 'grade') {
            return <Chip label={value} size="small" color={getGradeColor(value)} sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999 }} />;
        }
        if (col.key === 'tertarik') {
            return <Chip label={value} size="small" color={getTertarikColor(value)} sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999 }} />;
        }
        if (col.key === 'kategori') {
            const colorMap = { 'Prioritas': '#4EC1A2', 'Others': '#A3B8AF', 'Canceled': '#B86848' };
            return <Chip label={value} size="small" sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999, bgcolor: `${colorMap[value] || '#6b7280'}15`, color: colorMap[value] || '#6b7280', border: `1px solid ${colorMap[value] || '#6b7280'}40` }} />;
        }
        if (col.type === 'number') {
            const num = Number(value);
            return <span style={{ fontSize: '0.75rem', fontWeight: num > 0 ? 600 : 400, color: num > 0 ? '#374151' : '#9ca3af' }}>{num.toLocaleString('en-US')}</span>;
        }
        if (col.type === 'date' || col.type === 'datetime') {
            return <span style={{ fontSize: '0.75rem' }}>{value}</span>;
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
        if (col.key === 'kategori') return 90;
        return 100;
    };

    const fieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 999, bgcolor: 'background.paper' } };
    const formFieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 2 } };

    // ===== RENDER FORM FIELD =====
    const renderFormField = (f, form, onFormChange) => {
        const value = form[f.key] ?? '';
        const label = f.label;
        if (f.type === 'select') {
            return (
                <FormControl fullWidth size="small" sx={formFieldStyle}>
                    <Select value={value} onChange={(e) => onFormChange(f.key, e.target.value)} displayEmpty
                        sx={{ borderRadius: 2, bgcolor: f.disabled ? '#f3f4f6' : 'white' }}>
                        <MenuItem value="" disabled>-- Pilih {label.replace(' *', '')} --</MenuItem>
                        {f.options.map(opt => <MenuItem key={opt} value={opt}>{opt}</MenuItem>)}
                    </Select>
                </FormControl>
            );
        }
        if (f.type === 'number') {
            return (
                <TextField fullWidth size="small" type="number" label={label} value={value}
                    onChange={(e) => onFormChange(f.key, e.target.value)}
                    inputProps={{ min: 0 }} sx={formFieldStyle} />
            );
        }
        if (f.type === 'textarea') {
            return (
                <TextField fullWidth size="small" label={label} value={value}
                    onChange={(e) => onFormChange(f.key, e.target.value)}
                    multiline rows={2} sx={formFieldStyle} />
            );
        }
        return (
            <TextField fullWidth size="small" label={label} value={value}
                onChange={(e) => onFormChange(f.key, e.target.value)}
                placeholder={f.placeholder || ''} disabled={f.disabled}
                sx={{ ...formFieldStyle, ...(f.disabled ? { '& .MuiInputBase-input.Mui-disabled': { color: '#1A1A1A !important', WebkitTextFillColor: '#1A1A1A !important', opacity: 1, fontWeight: 500 } } : {}) }} />
        );
    };

    // ===== RENDER PHOTO FIELD =====
    const renderPhotoField = (pf, form, onFormChange, onPhotoUpload) => (
        <Grid size={{ xs: 12, sm: 6 }} key={pf.linkKey}>
            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>{pf.label}</Typography>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                <Button variant="outlined" size="small" component="label" startIcon={<Camera size={15} />}
                    sx={{ borderRadius: 2, borderColor: '#d1d5db', flexShrink: 0 }}>
                    Upload
                    <input type="file" hidden accept="image/*" onChange={(e) => onPhotoUpload(e, pf.linkKey, pf.imgKey)} />
                </Button>
                <TextField fullWidth size="small" placeholder="atau paste URL https://..." value={form[pf.linkKey] || ''}
                    onChange={(e) => onFormChange(pf.linkKey, e.target.value)} sx={formFieldStyle} />
                {form[pf.imgKey] && (
                    <>
                        <Box component="img" src={form[pf.imgKey]} alt={pf.label} onClick={() => setImagePreview(form[pf.imgKey])}
                            sx={{ width: 50, height: 50, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', flexShrink: 0 }}
                            onError={(e) => { e.target.style.display = 'none'; }} />
                        <Button size="small" onClick={() => onFormChange(pf.linkKey, '')} sx={{ color: '#ef4444', minWidth: 'auto' }}><X size={14} /></Button>
                    </>
                )}
            </Box>
        </Grid>
    );

    // ===== RENDER FORM SECTION =====
    const renderFormSection = (form, onFormChange, onPhotoUpload, error, loading, onSave, onCancel, title) => (
        <>
            <DialogTitle sx={{ bgcolor: '#10b981', color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Plus size={20} /> {title}</Box>
                <IconButton size="small" onClick={onCancel} sx={{ color: 'white' }}><X size={20} /></IconButton>
            </DialogTitle>
            <DialogContent dividers sx={{ maxHeight: 620, overflow: 'auto' }}>
                {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
                {ADD_SECTIONS.map((section) => {
                    const SectionIcon = section.icon;
                    return (
                        <Box key={section.title} sx={{ mb: 3 }}>
                            <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: section.color, mb: 1.5, display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                <SectionIcon size={16} /> {section.title}
                            </Typography>
                            <Grid container spacing={1.5}>
                                {section.fields.map(f => (
                                    <Grid size={{ xs: 12, sm: f.span >= 12 ? 12 : f.span >= 6 ? 6 : f.span }} key={f.key}>
                                        {renderFormField(f, form, onFormChange)}
                                    </Grid>
                                ))}
                            </Grid>
                        </Box>
                    );
                })}
                <Box sx={{ mb: 3 }}>
                    <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#0d9488', mb: 1.5, display: 'flex', alignItems: 'center', gap: 0.75 }}>
                        <Award size={16} /> Skor Penilaian (0-10)
                    </Typography>
                    <Grid container spacing={1.5}>
                        {SKOR_FIELDS.map(sf => (
                            <Grid size={{ xs: 6, sm: 3 }} key={sf.key}>
                                <TextField fullWidth size="small" type="number" label={sf.label} value={form[sf.key]}
                                    onChange={(e) => onFormChange(sf.key, e.target.value)}
                                    inputProps={{ min: 0, max: 10 }} sx={formFieldStyle} />
                            </Grid>
                        ))}
                    </Grid>
                    <Paper sx={{ p: 2, bgcolor: '#f0fdfa', borderRadius: 2, border: '2px solid #99f6e4', mt: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <TrendingUp size={20} color="#0d9488" />
                            <Typography sx={{ fontSize: '0.9rem', fontWeight: 700, color: '#134e4a' }}>TOTAL SKOR:</Typography>
                            <Typography sx={{ fontSize: '1.4rem', fontWeight: 800, color: '#0d9488' }}>{form.totalSkor || 0}</Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#134e4a' }}>Grade:</Typography>
                            <Chip label={form.gradeSekolah || '-'} size="small" color={getGradeColor(form.gradeSekolah)}
                                sx={{ height: 28, fontWeight: 700, fontSize: '0.85rem', borderRadius: 999 }} />
                        </Box>
                    </Paper>
                </Box>
                <Box sx={{ mb: 1 }}>
                    <Typography component="div" sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#8b5cf6', mb: 1.5, display: 'flex', alignItems: 'center', gap: 0.75 }}>
                        <Camera size={16} /> Foto Dokumentasi
                    </Typography>
                    <Alert severity="info" sx={{ mb: 1.5, fontSize: '0.75rem' }}>
                        Upload foto atau paste URL. Foto akan otomatis tersimpan di kolom LINK & IMG.
                    </Alert>
                    <Grid container spacing={1.5}>
                        {ADD_PHOTO_FIELDS.map(pf => renderPhotoField(pf, form, onFormChange, onPhotoUpload))}
                    </Grid>
                </Box>
            </DialogContent>
            <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                <Button onClick={onCancel} disabled={loading} sx={{ borderRadius: 999, color: '#6b7280' }}>Batal</Button>
                <Button variant="contained" onClick={onSave} disabled={loading}
                    startIcon={loading ? <CircularProgress size={16} /> : <Save size={16} />}
                    sx={{ bgcolor: '#10b981', '&:hover': { bgcolor: '#059669' }, borderRadius: 999, px: 2.5 }}>
                    {loading ? 'Menyimpan...' : 'Simpan Survei'}
                </Button>
            </DialogActions>
        </>
    );

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <Box sx={{ textAlign: 'center' }}>
                    <CircularProgress size={40} sx={{ color: '#3b82f6' }} />
                    <Typography sx={{ mt: 2, color: '#6b7280', fontSize: '0.85rem' }}>Memuat data survei...</Typography>
                </Box>
            </Box>
        );
    }

    return (
        <Box sx={{ width: '100%', maxWidth: '100%' }}>
            <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontSize: '0.78rem', color: '#6b7280' }}>Home &gt; <span style={{ color: '#111827', fontWeight: 500 }}>Manage Survei</span></Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2.5, flexWrap: 'wrap', gap: 1.5 }}>
                <Box>
                    <Typography variant="h4" sx={{ color: '#111827', display: 'flex', alignItems: 'center', gap: 1 }}>
                        <ClipboardList size={28} color="#3b82f6" /> Manage Survei
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#6b7280', mt: 0.5 }}>
                        Data survei kantin sekolah ({SURVEY_COLUMNS.length} kolom)
                    </Typography>
                    {isViewer && (
                        <Chip icon={<X size={12} />} label="Mode Viewer (Read-Only)" size="small"
                            sx={{ mt: 0.5, height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999, bgcolor: '#fef3c7', color: '#92400e' }} />
                    )}
                </Box>
            </Box>

            {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

            <Paper sx={{ p: 3, mb: 2, bgcolor: 'white', borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                    {!isViewer && (
                        <Button variant="contained" size="small" startIcon={<Plus size={16} />} onClick={openAddDialog}
                            sx={{ bgcolor: '#10b981', '&:hover': { bgcolor: '#059669' }, borderRadius: 999, px: 2 }}>
                            Tambah Survei
                        </Button>
                    )}
                    <Button variant="outlined" size="small" startIcon={<Download size={15} />} onClick={handleDownloadTemplate} sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>Template</Button>
                    <Button variant="outlined" size="small" startIcon={<Download size={15} />} onClick={handleExport} disabled={filteredSurvei.length === 0} sx={{ borderColor: '#10b981', color: '#10b981', bgcolor: 'rgba(16,185,129,0.04)', '&:hover': { bgcolor: 'rgba(16,185,129,0.08)' }, borderRadius: 999, px: 2 }}>Export</Button>
                    <Button variant="contained" size="small" startIcon={<Upload size={16} />} onClick={() => setUploadDialogOpen(true)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2 }}>Upload Excel</Button>
                    <Button variant="outlined" size="small" startIcon={<Columns3 size={15} />} endIcon={<ChevronDown size={14} />} onClick={(e) => setColumnAnchor(e.currentTarget)} sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>Kolom ({visibleKeys.length}/{SURVEY_COLUMNS.length})</Button>
                </Box>

                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5, alignItems: 'center' }}>
                    <PillButton icon={Filter} label="Filter" badge={activeFilterCount} color="primary" onClick={() => setFilterOpen(!filterOpen)} endIcon={filterOpen ? ChevronUp : ChevronDown} />
                </Box>

                {activeFilterCount > 0 && (
                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mb: 1.5 }}>
                        {Object.entries(activeFilter).map(([key, value]) => {
                            if (!value) return null;
                            const labelMap = { namaSekolah: 'Sekolah', kantinName: 'Kantin', area: 'Area', namaPersonil: 'Personil', kategori: 'Kategori' };
                            return <Chip key={key} label={`${labelMap[key] || key}: ${value}`} size="small" onDelete={() => handleFilterChange(key, '')} sx={{ bgcolor: 'rgba(59,130,246,0.08)', color: '#3b82f6', fontWeight: 500, fontSize: '0.72rem', height: 26, borderRadius: 999, border: '1px solid rgba(59,130,246,0.2)' }} />;
                        })}
                    </Box>
                )}

                <Collapse in={filterOpen}>
                    <Box sx={{ pt: 2, borderTop: '1px solid', borderColor: 'divider', mt: 1 }}>
                        {/* ===== FIX: 5 Filter Berderet ke Kanan ===== */}
                        <Grid container spacing={1.5}>
                            <Grid size={{ xs: 12, sm: 6, md: 2.4 }}><TextField fullWidth size="small" placeholder="Nama Sekolah" value={filterDraft.namaSekolah} onChange={(e) => handleFilterChange('namaSekolah', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 2.4 }}><TextField fullWidth size="small" placeholder="Nama Kantin" value={filterDraft.kantinName} onChange={(e) => handleFilterChange('kantinName', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 2.4 }}><TextField fullWidth size="small" placeholder="Area" value={filterDraft.area} onChange={(e) => handleFilterChange('area', e.target.value)} sx={fieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 2.4 }}><TextField fullWidth size="small" placeholder="Nama Personil" value={filterDraft.namaPersonil} onChange={(e) => handleFilterChange('namaPersonil', e.target.value)} sx={fieldStyle} /></Grid>
                            {/* ===== FIX: Filter Kategori ===== */}
                            <Grid size={{ xs: 12, sm: 6, md: 2.4 }}>
                                <FormControl fullWidth size="small">
                                    <Select value={filterDraft.kategori} onChange={(e) => handleFilterChange('kategori', e.target.value)} displayEmpty sx={{ fontSize: '0.82rem', borderRadius: 999 }}>
                                        <MenuItem value="" disabled>Kategori</MenuItem>
                                        {KATEGORI_OPTIONS.map(opt => <MenuItem key={opt} value={opt}>{opt}</MenuItem>)}
                                    </Select>
                                </FormControl>
                            </Grid>
                            <Grid size={12}><Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', pt: 1 }}><Button variant="outlined" size="small" startIcon={<RotateCcw size={14} />} onClick={handleResetFilter} sx={{ borderColor: '#ef4444', color: '#ef4444', borderRadius: 999 }}>Reset</Button><Button variant="contained" size="small" startIcon={<Check size={14} />} onClick={handleApplyFilter} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2.5 }}>Terapkan Filter</Button></Box></Grid>
                        </Grid>
                    </Box>
                </Collapse>
            </Paper>

            {/* SCORECARDS (FIX: Hapus Avg Skor) */}
            <Grid container spacing={2} sx={{ mb: 2.5 }}>
                {[
                    { label: 'Total Survei', value: stats.total, color: '#3b82f6', icon: ClipboardList },
                    { label: 'Tertarik', value: stats.tertarik, color: '#10b981', icon: CheckCircle },
                    { label: 'Tidak Tertarik', value: stats.tidakTertarik, color: '#ef4444', icon: XCircle },
                    { label: 'Reschedule', value: stats.reschedule, color: '#f59e0b', icon: Clock },
                ].map((card) => {
                    const Icon = card.icon;
                    return (
                        <Grid size={{ xs: 6, sm: 6, md: 3 }} key={card.label}>
                            <Paper sx={{ p: 2, position: 'relative', overflow: 'hidden', width: '100%', height: '100%', border: '1px solid #e5e7eb', borderRadius: 2 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Box sx={{ minWidth: 0, flex: 1 }}>
                                        <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: '#6b7280', mb: 0.5 }}>{card.label}</Typography>
                                        <Typography sx={{ fontSize: '1.5rem', fontWeight: 700, color: card.color, lineHeight: 1, letterSpacing: '-0.02em' }}>{card.value}</Typography>
                                    </Box>
                                    <Box sx={{ width: 44, height: 44, borderRadius: 2, flexShrink: 0, background: `${card.color}10`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon size={22} color={card.color} strokeWidth={2} /></Box>
                                </Box>
                            </Paper>
                        </Grid>
                    );
                })}
            </Grid>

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
                            {paginatedSurvei.length > 0 ? paginatedSurvei.map((s, idx) => (
                                <TableRow key={s.id} hover sx={{ '&:hover': { bgcolor: '#f9fafb' } }}>
                                    <TableCell sx={{ position: 'sticky', left: 0, zIndex: 2, background: 'white', fontWeight: 600, color: '#6b7280', textAlign: 'center' }}>{(page - 1) * ROWS_PER_PAGE + idx + 1}</TableCell>
                                    {visibleColumns.map((col) => (
                                        <TableCell key={col.key}>{renderCellValue(col, s[col.key])}</TableCell>
                                    ))}
                                    <TableCell align="center" sx={{ position: 'sticky', right: 0, zIndex: 2, background: 'white', padding: '6px' }}>
                                        <Tooltip title="Detail"><IconButton size="small" onClick={() => { setSelectedRow(s); setDetailOpen(true); }} sx={{ color: '#3b82f6', padding: '4px' }}><Eye size={16} /></IconButton></Tooltip>
                                        {canEdit && (
                                            <Tooltip title="Edit"><IconButton size="small" onClick={() => openEditDialog(s)} sx={{ color: '#f59e0b', padding: '4px' }}><Edit size={16} /></IconButton></Tooltip>
                                        )}
                                        {!isViewer && (
                                            <Tooltip title="Hapus"><IconButton size="small" onClick={() => handleDelete(s.id, s.namaSekolah)} sx={{ color: '#ef4444', padding: '4px' }}><Trash2 size={16} /></IconButton></Tooltip>
                                        )}
                                    </TableCell>
                                </TableRow>
                            )) : (
                                <TableRow><TableCell colSpan={visibleColumns.length + 2} align="center" sx={{ py: 8, color: '#9ca3af', fontSize: '0.85rem' }}>Tidak ada data survei. Klik "Tambah Survei" atau upload file Excel.</TableCell></TableRow>
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 2.5, py: 1.5, borderTop: '1px solid', borderColor: 'divider', flexWrap: 'wrap', gap: 1 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.78rem' }}>Menampilkan {filteredSurvei.length === 0 ? 0 : (page - 1) * ROWS_PER_PAGE + 1}-{Math.min(page * ROWS_PER_PAGE, filteredSurvei.length)} dari {filteredSurvei.length} data</Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <IconButton size="small" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}><ChevronLeft size={18} /></IconButton>
                        <Pagination count={totalPages} page={page} onChange={(e, v) => setPage(v)} size="small" color="primary" />
                        <IconButton size="small" disabled={page === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}><ChevronRight size={18} /></IconButton>
                    </Box>
                </Box>
            </Paper>

            <Box sx={{ mt: 1.25, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="caption" color="text.secondary">Halaman {page} dari {totalPages}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Info size={13} /> Kolom: {visibleKeys.length}/{SURVEY_COLUMNS.length} | Filter aktif: {activeFilterCount}</Typography>
            </Box>

            {/* ===== DIALOG TAMBAH SURVEI ===== */}
            <Dialog open={addDialogOpen} onClose={() => !addLoading && setAddDialogOpen(false)} maxWidth="md" fullWidth>
                {renderFormSection(addForm, handleAddChange, (e, linkKey, imgKey) => handlePhotoUpload(e, linkKey, imgKey, setAddForm), addError, addLoading, handleSaveAdd, () => setAddDialogOpen(false), 'Tambah Survei Baru')}
            </Dialog>

            {/* ===== DIALOG EDIT SURVEI ===== */}
            <Dialog open={editDialogOpen} onClose={() => !editLoading && setEditDialogOpen(false)} maxWidth="md" fullWidth>
                {renderFormSection(editForm, handleEditChange, (e, linkKey, imgKey) => handlePhotoUpload(e, linkKey, imgKey, setEditForm), editError, editLoading, handleSaveEdit, () => setEditDialogOpen(false), 'Edit Survei')}
            </Dialog>

            {/* UPLOAD DIALOG */}
            <Dialog open={uploadDialogOpen} onClose={() => !uploading && setUploadDialogOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}><CloudUpload size={20} /> Upload Data Survei</DialogTitle>
                <DialogContent dividers>
                    {uploadError && <Alert severity="error" sx={{ mb: 1.5 }}>{uploadError}</Alert>}
                    {!previewData.length && !uploading && (
                        <Box>
                            <Alert severity="info" sx={{ mb: 1.5 }}><strong>Panduan:</strong> Download template ({SURVEY_COLUMNS.length} kolom termasuk Kategori) -&gt; Isi data -&gt; Upload. Total Skor & Grade dihitung otomatis.</Alert>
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
                            <Alert severity="success" sx={{ mb: 1.5 }}><strong>{previewData.length} data</strong> berhasil dibaca. Total Skor & Grade dihitung otomatis.</Alert>
                            <TableContainer sx={{ maxHeight: 250, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
                                <Table size="small" stickyHeader>
                                    <TableHead><TableRow>{['#', 'Tanggal', 'Kategori', 'Sekolah', 'Kantin', 'Area', 'Tertarik', 'Skor', 'Grade'].map(h => <TableCell key={h} sx={{ bgcolor: '#f9fafb', fontWeight: 600 }}>{h}</TableCell>)}</TableRow></TableHead>
                                    <TableBody>{previewData.slice(0, 20).map((row, idx) => (
                                        <TableRow key={idx}>
                                            <TableCell>{idx + 1}</TableCell>
                                            <TableCell>{row.tanggal || '-'}</TableCell>
                                            <TableCell>{row.kategori || '-'}</TableCell>
                                            <TableCell>{row.namaSekolah || '-'}</TableCell>
                                            <TableCell>{row.kantinName || '-'}</TableCell>
                                            <TableCell>{row.area || '-'}</TableCell>
                                            <TableCell><Chip label={row.tertarik || '-'} size="small" color={getTertarikColor(row.tertarik)} sx={{ height: 20, fontSize: '0.65rem' }} /></TableCell>
                                            <TableCell>{row.totalSkor || 0}</TableCell>
                                            <TableCell><Chip label={row.gradeSekolah || '-'} size="small" color={getGradeColor(row.gradeSekolah)} sx={{ height: 20, fontSize: '0.65rem' }} /></TableCell>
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
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><ClipboardList size={20} /> Detail Survei</Box>
                    <IconButton size="small" onClick={() => setDetailOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers sx={{ p: 0, maxHeight: 600, overflow: 'auto' }}>
                    {selectedRow && (
                        <Box sx={{ p: 2 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                                <Typography sx={{ fontWeight: 700, fontSize: '1rem', color: '#111827' }}>{selectedRow.namaSekolah || '-'}</Typography>
                                {selectedRow.kategori && (
                                    <Chip label={selectedRow.kategori} size="small" sx={{ height: 22, fontWeight: 600, bgcolor: '#eff6ff', color: '#1e40af' }} />
                                )}
                            </Box>
                            <Typography sx={{ fontSize: '0.82rem', color: '#6b7280', mb: 2 }}>
                                {selectedRow.kantinName || '-'} | {selectedRow.area || '-'} | Grade: {selectedRow.gradeSekolah || '-'} | Skor: {selectedRow.totalSkor || 0}
                            </Typography>

                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#3b82f6', mb: 1, mt: 2 }}>Informasi Umum</Typography>
                            <Grid container spacing={1.5}>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Tanggal</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedRow.tanggal || '-'}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Bulan / Tahun</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedRow.bulan || '-'} / {selectedRow.tahun || '-'}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>User ID</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedRow.userid || '-'}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Nama Personil</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedRow.namaPersonil || '-'}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Role</Typography><Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>{selectedRow.role || '-'}</Typography></Grid>
                                <Grid size={{ xs: 12, sm: 6 }}><Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>Tertarik</Typography><Chip label={selectedRow.tertarik || '-'} size="small" color={getTertarikColor(selectedRow.tertarik)} sx={{ mt: 0.5, height: 24, fontWeight: 600, borderRadius: 999 }} /></Grid>
                            </Grid>

                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#8b5cf6', mb: 1, mt: 3 }}>📸 Dokumentasi Foto</Typography>
                            <Grid container spacing={1.5}>
                                {PHOTO_FIELDS.map(field => {
                                    const val = selectedRow[field.key];
                                    if (!val || (!val.startsWith('http') && !val.startsWith('data:'))) return null;
                                    return (
                                        <Grid size={{ xs: 12, sm: 6 }} key={field.key}>
                                            <Typography sx={{ fontSize: '0.72rem', color: '#6b7280', mb: 0.5 }}>{field.label}</Typography>
                                            <Box component="img" src={val} alt={field.label} onClick={() => setImagePreview(val)}
                                                sx={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 2, border: '1px solid #e5e7eb', cursor: 'pointer', '&:hover': { opacity: 0.9 } }}
                                                onError={(e) => { e.target.style.display = 'none'; }} />
                                        </Grid>
                                    );
                                })}
                            </Grid>

                            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: '#10b981', mb: 1, mt: 3 }}>📊 Semua Data ({SURVEY_COLUMNS.length} Kolom)</Typography>
                            <Paper sx={{ p: 2, bgcolor: '#f9fafb', borderRadius: 2, border: '1px solid #e5e7eb' }}>
                                <Grid container spacing={1}>
                                    {SURVEY_COLUMNS.map(col => {
                                        const val = selectedRow[col.key];
                                        if (val === null || val === undefined || val === '') return null;
                                        return (
                                            <Grid key={col.key} size={{ xs: 12, sm: 6 }}>
                                                <Typography sx={{ fontSize: '0.68rem', color: '#9ca3af', fontWeight: 600 }}>{col.label}</Typography>
                                                <Typography sx={{ fontSize: '0.82rem', color: '#111827', fontWeight: 500, wordBreak: 'break-word' }}>{String(val)}</Typography>
                                            </Grid>
                                        );
                                    })}
                                </Grid>
                            </Paper>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    {canEdit && <Button onClick={() => { setDetailOpen(false); openEditDialog(selectedRow); }} sx={{ borderRadius: 999, color: '#f59e0b' }}>Edit</Button>}
                    <Button variant="contained" onClick={() => setDetailOpen(false)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999 }}>Tutup</Button>
                </DialogActions>
            </Dialog>

            {/* COLUMN TOGGLE POPOVER */}
            <Popover open={columnOpen} anchorEl={columnAnchor} onClose={closeColumnPopover} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { width: 340, maxHeight: 560, display: 'flex', flexDirection: 'column', borderRadius: 2, boxShadow: '0 12px 40px rgba(15,23,42,0.12)', border: '1px solid #e5e7eb' } } }}>
                <Box sx={{ p: 1.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: '#3b82f6', color: 'white' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontWeight: 600, fontSize: '0.85rem' }}>Tampilkan Kolom</Typography><IconButton size="small" onClick={closeColumnPopover} sx={{ color: 'white', width: 24, height: 24 }}><X size={16} /></IconButton></Box>
                    <Typography sx={{ fontSize: '0.68rem', opacity: 0.9, mt: 0.25 }}>{visibleKeys.length} dari {SURVEY_COLUMNS.length} kolom aktif</Typography>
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
                                    <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontSize: '0.75rem', fontWeight: isChecked ? 600 : 400, color: isChecked ? '#111827' : '#6b7280', lineHeight: 1.3 }} noWrap>{col.label}</Typography><Typography sx={{ fontSize: '0.62rem', color: '#9ca3af' }} noWrap>{col.excel}</Typography></Box>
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
