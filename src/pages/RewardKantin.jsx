// src/pages/RewardKantin.jsx
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    Box, Typography, Button, TextField, Paper, IconButton,
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
    Chip, CircularProgress, Alert, Grid, InputAdornment, Dialog,
    DialogTitle, DialogContent, DialogActions,
    Tooltip, Pagination, Collapse, Select, MenuItem, FormControl,
    InputLabel, LinearProgress, Autocomplete, Popover   // ← TAMBAH Popover
} from '@mui/material';
import {
    Award, Plus, Download, Upload, Trash2, Eye, Edit, Save, X, Check,
    Info, ChevronLeft, ChevronRight, Filter, RotateCcw, ChevronDown, ChevronUp,
    Columns3, Search as SearchIcon, Coins, Gem, Trophy, Gift, Store, CalendarDays,
    Sparkles, FileDown, CloudUpload, Lock
} from 'lucide-react';
import { ref, onValue, push, set, update, remove } from 'firebase/database';
import { db } from '../firebase';
import * as XLSX from 'xlsx-js-style';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';

// ===== KONFIGURASI GRADE =====
const GRADE_CONFIG = [
    { grade: 'PLATINUM', minKarton: 13, voucher: 0,       emas: 1,   color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe', icon: '🏆' },
    { grade: 'GOLD',     minKarton: 10, voucher: 0,       emas: 0.5, color: '#d97706', bg: '#fffbeb', border: '#fde68a', icon: '🥇' },
    { grade: 'SILVER',   minKarton: 7,  voucher: 280000,  emas: 0,   color: '#64748b', bg: '#f8fafc', border: '#e2e8f0', icon: '🥈' },
    { grade: 'BRONZE',   minKarton: 5,  voucher: 125000,  emas: 0,   color: '#b45309', bg: '#fff7ed', border: '#fed7aa', icon: '🥉' },
    { grade: 'STARTER',  minKarton: 3,  voucher: 50000,   emas: 0,   color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', icon: '⭐' },
];

const getGradeByKarton = (karton) => {
    const k = Number(karton) || 0;
    return GRADE_CONFIG.find(g => k >= g.minKarton) || null;
};

// ===== KONVERSI PCS → KARTON =====
const CARTON_SIZE = { uht: 40, botol: 24, yogurt: 24 };

// ===== KOLOM TABEL =====
const REWARD_COLUMNS = [
    { key: 'batch',           label: 'Batch',              type: 'text',    width: 90 },
    { key: 'namaKantin',      label: 'Nama Kantin',        type: 'text',    width: 180 },
    { key: 'namaSekolah',     label: 'Nama Sekolah',       type: 'text',    width: 180 },
    { key: 'area',            label: 'Area',               type: 'text',    width: 110 },
    { key: 'mdTl',            label: 'MD / TL',            type: 'text',    width: 150 },
    { key: 'totalKarton',     label: 'Total Karton',       type: 'number',  width: 100 },
    { key: 'grade',           label: 'Grade',              type: 'grade',   width: 110 },
    { key: 'voucher',         label: 'Voucher (Rp)',       type: 'currency',width: 120 },
    { key: 'emas',            label: 'Emas (gram)',        type: 'number',  width: 90 },
    { key: 'tglAkhirPeriode', label: 'Tgl Akhir Periode',  type: 'date',    width: 120 },
    { key: 'statusPeriode',   label: 'Status Periode',     type: 'status',  width: 110 },
    { key: 'namaLengkap',     label: 'Nama Pemilik',       type: 'text',    width: 160 },
    { key: 'namaPanggilan',   label: 'Panggilan',          type: 'text',    width: 110 },
    { key: 'noRekPegadaian',  label: 'No Rek Pegadaian',   type: 'text',    width: 150 },
    { key: 'noTlp',           label: 'No Tlp',             type: 'text',    width: 110 },
    { key: 'planVisit',       label: 'Plan Visit Simbolis',type: 'date',    width: 130 },
];

const ROWS_PER_PAGE = 25;
const STORAGE_KEY = 'indomilk_reward_visible_columns';
const ALL_KEYS = REWARD_COLUMNS.map(c => c.key);
const BATCH_OPTIONS = ['BATCH 1', 'BATCH 2', 'BATCH 3', 'BATCH 4', 'BATCH 5'];
const STATUS_OPTIONS = ['BERJALAN', 'SELESAI'];

const EMPTY_FILTER = {
    search: '', batch: '', area: '', grade: '', statusPeriode: '', mdTl: ''
};

const EMPTY_FORM = {
    batch: 'BATCH 1',
    namaKantin: '', namaSekolah: '', area: '', mdTl: '',
    totalKarton: 0, grade: '', voucher: 0, emas: 0,
    tglAkhirPeriode: '', statusPeriode: 'BERJALAN',
    namaLengkap: '', namaPanggilan: '',
    noRekPegadaian: '', noTlp: '', planVisit: '',
    catatan: '',
};

const getCurrentUser = () => {
    try {
        const saved = localStorage.getItem('indomilk_current_user');
        return saved ? JSON.parse(saved) : null;
    } catch { return null; }
};

const norm = (v) => String(v ?? '').trim().toLowerCase();
const outletKey = (row) => `${norm(row.namaSekolah)}::${norm(row.kantinName || row.namaKantin)}`;

// ===== STATUS PERIODE OTOMATIS =====
const autoStatusPeriode = (tglAkhir) => {
    if (!tglAkhir) return 'BERJALAN';
    const d = parseTanggal(tglAkhir);
    if (!d) return 'BERJALAN';
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return d < today ? 'SELESAI' : 'BERJALAN';
};

// ===== TANGGAL HELPERS =====
const pad2 = (n) => String(n).padStart(2, '0');

const parseTanggal = (value) => {
    if (!value) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    const str = String(value).trim();
    let m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) { const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])); return isNaN(d) ? null : d; }
    m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) { const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])); return isNaN(d) ? null : d; }
    const serial = Number(str);
    if (/^\d{5}(\.\d+)?$/.test(str) && serial >= 25569 && serial < 60000) {
        return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
    }
    return null;
};

const formatTanggal = (d) => d ? `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}` : '-';

const toISOInput = (value) => {
    const d = parseTanggal(value);
    if (!d) return '';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

const formatRupiah = (v) => 'Rp ' + (Number(v) || 0).toLocaleString('id-ID');

const normalizeHeader = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const buildRewardMapping = () => {
    const map = {};
    REWARD_COLUMNS.forEach(c => { map[normalizeHeader(c.label)] = c.key; });
    map['nokantin'] = 'namaKantin';
    map['nosexolah'] = 'namaSekolah';
    map['mdtl'] = 'mdTl';
    map['totalkarton'] = 'totalKarton';
    map['tglakhirperiode'] = 'tglAkhirPeriode';
    map['statusperiode'] = 'statusPeriode';
    map['namalengkappemilik'] = 'namaLengkap';
    map['namapanggilan'] = 'namaPanggilan';
    map['norekpegadaian'] = 'noRekPegadaian';
    map['notlp'] = 'noTlp';
    map['planvisitsimbolis'] = 'planVisit';
    map['voucher'] = 'voucher';
    map['emas'] = 'emas';
    map['grade'] = 'grade';
    return map;
};

// ===== PILL BUTTON =====
const PillButton = ({ icon: Icon, label, badge, onClick, color = 'default', endIcon: EndIcon }) => {
    const c = color === 'primary'
        ? { border: '#3b82f6', color: '#3b82f6', bg: 'rgba(59,130,246,0.04)', hover: 'rgba(59,130,246,0.08)' }
        : { border: '#d1d5db', color: '#374151', bg: 'white', hover: '#f9fafb' };
    return (
        <Button onClick={onClick} variant="outlined" size="small"
            startIcon={Icon ? <Icon size={15} /> : null}
            endIcon={EndIcon ? <EndIcon size={14} /> : null}
            sx={{ borderRadius: 999, borderColor: c.border, color: c.color, bgcolor: c.bg, px: 1.5, py: 0.6, fontSize: '0.82rem', fontWeight: 500, '&:hover': { bgcolor: c.hover, borderColor: c.color } }}>
            {label}
            {badge > 0 && (
                <Box sx={{ ml: 0.5, minWidth: 18, height: 18, borderRadius: 999, bgcolor: '#3b82f6', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700, px: 0.5 }}>{badge}</Box>
            )}
        </Button>
    );
};

export default function RewardKantin() {
    const currentUser = useMemo(() => getCurrentUser(), []);
    const isViewer = String(currentUser?.role || '').toLowerCase() === 'viewer';

    const [rewardData, setRewardData] = useState([]);
    const [poKirimData, setPoKirimData] = useState([]);
    const [surveiData, setSurveiData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [page, setPage] = useState(1);

    const [filterOpen, setFilterOpen] = useState(false);
    const [filterDraft, setFilterDraft] = useState({ ...EMPTY_FILTER });
    const [activeFilter, setActiveFilter] = useState({ ...EMPTY_FILTER });

    const [formOpen, setFormOpen] = useState(false);
    const [formMode, setFormMode] = useState('add');
    const [formStep, setFormStep] = useState('rekomendasi');
    const [form, setForm] = useState(EMPTY_FORM);
    const [formId, setFormId] = useState('');
    const [formError, setFormError] = useState('');
    const [formLoading, setFormLoading] = useState(false);
    const [statusTouched, setStatusTouched] = useState(false);
    const [rewardTouched, setRewardTouched] = useState(false);
    const [recSearch, setRecSearch] = useState('');

    const [detailOpen, setDetailOpen] = useState(false);
    const [selectedRow, setSelectedRow] = useState(null);

    const [uploadOpen, setUploadOpen] = useState(false);
    const [previewData, setPreviewData] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadError, setUploadError] = useState('');
    const fileInputRef = useRef(null);

    const [visibleKeys, setVisibleKeys] = useState(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) { const p = JSON.parse(saved); if (Array.isArray(p)) return ALL_KEYS.filter(k => p.includes(k)); }
        } catch { /* ignore */ }
        return ALL_KEYS;
    });
    const [columnAnchor, setColumnAnchor] = useState(null);
    const columnOpen = Boolean(columnAnchor);
    useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(visibleKeys)); } catch { /* ignore */ } }, [visibleKeys]);
    const visibleColumns = useMemo(() => REWARD_COLUMNS.filter(c => visibleKeys.includes(c.key)), [visibleKeys]);
    const toggleColumn = (key) => setVisibleKeys(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);

    // ===== LOAD DATA =====
    useEffect(() => {
        const u1 = onValue(ref(db, 'reward_data'), (snap) => {
            const d = snap.val();
            setRewardData(d ? Object.keys(d).map(k => ({ id: k, ...d[k] })) : []);
        }, (err) => { console.error(err); setError('Gagal memuat data reward.'); });
        const u2 = onValue(ref(db, 'po_kirim_data'), (snap) => {
            const d = snap.val();
            setPoKirimData(d ? Object.keys(d).map(k => ({ id: k, ...d[k] })) : []);
        }, (err) => { console.error(err); });
        const u3 = onValue(ref(db, 'survei_data'), (snap) => {
            const d = snap.val();
            setSurveiData(d ? Object.keys(d).map(k => ({ id: k, ...d[k] })) : []);
            setLoading(false);
        }, (err) => { console.error(err); setLoading(false); });
        return () => { u1(); u2(); u3(); };
    }, []);

    // ===== KARTON PER KANTIN =====
    const kartonByOutlet = useMemo(() => {
        const map = {};
        poKirimData.forEach(k => {
            const key = outletKey(k);
            if (key === '::') return;
            if (!map[key]) {
                map[key] = { namaSekolah: k.namaSekolah || '-', namaKantin: k.namaKantin || '-', area: k.area || '-', karton: 0, jumlahPO: 0 };
            }
            const uht = Number(k.totalUHT) || 0;
            const botol = Number(k.totalBotolCair) || 0;
            const yogurt = Number(k.totalYogurt) || 0;
            map[key].karton += uht / CARTON_SIZE.uht + botol / CARTON_SIZE.botol + yogurt / CARTON_SIZE.yogurt;
            map[key].jumlahPO += 1;
            if (map[key].area === '-' && k.area) map[key].area = k.area;
        });
        Object.values(map).forEach(v => { v.karton = Math.round(v.karton); });
        return map;
    }, [poKirimData]);

    const surveiMap = useMemo(() => {
        const map = {};
        surveiData.forEach(s => {
            const key = `${norm(s.namaSekolah)}::${norm(s.kantinName || s.namaKantin)}`;
            if (key !== '::' && !map[key]) map[key] = s;
        });
        return map;
    }, [surveiData]);

    const recommendations = useMemo(() => {
        const currentBatch = activeFilter.batch || 'BATCH 1';
        const rewardedKeys = new Set(
            rewardData.filter(r => norm(r.batch) === norm(currentBatch)).map(r => outletKey(r))
        );
        return Object.entries(kartonByOutlet)
            .filter(([key, v]) => v.karton >= 3 && !rewardedKeys.has(key))
            .map(([key, v]) => {
                const grade = getGradeByKarton(v.karton);
                const survei = surveiMap[key] || {};
                return {
                    key,
                    namaSekolah: v.namaSekolah,
                    namaKantin: v.namaKantin,
                    area: survei.area || v.area,
                    mdTl: survei.namaPersonil || '-',
                    kategori: survei.kategori || '-',
                    karton: v.karton,
                    grade: grade?.grade || '-',
                    gradeConfig: grade,
                };
            })
            .sort((a, b) => b.karton - a.karton);
    }, [kartonByOutlet, rewardData, surveiMap, activeFilter.batch]);

    const filteredRecommendations = useMemo(() => {
        if (!recSearch) return recommendations;
        const q = recSearch.toLowerCase();
        return recommendations.filter(r =>
            r.namaSekolah.toLowerCase().includes(q) ||
            r.namaKantin.toLowerCase().includes(q) ||
            (r.area || '').toLowerCase().includes(q)
        );
    }, [recommendations, recSearch]);

    const areaOptions = useMemo(() => {
        const s = new Set();
        rewardData.forEach(r => r.area && s.add(r.area));
        Object.values(kartonByOutlet).forEach(v => v.area && v.area !== '-' && s.add(v.area));
        return [...s].sort();
    }, [rewardData, kartonByOutlet]);

    const mdTlOptions = useMemo(() => {
        const s = new Set();
        rewardData.forEach(r => r.mdTl && s.add(r.mdTl));
        surveiData.forEach(sv => sv.namaPersonil && s.add(sv.namaPersonil));
        return [...s].sort();
    }, [rewardData, surveiData]);

    const handleFilterChange = (field, value) => setFilterDraft(prev => ({ ...prev, [field]: value }));
    const handleApplyFilter = () => { setActiveFilter({ ...filterDraft }); setPage(1); toast.success('✅ Filter diterapkan!'); };
    const handleResetFilter = () => { setFilterDraft({ ...EMPTY_FILTER }); setActiveFilter({ ...EMPTY_FILTER }); setPage(1); };
    const activeFilterCount = useMemo(() => Object.values(activeFilter).filter(Boolean).length, [activeFilter]);

    const filteredRewards = useMemo(() => {
        return rewardData.filter(r => {
            const f = activeFilter;
            if (f.search) {
                const q = f.search.toLowerCase();
                const hay = `${r.namaKantin} ${r.namaSekolah} ${r.namaLengkap} ${r.namaPanggilan}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            if (f.batch && r.batch !== f.batch) return false;
            if (f.area && r.area !== f.area) return false;
            if (f.grade && r.grade !== f.grade) return false;
            if (f.statusPeriode && r.statusPeriode !== f.statusPeriode) return false;
            if (f.mdTl && r.mdTl !== f.mdTl) return false;
            return true;
        }).sort((a, b) => (b.totalKarton || 0) - (a.totalKarton || 0));
    }, [rewardData, activeFilter]);

    const totalPages = Math.ceil(filteredRewards.length / ROWS_PER_PAGE) || 1;
    const paginatedRewards = filteredRewards.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);

    const stats = useMemo(() => {
        const total = filteredRewards.length;
        const byGrade = {};
        GRADE_CONFIG.forEach(g => { byGrade[g.grade] = filteredRewards.filter(r => r.grade === g.grade).length; });
        const totalVoucher = filteredRewards.reduce((s, r) => s + (Number(r.voucher) || 0), 0);
        const totalEmas = filteredRewards.reduce((s, r) => s + (Number(r.emas) || 0), 0);
        const berjalan = filteredRewards.filter(r => r.statusPeriode === 'BERJALAN').length;
        return { total, byGrade, totalVoucher, totalEmas, berjalan };
    }, [filteredRewards]);

    const applyGradeToForm = (karton) => {
        const g = getGradeByKarton(karton);
        return {
            grade: g?.grade || 'BELUM TERPENUHI',
            voucher: g?.voucher || 0,
            emas: g?.emas || 0,
        };
    };

    const openAddDialog = () => {
        if (isViewer) { toast.error('Viewer tidak memiliki akses menambah data.'); return; }
        setForm({ ...EMPTY_FORM, batch: activeFilter.batch || 'BATCH 1' });
        setFormMode('add'); setFormStep('rekomendasi'); setFormError('');
        setStatusTouched(false); setRewardTouched(false); setRecSearch('');
        setFormOpen(true);
    };

    const openEditDialog = (row) => {
        if (isViewer) { toast.error('Viewer tidak memiliki akses mengedit data.'); return; }
        setForm({ ...EMPTY_FORM, ...row, tglAkhirPeriode: toISOInput(row.tglAkhirPeriode), planVisit: toISOInput(row.planVisit) });
        setFormId(row.id); setFormMode('edit'); setFormStep('form'); setFormError('');
        setStatusTouched(true); setRewardTouched(true);
        setFormOpen(true);
    };

    const pickRecommendation = (rec) => {
        const survei = surveiMap[rec.key] || {};
        const gradeInfo = applyGradeToForm(rec.karton);
        setForm(prev => ({
            ...prev,
            namaKantin: rec.namaKantin,
            namaSekolah: rec.namaSekolah,
            area: survei.area || rec.area || '',
            mdTl: survei.namaPersonil || rec.mdTl || '',
            totalKarton: rec.karton,
            ...gradeInfo,
        }));
        setRewardTouched(false);
        setFormStep('form');
    };

    const handleFormChange = (field, value) => {
        setForm(prev => {
            const next = { ...prev, [field]: value };
            if (field === 'totalKarton') {
                const num = Number(value) || 0;
                next.totalKarton = num;
                if (!rewardTouched) Object.assign(next, applyGradeToForm(num));
            }
            if (field === 'tglAkhirPeriode' && !statusTouched) {
                next.statusPeriode = autoStatusPeriode(value);
            }
            if (field === 'statusPeriode') setStatusTouched(true);
            if (['grade', 'voucher', 'emas'].includes(field)) setRewardTouched(true);
            return next;
        });
    };

    const handleSave = async () => {
        setFormError('');
        if (!form.batch || !form.namaKantin || !form.namaSekolah) {
            setFormError('Batch, Nama Kantin, dan Nama Sekolah wajib diisi!'); return;
        }
        setFormLoading(true);
        try {
            const now = new Date().toISOString();
            const payload = { ...form, updatedAt: now };
            if (formMode === 'add') {
                await set(push(ref(db, 'reward_data')), { ...payload, createdAt: now, namaCreator: currentUser?.nama || '', useridCreator: currentUser?.userid || '' });
                toast.success(`✅ Reward ${form.namaKantin} berhasil ditambahkan!`);
            } else {
                await update(ref(db, `reward_data/${formId}`), payload);
                toast.success(`✅ Reward ${form.namaKantin} berhasil diupdate!`);
            }
            setFormOpen(false);
        } catch (err) { setFormError('Gagal menyimpan: ' + err.message); }
        finally { setFormLoading(false); }
    };

    const handleDelete = async (id, nama) => {
        if (isViewer) { toast.error('Viewer tidak memiliki akses menghapus.'); return; }
        if (window.confirm(`Hapus reward untuk ${nama}?`)) {
            try { await remove(ref(db, `reward_data/${id}`)); toast.success('🗑️ Data dihapus.'); } catch { toast.error('Gagal menghapus.'); }
        }
    };

    const handleDownloadTemplate = () => {
        const headers = REWARD_COLUMNS.map(c => c.label);
        const ws = XLSX.utils.aoa_to_sheet([headers]);
        ws['!cols'] = REWARD_COLUMNS.map(c => ({ wch: Math.max(15, c.label.length + 2) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Template Reward');
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), 'Template_Reward_Kantin.xlsx');
        toast.success('📄 Template berhasil di-download!');
    };

    const handleFileSelect = (e) => {
        const file = e.target.files[0]; if (!file) return;
        setUploadError(''); setPreviewData([]);
        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array' });
                const json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
                if (!json.length) { setUploadError('File kosong.'); return; }
                const mapping = buildRewardMapping();
                const mapped = json.map(row => {
                    const m = {};
                    Object.keys(row).forEach(h => { const k = mapping[normalizeHeader(h)]; if (k) m[k] = row[h]; });
                    if (m.noRekPegadaian) m.noRekPegadaian = String(m.noRekPegadaian).replace(/^'/, '').trim();
                    if (m.noTlp) m.noTlp = String(m.noTlp).trim();
                    m.totalKarton = Number(m.totalKarton) || 0;
                    m.voucher = Number(String(m.voucher).replace(/\D/g, '')) || 0;
                    m.emas = Number(m.emas) || 0;
                    if (!m.grade) { const g = getGradeByKarton(m.totalKarton); m.grade = g?.grade || 'BELUM TERPENUHI'; }
                    if (!m.statusPeriode) m.statusPeriode = autoStatusPeriode(m.tglAkhirPeriode);
                    m.tglAkhirPeriode = toISOInput(m.tglAkhirPeriode);
                    m.planVisit = toISOInput(m.planVisit);
                    m.batch = m.batch || 'BATCH 1';
                    return m;
                }).filter(r => r.namaKantin || r.namaSekolah);
                setPreviewData(mapped);
            } catch { setUploadError('Gagal membaca file Excel.'); }
        };
        reader.readAsArrayBuffer(file);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleImportSave = async () => {
        if (!previewData.length) return;
        setUploading(true); setUploadProgress(0);
        try {
            for (let i = 0; i < previewData.length; i++) {
                await set(push(ref(db, 'reward_data')), {
                    ...previewData[i],
                    createdAt: new Date().toISOString(),
                    namaCreator: currentUser?.nama || '',
                });
                setUploadProgress(Math.round(((i + 1) / previewData.length) * 100));
            }
            toast.success(`✅ ${previewData.length} data reward berhasil di-import!`);
            setUploadOpen(false); setPreviewData([]); setPage(1);
        } catch (err) { setUploadError('Gagal: ' + err.message); }
        finally { setUploading(false); }
    };

    const handleExport = () => {
        if (!filteredRewards.length) { toast.error('Tidak ada data untuk di-export.'); return; }
        const headers = ['NO', ...REWARD_COLUMNS.map(c => c.label.toUpperCase())];
        const rows = filteredRewards.map((r, i) => [
            i + 1,
            ...REWARD_COLUMNS.map(c => {
                const v = r[c.key];
                if (c.type === 'date') return v ? formatTanggal(parseTanggal(v)) : '';
                if (c.type === 'number') return Number(v) || 0;
                if (c.type === 'currency') return Number(v) || 0;
                return v ?? '';
            }),
        ]);
        const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
        const headerStyle = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 }, fill: { fgColor: { rgb: '1E40AF' } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true } };
        for (let c = 0; c < headers.length; c++) { const cell = ws[XLSX.utils.encode_cell({ r: 0, c })]; if (cell) cell.s = headerStyle; }
        const gradeColIdx = REWARD_COLUMNS.findIndex(c => c.key === 'grade') + 1;
        rows.forEach((_, rIdx) => {
            const cell = ws[XLSX.utils.encode_cell({ r: rIdx + 1, c: gradeColIdx })];
            if (cell) {
                const g = GRADE_CONFIG.find(x => x.grade === String(cell.v).toUpperCase());
                if (g) cell.s = { font: { bold: true, color: { rgb: g.color.replace('#', '') }, sz: 10 }, fill: { fgColor: { rgb: g.bg.replace('#', '') } }, alignment: { horizontal: 'center' } };
            }
        });
        ws['!cols'] = headers.map(h => ({ wch: Math.max(12, String(h).length + 2) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Reward Kantin');
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), `Reward_Kantin_${new Date().toISOString().split('T')[0]}.xlsx`);
        toast.success(`✅ ${filteredRewards.length} data di-export!`);
    };

    const renderCellValue = (col, row) => {
        const value = row[col.key];
        if (value === null || value === undefined || value === '') return <span style={{ color: '#cbd5e1', fontSize: '0.75rem' }}>-</span>;
        if (col.type === 'grade') {
            const g = GRADE_CONFIG.find(x => x.grade === String(value).toUpperCase());
            if (!g) return <Chip label={value} size="small" sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700, borderRadius: 999, bgcolor: '#f8fafc', color: '#64748b' }} />;
            return <Chip label={`${g.icon} ${g.grade}`} size="small" sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700, borderRadius: 999, bgcolor: g.bg, color: g.color, border: `1px solid ${g.border}` }} />;
        }
        if (col.type === 'status') {
            const done = String(value).toUpperCase() === 'SELESAI';
            return <Chip label={value} size="small" sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700, borderRadius: 999, bgcolor: done ? '#f0fdf4' : '#fef3c7', color: done ? '#065f46' : '#92400e', border: `1px solid ${done ? '#bbf7d0' : '#fde68a'}` }} />;
        }
        if (col.type === 'currency') return <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#10b981' }}>{Number(value) > 0 ? formatRupiah(value) : '-'}</span>;
        if (col.type === 'date') { const d = parseTanggal(value); return <span style={{ fontSize: '0.75rem' }}>{d ? formatTanggal(d) : value}</span>; }
        if (col.type === 'number') {
            const num = Number(value);
            if (col.key === 'emas') return <span style={{ fontSize: '0.75rem', fontWeight: num > 0 ? 700 : 400, color: num > 0 ? '#d97706' : '#9ca3af' }}>{num > 0 ? `${num} gr` : '-'}</span>;
            if (col.key === 'totalKarton') {
                const g = getGradeByKarton(num);
                return <span style={{ fontSize: '0.75rem', fontWeight: 700, color: g?.color || '#9ca3af' }}>{num}</span>;
            }
            return <span style={{ fontSize: '0.75rem' }}>{num.toLocaleString('en-US')}</span>;
        }
        const str = String(value);
        if (str.length > 28) return <Tooltip title={str} arrow placement="top"><span style={{ cursor: 'help', fontSize: '0.75rem' }}>{str.substring(0, 28)}...</span></Tooltip>;
        return <span style={{ fontSize: '0.75rem' }}>{str}</span>;
    };

    const fieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 999, bgcolor: 'background.paper' } };
    const formFieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 2 } };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <Box sx={{ textAlign: 'center' }}>
                    <CircularProgress size={40} sx={{ color: '#7c3aed' }} />
                    <Typography sx={{ mt: 2, color: '#6b7280', fontSize: '0.85rem' }}>Memuat data reward...</Typography>
                </Box>
            </Box>
        );
    }

    return (
        <Box sx={{ width: '100%', maxWidth: '100%' }}>
            <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontSize: '0.78rem', color: '#6b7280' }}>Home &gt; <span style={{ color: '#111827', fontWeight: 500 }}>Reward Kantin</span></Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2.5, flexWrap: 'wrap', gap: 1.5 }}>
                <Box>
                    <Typography variant="h4" sx={{ color: '#111827', display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Award size={28} color="#7c3aed" /> Reward Kantin
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#6b7280', mt: 0.5 }}>
                        Reward berdasarkan total karton terkirim per periode. Auto-grade dari data PO Kirim.
                    </Typography>
                    {isViewer && <Chip icon={<Lock size={12} />} label="Mode Viewer (Read-Only)" size="small" sx={{ mt: 0.5, height: 22, fontSize: '0.7rem', fontWeight: 600, borderRadius: 999, bgcolor: '#fef3c7', color: '#92400e' }} />}
                </Box>
            </Box>

            {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

            <Paper sx={{ p: 3, mb: 2, bgcolor: 'white', borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                    {!isViewer && <Button variant="contained" size="small" startIcon={<Plus size={16} />} onClick={openAddDialog} sx={{ bgcolor: '#7c3aed', '&:hover': { bgcolor: '#6d28d9' }, borderRadius: 999, px: 2 }}>Tambah Reward</Button>}
                    <Button variant="outlined" size="small" startIcon={<Download size={15} />} onClick={handleDownloadTemplate} sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>Template</Button>
                    <Button variant="contained" size="small" startIcon={<FileDown size={15} />} onClick={handleExport} disabled={filteredRewards.length === 0} sx={{ bgcolor: '#10b981', '&:hover': { bgcolor: '#059669' }, borderRadius: 999, px: 2 }}>Export {activeFilterCount > 0 && `(${filteredRewards.length})`}</Button>
                    {!isViewer && <Button variant="contained" size="small" startIcon={<Upload size={16} />} onClick={() => setUploadOpen(true)} sx={{ bgcolor: '#3b82f6', '&:hover': { bgcolor: '#2563eb' }, borderRadius: 999, px: 2 }}>Import Excel</Button>}
                    <Button variant="outlined" size="small" startIcon={<Columns3 size={15} />} endIcon={<ChevronDown size={14} />} onClick={(e) => setColumnAnchor(e.currentTarget)} sx={{ borderColor: '#d1d5db', color: '#374151', borderRadius: 999, px: 2 }}>Kolom ({visibleKeys.length}/{REWARD_COLUMNS.length})</Button>
                </Box>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5, alignItems: 'center' }}>
                    <PillButton icon={Filter} label="Filter" badge={activeFilterCount} color="primary" onClick={() => setFilterOpen(!filterOpen)} endIcon={filterOpen ? ChevronUp : ChevronDown} />
                    {activeFilterCount > 0 && <Chip label={`${filteredRewards.length} data`} size="small" sx={{ height: 26, fontSize: '0.72rem', fontWeight: 600, borderRadius: 999, bgcolor: '#10b981', color: 'white' }} />}
                </Box>
                {activeFilterCount > 0 && (
                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mb: 1.5 }}>
                        {Object.entries(activeFilter).map(([key, value]) => value ? (
                            <Chip key={key} label={`${key}: ${value}`} size="small" onDelete={() => handleFilterChange(key, '')} sx={{ bgcolor: 'rgba(124,58,237,0.08)', color: '#7c3aed', fontWeight: 500, fontSize: '0.72rem', height: 26, borderRadius: 999, border: '1px solid rgba(124,58,237,0.2)' }} />
                        ) : null)}
                    </Box>
                )}
                <Collapse in={filterOpen}>
                    <Box sx={{ pt: 2, borderTop: '1px solid', borderColor: 'divider', mt: 1 }}>
                        <Grid container spacing={1.5}>
                            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                                <TextField fullWidth size="small" placeholder="Cari kantin / sekolah / pemilik..." value={filterDraft.search} onChange={(e) => handleFilterChange('search', e.target.value)} sx={fieldStyle} slotProps={{ input: { startAdornment: (<InputAdornment position="start"><SearchIcon size={14} color="#9ca3af" /></InputAdornment>) } }} />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                                <FormControl fullWidth size="small"><Select value={filterDraft.batch} onChange={(e) => handleFilterChange('batch', e.target.value)} displayEmpty sx={{ borderRadius: 999 }}><MenuItem value="" disabled>Batch</MenuItem>{BATCH_OPTIONS.map(b => <MenuItem key={b} value={b}>{b}</MenuItem>)}</Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                                <FormControl fullWidth size="small"><Select value={filterDraft.area} onChange={(e) => handleFilterChange('area', e.target.value)} displayEmpty sx={{ borderRadius: 999 }}><MenuItem value="" disabled>Area</MenuItem>{areaOptions.map(a => <MenuItem key={a} value={a}>{a}</MenuItem>)}</Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                                <FormControl fullWidth size="small"><Select value={filterDraft.grade} onChange={(e) => handleFilterChange('grade', e.target.value)} displayEmpty sx={{ borderRadius: 999 }}><MenuItem value="" disabled>Grade</MenuItem>{GRADE_CONFIG.map(g => <MenuItem key={g.grade} value={g.grade}>{g.icon} {g.grade}</MenuItem>)}</Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                                <FormControl fullWidth size="small"><Select value={filterDraft.statusPeriode} onChange={(e) => handleFilterChange('statusPeriode', e.target.value)} displayEmpty sx={{ borderRadius: 999 }}><MenuItem value="" disabled>Status</MenuItem>{STATUS_OPTIONS.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}</Select></FormControl>
                            </Grid>

                            <Grid size={12}>
                                <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', pt: 1 }}>
                                    <Button variant="outlined" size="small" startIcon={<RotateCcw size={14} />} onClick={handleResetFilter} sx={{ borderColor: '#ef4444', color: '#ef4444', borderRadius: 999 }}>Reset</Button>
                                    <Button variant="contained" size="small" startIcon={<Check size={14} />} onClick={handleApplyFilter} sx={{ bgcolor: '#7c3aed', '&:hover': { bgcolor: '#6d28d9' }, borderRadius: 999, px: 2.5 }}>Terapkan</Button>
                                </Box>
                            </Grid>
                        </Grid>
                    </Box>
                </Collapse>
            </Paper>

            <Grid container spacing={2} sx={{ mb: 2.5 }}>
                {[
                    { label: 'Total Reward', value: stats.total, color: '#7c3aed', icon: Award },
                    { label: 'Periode Berjalan', value: stats.berjalan, color: '#f59e0b', icon: CalendarDays },
                    ...GRADE_CONFIG.slice().reverse().map(g => ({ label: `${g.icon} ${g.grade}`, value: stats.byGrade[g.grade] || 0, color: g.color, icon: Trophy })),
                    { label: 'Total Voucher', value: formatRupiah(stats.totalVoucher), color: '#10b981', icon: Gift },
                    { label: 'Total Emas', value: `${stats.totalEmas} gr`, color: '#d97706', icon: Gem },
                ].map((card) => {
                    const Icon = card.icon;
                    return (
                        <Grid size={{ xs: 6, sm: 4, md: 4 }} key={card.label}>
                            <Paper sx={{ p: 1.5, border: '1px solid #e5e7eb', borderRadius: 2, height: '100%' }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Box sx={{ minWidth: 0 }}>
                                        <Typography sx={{ fontSize: '0.65rem', fontWeight: 500, color: '#6b7280', mb: 0.3 }}>{card.label}</Typography>
                                        <Typography sx={{ fontSize: card.label === 'Total Voucher' ? '0.95rem' : '1.4rem', fontWeight: 700, color: card.color, lineHeight: 1 }}>{card.value}</Typography>
                                    </Box>
                                    <Box sx={{ width: 34, height: 34, borderRadius: 2, flexShrink: 0, background: `${card.color}10`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon size={17} color={card.color} /></Box>
                                </Box>
                            </Paper>
                        </Grid>
                    );
                })}
            </Grid>

            <Paper sx={{ overflow: 'hidden', border: '1px solid #e5e7eb', borderRadius: 2, bgcolor: 'white' }}>
                <TableContainer sx={{ maxHeight: 'calc(100vh - 400px)', overflowX: 'auto', '&::-webkit-scrollbar': { height: 8, width: 8 }, '&::-webkit-scrollbar-thumb': { background: '#cbd5e1', borderRadius: 8 } }}>
                    <Table stickyHeader size="small" sx={{ '& .MuiTableCell-root': { fontSize: '0.75rem', padding: '10px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid #e5e7eb' } }}>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, position: 'sticky', left: 0, zIndex: 4, minWidth: 45, textAlign: 'center' }}>No</TableCell>
                                {visibleColumns.map(col => (
                                    <TableCell key={col.key} sx={{ bgcolor: '#f9fafb', fontWeight: 600, color: '#374151', minWidth: col.width, whiteSpace: 'normal', lineHeight: 1.3 }}>{col.label}</TableCell>
                                ))}
                                <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, textAlign: 'center', position: 'sticky', right: 0, zIndex: 4, minWidth: 100 }}>Aksi</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {paginatedRewards.length > 0 ? paginatedRewards.map((r, idx) => {
                                const g = GRADE_CONFIG.find(x => x.grade === String(r.grade).toUpperCase());
                                return (
                                    <TableRow key={r.id} hover>
                                        <TableCell sx={{ position: 'sticky', left: 0, zIndex: 2, background: 'white', fontWeight: 600, color: '#6b7280', textAlign: 'center' }}>{(page - 1) * ROWS_PER_PAGE + idx + 1}</TableCell>
                                        {visibleColumns.map(col => (
                                            <TableCell key={col.key} sx={col.key === 'namaKantin' && g ? { borderLeft: `3px solid ${g.color}` } : {}}>{renderCellValue(col, r)}</TableCell>
                                        ))}
                                        <TableCell align="center" sx={{ position: 'sticky', right: 0, zIndex: 2, background: 'white', padding: '6px' }}>
                                            <Tooltip title="Detail"><IconButton size="small" onClick={() => { setSelectedRow(r); setDetailOpen(true); }} sx={{ color: '#3b82f6', p: '4px' }}><Eye size={16} /></IconButton></Tooltip>
                                            {!isViewer && <Tooltip title="Edit"><IconButton size="small" onClick={() => openEditDialog(r)} sx={{ color: '#f59e0b', p: '4px' }}><Edit size={16} /></IconButton></Tooltip>}
                                            {!isViewer && <Tooltip title="Hapus"><IconButton size="small" onClick={() => handleDelete(r.id, r.namaKantin)} sx={{ color: '#ef4444', p: '4px' }}><Trash2 size={16} /></IconButton></Tooltip>}
                                        </TableCell>
                                    </TableRow>
                                );
                            }) : (
                                <TableRow><TableCell colSpan={visibleColumns.length + 2} align="center" sx={{ py: 8, color: '#9ca3af' }}>Belum ada data reward. Klik "Tambah Reward" untuk membuat.</TableCell></TableRow>
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 2.5, py: 1.5, borderTop: '1px solid', borderColor: 'divider', flexWrap: 'wrap', gap: 1 }}>
                    <Typography variant="caption" color="text.secondary">Menampilkan {filteredRewards.length === 0 ? 0 : (page - 1) * ROWS_PER_PAGE + 1}-{Math.min(page * ROWS_PER_PAGE, filteredRewards.length)} dari {filteredRewards.length} data</Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <IconButton size="small" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}><ChevronLeft size={18} /></IconButton>
                        <Pagination count={totalPages} page={page} onChange={(e, v) => setPage(v)} size="small" color="primary" />
                        <IconButton size="small" disabled={page === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}><ChevronRight size={18} /></IconButton>
                    </Box>
                </Box>
            </Paper>

            {/* DIALOG ADD/EDIT */}
            <Dialog open={formOpen} onClose={() => !formLoading && setFormOpen(false)} maxWidth={formStep === 'rekomendasi' ? 'md' : 'sm'} fullWidth>
                <DialogTitle sx={{ bgcolor: '#7c3aed', color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {formStep === 'rekomendasi' ? <><Sparkles size={20} /> Rekomendasi Kantin Penerima Reward</> : <><Award size={20} /> {formMode === 'add' ? 'Tambah Reward' : 'Edit Reward'}</>}
                    </Box>
                    <IconButton size="small" onClick={() => setFormOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>

                {formStep === 'rekomendasi' && (
                    <DialogContent dividers>
                        <Alert severity="info" sx={{ mb: 2, fontSize: '0.78rem' }}>
                            Daftar kantin dengan <strong>total karton terkirim ≥ 3</strong> (dari PO Kirim) yang <strong>belum mendapat reward di {activeFilter.batch || 'BATCH 1'}</strong>. Pilih kantin atau input manual.
                        </Alert>
                        <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                            <TextField size="small" placeholder="Cari sekolah / kantin / area..." value={recSearch} onChange={(e) => setRecSearch(e.target.value)} sx={{ flex: 1, minWidth: 220, ...formFieldStyle }} />
                            <Button variant="outlined" startIcon={<Plus size={15} />} onClick={() => { setForm({ ...EMPTY_FORM, batch: activeFilter.batch || 'BATCH 1' }); setRewardTouched(false); setStatusTouched(false); setFormStep('form'); }}
                                sx={{ borderColor: '#7c3aed', color: '#7c3aed', borderRadius: 999, textTransform: 'none', fontWeight: 600 }}>
                                Tambah Manual
                            </Button>
                        </Box>
                        <TableContainer sx={{ maxHeight: 420, border: '1px solid #e5e7eb', borderRadius: 2 }}>
                            <Table size="small" stickyHeader>
                                <TableHead>
                                    <TableRow>
                                        {['Sekolah', 'Kantin', 'Area', 'MD/TL', 'Karton', 'Grade', ''].map((h, i) => (
                                            <TableCell key={i} sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>{h}</TableCell>
                                        ))}
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {filteredRecommendations.length > 0 ? filteredRecommendations.map((rec) => {
                                        const g = rec.gradeConfig;
                                        return (
                                            <TableRow key={rec.key} hover sx={{ cursor: 'pointer', '&:hover': { bgcolor: '#f5f3ff' } }} onClick={() => pickRecommendation(rec)}>
                                                <TableCell sx={{ fontWeight: 600, fontSize: '0.75rem' }}>{rec.namaSekolah}</TableCell>
                                                <TableCell sx={{ fontSize: '0.75rem' }}>{rec.namaKantin}</TableCell>
                                                <TableCell sx={{ fontSize: '0.75rem', color: '#3b82f6', fontWeight: 700 }}>{rec.area}</TableCell>
                                                <TableCell sx={{ fontSize: '0.75rem' }}>{rec.mdTl}</TableCell>
                                                <TableCell sx={{ fontWeight: 800, color: g?.color || '#9ca3af' }}>{rec.karton}</TableCell>
                                                <TableCell>{g ? <Chip label={`${g.icon} ${g.grade}`} size="small" sx={{ height: 20, fontSize: '0.65rem', fontWeight: 700, bgcolor: g.bg, color: g.color, border: `1px solid ${g.border}` }} /> : '-'}</TableCell>
                                                <TableCell><Button size="small" variant="contained" sx={{ bgcolor: '#7c3aed', borderRadius: 999, fontSize: '0.68rem', px: 1.5, py: 0.2, '&:hover': { bgcolor: '#6d28d9' } }}>Pilih</Button></TableCell>
                                            </TableRow>
                                        );
                                    }) : (
                                        <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: '#9ca3af', fontSize: '0.8rem' }}>Tidak ada rekomendasi.</TableCell></TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </DialogContent>
                )}

                {formStep === 'form' && (
                    <DialogContent dividers>
                        {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
                        {formMode === 'add' && (
                            <Button size="small" onClick={() => setFormStep('rekomendasi')} sx={{ mb: 1.5, color: '#7c3aed', textTransform: 'none', fontSize: '0.75rem' }}>← Ganti kantin</Button>
                        )}
                        <Grid container spacing={1.5}>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <FormControl fullWidth size="small"><InputLabel>Batch</InputLabel><Select label="Batch" value={form.batch} onChange={(e) => handleFormChange('batch', e.target.value)} sx={{ borderRadius: 2 }}>{BATCH_OPTIONS.map(b => <MenuItem key={b} value={b}>{b}</MenuItem>)}</Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Area" value={form.area} onChange={(e) => handleFormChange('area', e.target.value)} sx={formFieldStyle} /></Grid>
                            <Grid size={12}>
                                <Autocomplete
                                    freeSolo size="small" options={[...new Set(surveiData.map(s => s.namaSekolah).filter(Boolean))]}
                                    value={form.namaSekolah}
                                    onChange={(e, v) => {
                                        handleFormChange('namaSekolah', v || '');
                                        const sv = surveiData.find(s => norm(s.namaSekolah) === norm(v) && (!form.namaKantin || norm(s.kantinName) === norm(form.namaKantin)));
                                        if (sv) { setForm(prev => ({ ...prev, area: sv.area || prev.area, mdTl: sv.namaPersonil || prev.mdTl })); }
                                    }}
                                    renderInput={(params) => <TextField {...params} label="Nama Sekolah" />}
                                    sx={formFieldStyle}
                                />
                            </Grid>
                            <Grid size={12}>
                                <Autocomplete
                                    freeSolo size="small" options={[...new Set(surveiData.filter(s => norm(s.namaSekolah) === norm(form.namaSekolah)).map(s => s.kantinName).filter(Boolean))]}
                                    value={form.namaKantin}
                                    onChange={(e, v) => {
                                        handleFormChange('namaKantin', v || '');
                                        const sv = surveiData.find(s => norm(s.namaSekolah) === norm(form.namaSekolah) && norm(s.kantinName) === norm(v));
                                        if (sv) { setForm(prev => ({ ...prev, area: sv.area || prev.area, mdTl: sv.namaPersonil || prev.mdTl })); }
                                    }}
                                    renderInput={(params) => <TextField {...params} label="Nama Kantin" />}
                                    sx={formFieldStyle}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="MD / TL" value={form.mdTl} onChange={(e) => handleFormChange('mdTl', e.target.value)} sx={formFieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <TextField fullWidth size="small" type="number" label="Total Karton" value={form.totalKarton} onChange={(e) => handleFormChange('totalKarton', e.target.value)} inputProps={{ min: 0 }} sx={formFieldStyle} />
                            </Grid>
                            <Grid size={12}>
                                <Paper sx={{ p: 1.5, borderRadius: 2, bgcolor: (() => { const g = getGradeByKarton(form.totalKarton); return g ? g.bg : '#f8fafc'; })(), border: `1px solid ${(() => { const g = getGradeByKarton(form.totalKarton); return g ? g.border : '#e2e8f0'; })()}` }}>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                                        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#374151' }}>🎁 Reward Otomatis:</Typography>
                                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                            <Chip label={`Grade: ${form.grade || 'BELUM TERPENUHI'}`} size="small" sx={{ fontWeight: 700, bgcolor: '#fff' }} />
                                            <Chip label={`Voucher: ${Number(form.voucher) > 0 ? formatRupiah(form.voucher) : '-'}`} size="small" sx={{ fontWeight: 700, color: '#059669', bgcolor: '#fff' }} />
                                            <Chip label={`Emas: ${Number(form.emas) > 0 ? `${form.emas} gr` : '-'}`} size="small" sx={{ fontWeight: 700, color: '#d97706', bgcolor: '#fff' }} />
                                        </Box>
                                    </Box>
                                </Paper>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" type="number" label="Voucher (Rp)" value={form.voucher} onChange={(e) => handleFormChange('voucher', Number(e.target.value) || 0)} inputProps={{ min: 0 }} sx={formFieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" type="number" label="Emas (gram)" value={form.emas} onChange={(e) => handleFormChange('emas', Number(e.target.value) || 0)} inputProps={{ min: 0, step: 0.5 }} sx={formFieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" type="date" label="Tgl Akhir Periode" value={form.tglAkhirPeriode} onChange={(e) => handleFormChange('tglAkhirPeriode', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={formFieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <FormControl fullWidth size="small"><InputLabel>Status Periode</InputLabel><Select label="Status Periode" value={form.statusPeriode} onChange={(e) => handleFormChange('statusPeriode', e.target.value)} sx={{ borderRadius: 2 }}>{STATUS_OPTIONS.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}</Select></FormControl>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nama Lengkap Pemilik" value={form.namaLengkap} onChange={(e) => handleFormChange('namaLengkap', e.target.value)} sx={formFieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Nama Panggilan" value={form.namaPanggilan} onChange={(e) => handleFormChange('namaPanggilan', e.target.value)} sx={formFieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="No Rek Pegadaian" value={form.noRekPegadaian} onChange={(e) => handleFormChange('noRekPegadaian', e.target.value)} sx={formFieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="No Tlp" value={form.noTlp} onChange={(e) => handleFormChange('noTlp', e.target.value)} sx={formFieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" type="date" label="Plan Visit Simbolis" value={form.planVisit} onChange={(e) => handleFormChange('planVisit', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={formFieldStyle} /></Grid>
                            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Catatan" value={form.catatan} onChange={(e) => handleFormChange('catatan', e.target.value)} sx={formFieldStyle} /></Grid>
                        </Grid>
                    </DialogContent>
                )}

                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    <Button onClick={() => setFormOpen(false)} disabled={formLoading} sx={{ borderRadius: 999, color: '#6b7280' }}>Batal</Button>
                    {formStep === 'form' && (
                        <Button variant="contained" onClick={handleSave} disabled={formLoading} startIcon={formLoading ? <CircularProgress size={16} /> : <Save size={16} />} sx={{ bgcolor: '#7c3aed', '&:hover': { bgcolor: '#6d28d9' }, borderRadius: 999, px: 2.5 }}>
                            {formLoading ? 'Menyimpan...' : 'Simpan Reward'}
                        </Button>
                    )}
                </DialogActions>
            </Dialog>

            {/* DETAIL DIALOG */}
            <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Award size={20} /> Detail Reward</Box>
                    <IconButton size="small" onClick={() => setDetailOpen(false)} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers>
                    {selectedRow && (
                        <Grid container spacing={1.5} sx={{ mt: 0 }}>
                            {REWARD_COLUMNS.map(col => {
                                const v = selectedRow[col.key];
                                if (v === null || v === undefined || v === '') return null;
                                return (
                                    <Grid key={col.key} size={{ xs: col.key === 'namaKantin' || col.key === 'namaSekolah' ? 12 : 6 }}>
                                        <Typography sx={{ fontSize: '0.7rem', color: '#9ca3af', fontWeight: 600 }}>{col.label}</Typography>
                                        <Box sx={{ mt: 0.25 }}>{renderCellValue(col, selectedRow)}</Box>
                                    </Grid>
                                );
                            })}
                        </Grid>
                    )}
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    {!isViewer && <Button onClick={() => { setDetailOpen(false); openEditDialog(selectedRow); }} sx={{ color: '#f59e0b', borderRadius: 999 }}>Edit</Button>}
                    <Button variant="contained" onClick={() => setDetailOpen(false)} sx={{ bgcolor: '#3b82f6', borderRadius: 999 }}>Tutup</Button>
                </DialogActions>
            </Dialog>

            {/* IMPORT DIALOG */}
            <Dialog open={uploadOpen} onClose={() => !uploading && setUploadOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}><CloudUpload size={20} /> Import Reward dari Excel</DialogTitle>
                <DialogContent dividers>
                    {uploadError && <Alert severity="error" sx={{ mb: 1.5 }}>{uploadError}</Alert>}
                    {!previewData.length && !uploading && (
                        <Box>
                            <Alert severity="info" sx={{ mb: 1.5 }}><strong>Panduan:</strong> Download Template → Isi data → Upload. Grade akan dihitung otomatis jika kolom Grade dikosongkan.</Alert>
                            <Box onClick={() => fileInputRef.current?.click()} sx={{ border: '2px dashed #3b82f6', borderRadius: 2, p: 4, textAlign: 'center', bgcolor: 'rgba(59,130,246,0.03)', cursor: 'pointer', '&:hover': { bgcolor: 'rgba(59,130,246,0.06)' } }}>
                                <CloudUpload size={44} color="#3b82f6" style={{ marginBottom: 8 }} />
                                <Typography variant="subtitle1" gutterBottom>Klik untuk pilih file Excel</Typography>
                                <Typography variant="caption" color="text.secondary">Format: .xlsx</Typography>
                                <input ref={fileInputRef} type="file" accept=".xlsx,.xls" style={{ display: 'none' }} onChange={handleFileSelect} />
                            </Box>
                        </Box>
                    )}
                    {previewData.length > 0 && !uploading && (
                        <Box>
                            <Alert severity="success" sx={{ mb: 1.5 }}><strong>{previewData.length} data</strong> terbaca. Cek pratinjau:</Alert>
                            <TableContainer sx={{ maxHeight: 260, border: '1px solid #e5e7eb', borderRadius: 2 }}>
                                <Table size="small" stickyHeader>
                                    <TableHead><TableRow>{['#', 'Batch', 'Kantin', 'Karton', 'Grade', 'Voucher', 'Emas'].map(h => <TableCell key={h} sx={{ bgcolor: '#f9fafb', fontWeight: 600 }}>{h}</TableCell>)}</TableRow></TableHead>
                                    <TableBody>{previewData.slice(0, 20).map((r, i) => (
                                        <TableRow key={i}>
                                            <TableCell>{i + 1}</TableCell><TableCell>{r.batch}</TableCell><TableCell>{r.namaKantin}</TableCell>
                                            <TableCell>{r.totalKarton}</TableCell><TableCell>{r.grade}</TableCell>
                                            <TableCell>{formatRupiah(r.voucher)}</TableCell><TableCell>{r.emas} gr</TableCell>
                                        </TableRow>
                                    ))}</TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}
                    {uploading && <Box sx={{ py: 3 }}><Typography align="center" gutterBottom>Menyimpan ke Firebase...</Typography><LinearProgress variant="determinate" value={uploadProgress} sx={{ my: 2, height: 8, borderRadius: 4 }} /></Box>}
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    <Button onClick={() => setUploadOpen(false)} disabled={uploading} sx={{ borderRadius: 999 }}>Batal</Button>
                    {previewData.length > 0 && !uploading && <Button variant="contained" onClick={handleImportSave} startIcon={<Check size={16} />} sx={{ bgcolor: '#3b82f6', borderRadius: 999 }}>Import {previewData.length} Data</Button>}
                </DialogActions>
            </Dialog>

            {/* COLUMN TOGGLE */}
            <Popover open={columnOpen} anchorEl={columnAnchor} onClose={() => setColumnAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { width: 300, maxHeight: 480, display: 'flex', flexDirection: 'column', borderRadius: 2, border: '1px solid #e5e7eb' } } }}>
                <Box sx={{ p: 1.5, bgcolor: '#7c3aed', color: 'white' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Typography sx={{ fontWeight: 600, fontSize: '0.85rem' }}>Tampilkan Kolom</Typography><IconButton size="small" onClick={() => setColumnAnchor(null)} sx={{ color: 'white' }}><X size={16} /></IconButton></Box>
                </Box>
                <Box sx={{ flex: 1, overflowY: 'auto' }}>
                    {REWARD_COLUMNS.map(col => (
                        <Box key={col.key} onClick={() => toggleColumn(col.key)} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 0.8, cursor: 'pointer', '&:hover': { bgcolor: '#f5f3ff' } }}>
                            <input type="checkbox" checked={visibleKeys.includes(col.key)} onChange={() => toggleColumn(col.key)} style={{ accentColor: '#7c3aed' }} />
                            <Typography sx={{ fontSize: '0.75rem' }}>{col.label}</Typography>
                        </Box>
                    ))}
                </Box>
            </Popover>
        </Box>
    );
}
