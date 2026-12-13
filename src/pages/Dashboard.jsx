import React, { useEffect, useMemo, useState } from 'react';
import {
    Alert, Box, Button, Card, CardContent, Chip, CircularProgress,
    FormControl, Grid, InputLabel, MenuItem, Select, Stack, Table,
    TableBody, TableCell, TableContainer, TableHead, TableRow, TextField,
    Typography
} from '@mui/material';
import {
    Activity, Building2, CheckCircle2, Package, RefreshCw, Truck,
    TrendingDown, ClipboardList, Filter, MapPin, CalendarDays,
    AlertCircle, Clock, CheckCircle, TrendingUp, Target,
    PieChart as PieIcon, BarChart3, LineChart as LineIcon, XCircle
} from 'lucide-react';
import {
    PieChart, Pie, Cell,
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip, ResponsiveContainer, Legend
} from 'recharts';
import { ref, onValue } from 'firebase/database';
import { db } from '../firebase';

const MONTHS = [
    'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
    'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'
];

const PRODUCT_KEYS = {
    uht: ['uhtCokelat', 'uhtCokelatLess', 'uhtStroberi', 'uhtVanila', 'uhtFullCream'],
    botol: ['botolStroberi', 'botolCokelat', 'botolMelon'],
    yogurt: ['yogurtOriginal', 'yogurtBlueberry', 'yogurtStrawberry']
};

const CARTON_SIZE = { uht: 40, botol: 24, yogurt: 24 };

// ===== FIX: Tambah warna header yang konsisten =====
const COLORS = {
    primary: '#2563eb',
    success: '#10b981',
    warning: '#f59e0b',
    danger: '#ef4444',
    info: '#06b6d4',
    purple: '#8b5cf6',
    orange: '#f97316',
    teal: '#14b8a6',
    gray: '#94a3b8',
    headerMain: '#1e40af',     // Biru Indomilk (No, Area, Sekolah, Kantin, Jml PO, KET)
    headerPO: '#1e3a8a',       // Biru tua (PO)
    headerTerkirim: '#0f766e', // Teal tua (PO TERDELIVERY)
    headerGap: '#92400e',      // Coklat tua (GAP)
    bg: {
        primary: 'rgba(37, 99, 235, 0.1)',
        success: 'rgba(16, 185, 129, 0.1)',
        warning: 'rgba(245, 158, 11, 0.1)',
        danger: 'rgba(239, 68, 68, 0.1)',
    }
};

const number = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
};

const normalize = (value) => String(value ?? '').trim().toLowerCase();

const outletKey = (row) =>
    `${normalize(row.namaSekolah)}::${normalize(row.kantinName || row.namaKantin)}`;

const poKey = (row) => normalize(row.nomorPO);

const getArea = (row) => String(row.area || 'AREA BELUM DIISI').trim().toUpperCase();

const sumKeys = (row, keys) =>
    keys.reduce((sum, key) => sum + number(row?.[key]), 0);

const getQty = (row) => ({
    uht: sumKeys(row, PRODUCT_KEYS.uht),
    botol: sumKeys(row, PRODUCT_KEYS.botol),
    yogurt: sumKeys(row, PRODUCT_KEYS.yogurt)
});

const toCartons = (qty, type) => qty / (CARTON_SIZE[type] || 1);

const toDate = (value) => {
    if (!value) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    const raw = String(value).trim();
    let match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (match) {
        const [, d, m, y] = match.map(Number);
        const date = new Date(y, m - 1, d);
        return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
    }
    match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (match) {
        const [, y, m, d] = match.map(Number);
        const date = new Date(y, m - 1, d);
        return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
    }
    const serial = Number(raw);
    if (/^\d{5}(\.\d+)?$/.test(raw) && serial >= 25569 && serial < 60000) {
        return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
    }
    return null;
};

const getDateFor = (row, type) => {
    if (type === 'survey') return toDate(row.tanggal);
    if (type === 'po') return toDate(row.tanggalPembuatanPO || row.tanggal);
    return toDate(row.tanggalPODatang || row.tanggal || row.timestamp);
};

const filterRows = (rows, type, filters) => rows.filter((row) => {
    if (filters.area && getArea(row) !== filters.area) return false;
    const date = getDateFor(row, type);
    if (filters.month || filters.year) {
        if (!date) return false;
        if (filters.month && date.getMonth() + 1 !== Number(filters.month)) return false;
        if (filters.year && date.getFullYear() !== Number(filters.year)) return false;
    }
    if (filters.from) {
        const from = new Date(`${filters.from}T00:00:00`);
        if (date && date < from) return false;
    }
    if (filters.to) {
        const to = new Date(`${filters.to}T23:59:59`);
        if (date && date > to) return false;
    }
    return true;
});

const filterPOByDate = (rows, filters) => rows.filter((row) => {
    if (filters.area && getArea(row) !== filters.area) return false;
    const date = toDate(row.tanggalPembuatanPO || row.tanggal);
    if (filters.month || filters.year) {
        if (!date) return false;
        if (filters.month && date.getMonth() + 1 !== Number(filters.month)) return false;
        if (filters.year && date.getFullYear() !== Number(filters.year)) return false;
    }
    if (filters.poFrom) {
        const from = new Date(`${filters.poFrom}T00:00:00`);
        if (date && date < from) return false;
    }
    if (filters.poTo) {
        const to = new Date(`${filters.poTo}T23:59:59`);
        if (date && date > to) return false;
    }
    return true;
});

const filterDeliveryByDate = (rows, poMap, filters) => rows.filter((row) => {
    const linkedPO = poMap.get(poKey(row));
    if (!linkedPO) return false;
    if (filters.area && getArea(linkedPO) !== filters.area) return false;
    const date = toDate(row.tanggalPODatang || row.tanggal);
    if (filters.month || filters.year) {
        if (!date) return false;
        if (filters.month && date.getMonth() + 1 !== Number(filters.month)) return false;
        if (filters.year && date.getFullYear() !== Number(filters.year)) return false;
    }
    if (filters.deliveryFrom) {
        const from = new Date(`${filters.deliveryFrom}T00:00:00`);
        if (date && date < from) return false;
    }
    if (filters.deliveryTo) {
        const to = new Date(`${filters.deliveryTo}T23:59:59`);
        if (date && date > to) return false;
    }
    return true;
});

const formatNumber = (value, digits = 0) =>
    new Intl.NumberFormat('id-ID', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
    }).format(Number.isFinite(value) ? value : 0);

const formatPcs = (value) => formatNumber(value, 0);
const formatKarton = (value) => formatNumber(value, 2);

const emptyArea = (area) => ({
    area,
    surveyOutlets: new Set(),
    poOutlets: new Set(),
    deliveredOutlets: new Set(),
    poPcs: 0,
    deliveredPcs: 0,
    poCartons: 0,
    deliveredCartons: 0
});

const addQty = (target, row, kind) => {
    const qty = getQty(row);
    const pcs = qty.uht + qty.botol + qty.yogurt;
    const cartons = toCartons(qty.uht, 'uht') + toCartons(qty.botol, 'botol') + toCartons(qty.yogurt, 'yogurt');
    if (kind === 'po') {
        target.poPcs += pcs;
        target.poCartons += cartons;
    } else {
        target.deliveredPcs += pcs;
        target.deliveredCartons += cartons;
    }
};

// ===== BUILD OUTLET DETAIL =====
const buildOutletDetail = (filteredSurvey, filteredPO, filteredDelivery) => {
    const outletMap = new Map();

    filteredSurvey.forEach((row) => {
        const key = outletKey(row);
        if (key === '::') return;
        if (!outletMap.has(key)) {
            outletMap.set(key, {
                area: getArea(row),
                namaSekolah: row.namaSekolah || '-',
                namaKantin: row.kantinName || row.namaKantin || '-',
                po: { uht: 0, botol: 0, yogurt: 0 },
                terkirim: { uht: 0, botol: 0, yogurt: 0 },
                hasPO: false,
                hasDelivery: false,
                poCount: 0,
            });
        }
    });

    filteredPO.forEach((row) => {
        const key = outletKey(row);
        if (key === '::') return;
        if (!outletMap.has(key)) {
            outletMap.set(key, {
                area: getArea(row),
                namaSekolah: row.namaSekolah || '-',
                namaKantin: row.namaKantin || '-',
                po: { uht: 0, botol: 0, yogurt: 0 },
                terkirim: { uht: 0, botol: 0, yogurt: 0 },
                hasPO: false,
                hasDelivery: false,
                poCount: 0,
            });
        }
        const outlet = outletMap.get(key);
        const qty = getQty(row);
        outlet.po.uht += qty.uht;
        outlet.po.botol += qty.botol;
        outlet.po.yogurt += qty.yogurt;
        outlet.hasPO = true;
        outlet.poCount += 1;
    });

    const selectedPOByNumber = new Map(
        filteredPO.filter((row) => poKey(row)).map((row) => [poKey(row), row])
    );
    filteredDelivery.forEach((row) => {
        const linkedPO = selectedPOByNumber.get(poKey(row));
        if (!linkedPO) return;
        const key = outletKey(linkedPO);
        if (!outletMap.has(key)) return;
        const outlet = outletMap.get(key);
        const qty = getQty(row);
        outlet.terkirim.uht += qty.uht;
        outlet.terkirim.botol += qty.botol;
        outlet.terkirim.yogurt += qty.yogurt;
        outlet.hasDelivery = true;
    });

    const rows = [...outletMap.values()].map((o) => {
        const poTotal = o.po.uht + o.po.botol + o.po.yogurt;
        const terkirimTotal = o.terkirim.uht + o.terkirim.botol + o.terkirim.yogurt;
        const gapUht = o.po.uht - o.terkirim.uht;
        const gapBotol = o.po.botol - o.terkirim.botol;
        const gapYogurt = o.po.yogurt - o.terkirim.yogurt;
        const gapTotal = poTotal - terkirimTotal;

        let status = '';
        let ket = '';
        let ketColor = '';
        let rowBg = '';

        if (!o.hasPO) {
            status = 'belumPO';
            ket = 'Kantin belum PO';
            ketColor = '#991b1b';
            rowBg = '#fef2f2';
        } else if (gapTotal > 0 && o.hasDelivery) {
            status = 'belumLengkap';
            ket = `${formatPcs(gapTotal)} PCS belum terdistribusi`;
            ketColor = '#92400e';
            rowBg = '#fffbeb';
        } else if (o.hasPO && !o.hasDelivery) {
            status = 'belumKirim';
            ket = 'Kantin PO belum terdistribusi';
            ketColor = '#92400e';
            rowBg = '#fffbeb';
        } else if (gapTotal === 0 && poTotal > 0) {
            status = 'sudahKirim';
            ket = 'Kantin PO + terdistribusi';
            ketColor = '#065f46';
            rowBg = '#f0fdf4';
        } else if (gapTotal < 0) {
            status = 'overDelivery';
            ket = `Over delivery ${formatPcs(Math.abs(gapTotal))} PCS`;
            ketColor = '#1e40af';
            rowBg = '#eff6ff';
        } else {
            status = 'belumKirim';
            ket = 'Kantin PO belum terdistribusi';
            ketColor = '#92400e';
            rowBg = '#fffbeb';
        }

        return {
            ...o,
            poTotal,
            terkirimTotal,
            gapUht, gapBotol, gapYogurt, gapTotal,
            status, ket, ketColor, rowBg,
        };
    });

    rows.sort((a, b) => a.area.localeCompare(b.area, 'id') || a.namaSekolah.localeCompare(b.namaSekolah, 'id'));
    return rows;
};

// ===== SUMMARY CARD =====
const SummaryCard = ({ icon: Icon, label, value, caption, color = COLORS.primary }) => (
    <Card
        variant="outlined"
        sx={{
            height: '100%',
            borderRadius: 3,
            border: 'none',
            background: `linear-gradient(135deg, ${color}08 0%, ${color}03 100%)`,
            boxShadow: '0 4px 20px rgba(0,0,0,0.04)',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            '&:hover': {
                transform: 'translateY(-4px)',
                boxShadow: `0 12px 32px ${color}20`,
            },
        }}
    >
        <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
            <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1}>
                <Box sx={{ flex: 1 }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        {label}
                    </Typography>
                    <Typography variant="h4" fontWeight={800} sx={{ mt: 1, letterSpacing: '-0.04em', color: '#0f172a', lineHeight: 1.1, fontSize: { xs: '1.75rem', sm: '2rem' } }}>
                        {value}
                    </Typography>
                    {caption && (
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block', fontSize: '0.75rem', lineHeight: 1.4 }}>
                            {caption}
                        </Typography>
                    )}
                </Box>
                <Box
                    sx={{
                        width: 48,
                        height: 48,
                        borderRadius: 3,
                        background: `linear-gradient(135deg, ${color} 0%, ${color}cc 100%)`,
                        color: 'white',
                        display: 'grid',
                        placeItems: 'center',
                        boxShadow: `0 8px 16px ${color}30`,
                        flexShrink: 0,
                    }}
                >
                    <Icon size={24} />
                </Box>
            </Stack>
        </CardContent>
    </Card>
);

// ===== CHART CARD =====
const ChartCard = ({ title, subtitle, icon: Icon, children }) => (
    <Card
        variant="outlined"
        sx={{
            borderRadius: 3,
            border: 'none',
            bgcolor: 'white',
            boxShadow: '0 4px 20px rgba(0,0,0,0.04)',
            height: '100%',
        }}
    >
        <CardContent sx={{ p: 2.5 }}>
            <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
                {Icon && (
                    <Box sx={{ width: 32, height: 32, borderRadius: 2, bgcolor: COLORS.bg.primary, color: COLORS.primary, display: 'grid', placeItems: 'center' }}>
                        <Icon size={16} />
                    </Box>
                )}
                <Typography fontWeight={700} color="#0f172a" sx={{ fontSize: '1rem' }}>
                    {title}
                </Typography>
            </Stack>
            {subtitle && (
                <Typography variant="caption" color="text.secondary" sx={{ ml: 5.5, mb: 1.5, display: 'block' }}>
                    {subtitle}
                </Typography>
            )}
            {children}
        </CardContent>
    </Card>
);

// ===== CUSTOM TOOLTIP =====
const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
        return (
            <Card sx={{ p: 1.5, borderRadius: 2, border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
                <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#0f172a', mb: 0.5 }}>{label}</Typography>
                {payload.map((entry, index) => (
                    <Stack key={index} direction="row" alignItems="center" spacing={1} sx={{ fontSize: '0.72rem' }}>
                        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: entry.color || entry.payload?.fill }} />
                        <Typography color="text.secondary">{entry.name}:</Typography>
                        <Typography fontWeight={700}>{formatNumber(entry.value, entry.value % 1 !== 0 ? 2 : 0)}</Typography>
                    </Stack>
                ))}
            </Card>
        );
    }
    return null;
};

export default function Dashboard() {
    const [surveyData, setSurveyData] = useState([]);
    const [poData, setPoData] = useState([]);
    const [deliveryData, setDeliveryData] = useState([]);
    const [posmData, setPosmData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filters, setFilters] = useState({
        area: '', month: '', year: '', from: '', to: '',
        poFrom: '', poTo: '', deliveryFrom: '', deliveryTo: ''
    });

    const [kantinStatusFilter, setKantinStatusFilter] = useState('all');

    useEffect(() => {
        let ready = { survey: false, po: false, delivery: false, posm: false };
        const finish = (key) => { ready[key] = true; if (Object.values(ready).every(Boolean)) setLoading(false); };
        const subscribe = (path, key, setter) => onValue(
            ref(db, path),
            (snapshot) => {
                const raw = snapshot.val();
                setter(raw ? Object.entries(raw).map(([id, value]) => ({ id, ...value })) : []);
                finish(key);
            },
            (err) => {
                console.error(`Gagal memuat ${path}:`, err);
                setError((prev) => prev || `Gagal memuat data ${path}. Periksa koneksi Firebase.`);
                finish(key);
            }
        );
        const unsubscribers = [
            subscribe('survei_data', 'survey', setSurveyData),
            subscribe('po_data', 'po', setPoData),
            subscribe('po_kirim_data', 'delivery', setDeliveryData),
            subscribe('posm_data', 'posm', setPosmData)
        ];
        return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
    }, []);

    const areaOptions = useMemo(() => {
        const all = [...surveyData, ...poData, ...deliveryData, ...posmData]
            .map(getArea)
            .filter((area) => area && area !== 'AREA BELUM DIISI');
        return [...new Set(all)].sort((a, b) => a.localeCompare(b, 'id'));
    }, [surveyData, poData, deliveryData, posmData]);

    const yearOptions = useMemo(() => {
        const years = [...surveyData, ...poData, ...deliveryData]
            .map((row, index) => {
                const type = index < surveyData.length ? 'survey' :
                    index < surveyData.length + poData.length ? 'po' : 'delivery';
                return getDateFor(row, type)?.getFullYear();
            })
            .filter(Boolean);
        return [...new Set(years)].sort((a, b) => b - a);
    }, [surveyData, poData, deliveryData]);

    const filteredSurvey = useMemo(() => filterRows(surveyData, 'survey', filters), [surveyData, filters]);
    const filteredPO = useMemo(() => filterPOByDate(poData, filters), [poData, filters]);
    const filteredDelivery = useMemo(() => {
        const poMap = new Map(filteredPO.filter((row) => poKey(row)).map((row) => [poKey(row), row]));
        return filterDeliveryByDate(deliveryData, poMap, filters);
    }, [deliveryData, filteredPO, filters]);
    const filteredPOSM = useMemo(() => filterRows(posmData, 'survey', filters), [posmData, filters]);

    const summary = useMemo(() => {
        const areas = new Map();
        const ensure = (area) => { if (!areas.has(area)) areas.set(area, emptyArea(area)); return areas.get(area); };
        filteredSurvey.forEach((row) => {
            const area = ensure(getArea(row));
            const key = outletKey(row);
            if (key !== '::') area.surveyOutlets.add(key);
        });
        filteredPO.forEach((row) => {
            const area = ensure(getArea(row));
            const key = outletKey(row);
            if (key !== '::') area.poOutlets.add(key);
            addQty(area, row, 'po');
        });
        const selectedPOByNumber = new Map(filteredPO.filter((row) => poKey(row)).map((row) => [poKey(row), row]));
        filteredDelivery.forEach((row) => {
            const linkedPO = selectedPOByNumber.get(poKey(row));
            if (!linkedPO) return;
            const area = ensure(getArea(linkedPO));
            const key = outletKey(linkedPO);
            if (key !== '::') area.deliveredOutlets.add(key);
            addQty(area, row, 'delivery');
        });
        const rows = [...areas.values()].map((item) => ({
            ...item,
            totalKantin: item.surveyOutlets.size,
            belumPO: Math.max(item.surveyOutlets.size - item.poOutlets.size, 0),
            sudahPO: item.poOutlets.size,
            poTerkirim: item.deliveredOutlets.size,
            poBelumDistribusi: Math.max(item.poOutlets.size - item.deliveredOutlets.size, 0),
            gapCartons: item.poCartons - item.deliveredCartons,
            gapPcs: item.poPcs - item.deliveredPcs
        })).sort((a, b) => a.area.localeCompare(b.area, 'id'));
        const total = rows.reduce((acc, row) => {
            ['totalKantin', 'belumPO', 'sudahPO', 'poTerkirim', 'poBelumDistribusi', 'poPcs', 'deliveredPcs', 'gapPcs'].forEach((key) => { acc[key] += row[key]; });
            ['poCartons', 'deliveredCartons', 'gapCartons'].forEach((key) => { acc[key] += row[key]; });
            return acc;
        }, { totalKantin: 0, belumPO: 0, sudahPO: 0, poTerkirim: 0, poBelumDistribusi: 0, poPcs: 0, deliveredPcs: 0, gapPcs: 0, poCartons: 0, deliveredCartons: 0, gapCartons: 0 });
        return { rows, total };
    }, [filteredSurvey, filteredPO, filteredDelivery]);

    const outletDetailAll = useMemo(() => buildOutletDetail(filteredSurvey, filteredPO, filteredDelivery), [filteredSurvey, filteredPO, filteredDelivery]);

    const outletDetail = useMemo(() => {
        if (kantinStatusFilter === 'all') return outletDetailAll;
        if (kantinStatusFilter === 'gap') {
            return outletDetailAll.filter(o => o.status === 'belumLengkap');
        }
        return outletDetailAll.filter(o => o.status === kantinStatusFilter);
    }, [outletDetailAll, kantinStatusFilter]);

    const outletTotal = useMemo(() => {
        const t = { poUht: 0, poBotol: 0, poYogurt: 0, poTotal: 0, terkirimUht: 0, terkirimBotol: 0, terkirimYogurt: 0, terkirimTotal: 0, gapUht: 0, gapBotol: 0, gapYogurt: 0, gapTotal: 0, belumPO: 0, belumKirim: 0, sudahKirim: 0, overDelivery: 0, belumLengkap: 0 };
        outletDetail.forEach((o) => {
            t.poUht += o.po.uht; t.poBotol += o.po.botol; t.poYogurt += o.po.yogurt;
            t.poTotal += o.po.uht + o.po.botol + o.po.yogurt;
            t.terkirimUht += o.terkirim.uht; t.terkirimBotol += o.terkirim.botol; t.terkirimYogurt += o.terkirim.yogurt;
            t.terkirimTotal += o.terkirim.uht + o.terkirim.botol + o.terkirim.yogurt;
            t.gapUht += o.gapUht; t.gapBotol += o.gapBotol; t.gapYogurt += o.gapYogurt; t.gapTotal += o.gapTotal;
            if (o.status === 'belumPO') t.belumPO++;
            else if (o.status === 'belumKirim') t.belumKirim++;
            else if (o.status === 'belumLengkap') t.belumLengkap++;
            else if (o.status === 'sudahKirim') t.sudahKirim++;
            else if (o.status === 'overDelivery') t.overDelivery++;
        });
        return t;
    }, [outletDetail]);

    const posmStats = useMemo(() => {
        const isInstalled = (value) => ['terpasang', 'ya', 'yes', '1'].includes(normalize(value));
        return {
            total: filteredPOSM.length,
            sticker: filteredPOSM.filter((row) => isInstalled(row.stikerChiller)).length,
            banner: filteredPOSM.filter((row) => isInstalled(row.bannerKantin)).length,
            tablecloth: filteredPOSM.filter((row) => isInstalled(row.taplakMeja)).length,
            floormat: filteredPOSM.filter((row) => isInstalled(row.floorMat)).length
        };
    }, [filteredPOSM]);

    // ===== CHART DATA =====
    const statusChartData = useMemo(() => [
        { name: 'Sudah Kirim', value: outletTotal.sudahKirim, color: COLORS.success },
        { name: 'Belum Lengkap', value: outletTotal.belumLengkap, color: COLORS.warning },
        { name: 'Belum Kirim', value: outletTotal.belumKirim, color: COLORS.orange },
        { name: 'Belum PO', value: outletTotal.belumPO, color: COLORS.danger },
        { name: 'Over Delivery', value: outletTotal.overDelivery, color: COLORS.info },
    ].filter(d => d.value > 0), [outletTotal]);

    const productChartData = useMemo(() => [
        { name: 'UHT', PO: outletTotal.poUht, Terkirim: outletTotal.terkirimUht },
        { name: 'Botol', PO: outletTotal.poBotol, Terkirim: outletTotal.terkirimBotol },
        { name: 'Yogurt', PO: outletTotal.poYogurt, Terkirim: outletTotal.terkirimYogurt },
    ], [outletTotal]);

    const topAreaData = useMemo(() => {
        const areaMap = new Map();
        outletDetailAll.forEach(o => {
            if (!areaMap.has(o.area)) areaMap.set(o.area, { area: o.area, PO: 0, Terkirim: 0 });
            const d = areaMap.get(o.area);
            d.PO += o.poTotal;
            d.Terkirim += o.terkirimTotal;
        });
        return [...areaMap.values()]
            .sort((a, b) => b.PO - a.PO)
            .slice(0, 5);
    }, [outletDetailAll]);

    const slDistributionData = useMemo(() => {
        const withPO = outletDetailAll.filter(o => o.poTotal > 0);
        const excellent = withPO.filter(o => (o.terkirimTotal / o.poTotal) * 100 >= 95).length;
        const good = withPO.filter(o => { const s = (o.terkirimTotal / o.poTotal) * 100; return s >= 80 && s < 95; }).length;
        const warning = withPO.filter(o => { const s = (o.terkirimTotal / o.poTotal) * 100; return s >= 60 && s < 80; }).length;
        const critical = withPO.filter(o => (o.terkirimTotal / o.poTotal) * 100 < 60).length;
        return [
            { name: 'Excellent', value: excellent, color: COLORS.success },
            { name: 'Good', value: good, color: COLORS.primary },
            { name: 'Warning', value: warning, color: COLORS.warning },
            { name: 'Critical', value: critical, color: COLORS.danger },
        ].filter(d => d.value > 0);
    }, [outletDetailAll]);

    const overallSL = useMemo(() => {
        if (outletTotal.poTotal === 0) return 0;
        return Math.round((outletTotal.terkirimTotal / outletTotal.poTotal) * 100);
    }, [outletTotal]);

    const slColor = overallSL >= 95 ? COLORS.success : overallSL >= 80 ? COLORS.primary : overallSL >= 60 ? COLORS.warning : COLORS.danger;
    const slLabel = overallSL >= 95 ? 'Excellent' : overallSL >= 80 ? 'Good' : overallSL >= 60 ? 'Warning' : 'Critical';

    const slDonutData = useMemo(() => [
        { name: 'Service Level', value: overallSL, color: slColor },
        { name: 'Belum Terkirim', value: Math.max(0, 100 - overallSL), color: '#f1f5f9' },
    ], [overallSL, slColor]);

    const updateFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));
    const resetFilters = () => setFilters({ area: '', month: '', year: '', from: '', to: '', poFrom: '', poTo: '', deliveryFrom: '', deliveryTo: '' });
    const filterCount = Object.values(filters).filter(Boolean).length;

    if (loading) {
        return (
            <Box sx={{ minHeight: 300, display: 'grid', placeItems: 'center' }}>
                <Stack alignItems="center" spacing={1.5}>
                    <CircularProgress sx={{ color: COLORS.primary }} />
                    <Typography color="text.secondary" fontSize="0.85rem">Memuat dashboard...</Typography>
                </Stack>
            </Box>
        );
    }

    return (
        <Box sx={{ p: { xs: 1.5, md: 3 }, bgcolor: '#f8fafc', minHeight: '100vh' }}>
            {/* HEADER */}
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} spacing={1.5} sx={{ mb: 3 }}>
                <Box>
                    <Typography variant="h5" fontWeight={800} color="#0f172a" sx={{ display: 'flex', alignItems: 'center', gap: 1.25, letterSpacing: '-0.02em' }}>
                        <Box sx={{ width: 44, height: 44, borderRadius: 3, background: `linear-gradient(135deg, ${COLORS.primary} 0%, ${COLORS.purple} 100%)`, color: 'white', display: 'grid', placeItems: 'center', boxShadow: `0 8px 16px ${COLORS.primary}40` }}>
                            <Activity size={24} />
                        </Box>
                        Dashboard Program Kantin Indomilk
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, ml: 0.5 }}>
                        Ringkasan survey, PO, pengiriman, dan pemasangan POSM.
                    </Typography>
                </Box>
                <Button variant="outlined" startIcon={<RefreshCw size={16} />} onClick={() => window.location.reload()} sx={{ borderRadius: 2.5, alignSelf: { xs: 'flex-start', sm: 'auto' }, borderColor: '#cbd5e1', color: '#475569', textTransform: 'none', fontWeight: 600, px: 2, '&:hover': { borderColor: COLORS.primary, color: COLORS.primary, bgcolor: COLORS.bg.primary } }}>
                    Refresh
                </Button>
            </Stack>

            {error && <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

            {/* FILTER CARD */}
            <Card variant="outlined" sx={{ mb: 3, borderRadius: 3, border: 'none', bgcolor: 'white', boxShadow: '0 4px 20px rgba(0,0,0,0.04)' }}>
                <CardContent sx={{ p: 2.5 }}>
                    <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
                        <Box sx={{ width: 32, height: 32, borderRadius: 2, bgcolor: COLORS.bg.primary, color: COLORS.primary, display: 'grid', placeItems: 'center' }}>
                            <Filter size={16} />
                        </Box>
                        <Typography fontWeight={700} color="#0f172a" sx={{ fontSize: '0.95rem' }}>Filter Dashboard</Typography>
                        <Chip size="small" label={`${filterCount} filter aktif`} sx={{ bgcolor: filterCount > 0 ? COLORS.primary : '#f1f5f9', color: filterCount > 0 ? 'white' : '#64748b', fontWeight: 600, height: 22 }} />
                    </Stack>

                    <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', mb: 1, textTransform: 'uppercase', letterSpacing: '0.05em' }}>🔍 Filter Umum</Typography>
                    <Grid container spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
                        <Grid size={{ xs: 12, sm: 6, md: 2.4 }}>
                            <FormControl fullWidth size="small">
                                <InputLabel id="filter-area-label">Area</InputLabel>
                                <Select labelId="filter-area-label" value={filters.area} label="Area" onChange={(e) => updateFilter('area', e.target.value)}>
                                    <MenuItem value="">Semua Area</MenuItem>
                                    {areaOptions.map((area) => <MenuItem key={area} value={area}><Stack direction="row" alignItems="center" spacing={1}><MapPin size={14} /><span>{area}</span></Stack></MenuItem>)}
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6, md: 2.2 }}>
                            <FormControl fullWidth size="small">
                                <InputLabel id="filter-month-label">Bulan</InputLabel>
                                <Select labelId="filter-month-label" value={filters.month} label="Bulan" onChange={(e) => updateFilter('month', e.target.value)}>
                                    <MenuItem value="">Semua Bulan</MenuItem>
                                    {MONTHS.map((month, index) => <MenuItem key={month} value={String(index + 1)}>{month}</MenuItem>)}
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6, md: 1.6 }}>
                            <FormControl fullWidth size="small">
                                <InputLabel id="filter-year-label">Tahun</InputLabel>
                                <Select labelId="filter-year-label" value={filters.year} label="Tahun" onChange={(e) => updateFilter('year', e.target.value)}>
                                    <MenuItem value="">Semua Tahun</MenuItem>
                                    {yearOptions.map((year) => <MenuItem key={year} value={String(year)}>{year}</MenuItem>)}
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                            <TextField fullWidth size="small" type="date" label="Dari Tanggal" value={filters.from} onChange={(e) => updateFilter('from', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                            <TextField fullWidth size="small" type="date" label="Sampai Tanggal" value={filters.to} onChange={(e) => updateFilter('to', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                        </Grid>
                    </Grid>

                    <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: COLORS.primary, mb: 1, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <Package size={14} /> Filter PO
                    </Typography>
                    <Grid container spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
                        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                            <TextField fullWidth size="small" type="date" label="PO Dari Tanggal" value={filters.poFrom} onChange={(e) => updateFilter('poFrom', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                            <TextField fullWidth size="small" type="date" label="PO Sampai Tanggal" value={filters.poTo} onChange={(e) => updateFilter('poTo', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                        </Grid>
                    </Grid>

                    <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: COLORS.teal, mb: 1, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <Truck size={14} /> Filter PO Kirim
                    </Typography>
                    <Grid container spacing={1.5} alignItems="center">
                        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                            <TextField fullWidth size="small" type="date" label="Kirim Dari Tanggal" value={filters.deliveryFrom} onChange={(e) => updateFilter('deliveryFrom', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                            <TextField fullWidth size="small" type="date" label="Kirim Sampai Tanggal" value={filters.deliveryTo} onChange={(e) => updateFilter('deliveryTo', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                            <Button fullWidth variant="outlined" onClick={resetFilters} startIcon={<RefreshCw size={14} />} sx={{ height: 40, borderRadius: 2.5, borderColor: COLORS.danger, color: COLORS.danger, textTransform: 'none', fontWeight: 600, '&:hover': { borderColor: '#dc2626', bgcolor: '#fef2f2' } }}>Reset</Button>
                        </Grid>
                    </Grid>
                </CardContent>
            </Card>

            {/* SUMMARY CARDS */}
            <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}><SummaryCard icon={Building2} label="Total Kantin" value={formatNumber(summary.total.totalKantin)} caption="Kantin unik dari data survei" color={COLORS.primary} /></Grid>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}><SummaryCard icon={ClipboardList} label="Kantin Sudah PO" value={formatNumber(summary.total.sudahPO)} caption={`${formatNumber(summary.total.belumPO)} kantin belum PO`} color={COLORS.success} /></Grid>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}><SummaryCard icon={Truck} label="Kantin PO Terkirim" value={formatNumber(summary.total.poTerkirim)} caption={`${formatNumber(summary.total.poBelumDistribusi)} PO belum terdistribusi`} color={COLORS.teal} /></Grid>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}><SummaryCard icon={Package} label="Total PO" value={`${formatNumber(summary.total.poCartons, 2)} krt`} caption={`${formatNumber(summary.total.poPcs)} PCS`} color={COLORS.purple} /></Grid>
            </Grid>

            {/* CHARTS ROW 1 */}
            <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid size={{ xs: 12, md: 4 }}>
                    <ChartCard title="Status Distribusi" subtitle={`${outletDetailAll.length} total kantin`} icon={PieIcon}>
                        <Box sx={{ height: 280, position: 'relative' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={statusChartData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={60}
                                        outerRadius={90}
                                        paddingAngle={3}
                                        dataKey="value"
                                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                        labelLine={false}
                                        labelStyle={{ fontSize: 10, fill: '#475569' }}
                                    >
                                        {statusChartData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.color} />
                                        ))}
                                    </Pie>
                                    <ReTooltip content={<CustomTooltip />} />
                                </PieChart>
                            </ResponsiveContainer>
                            <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center', pointerEvents: 'none' }}>
                                <Typography sx={{ fontSize: '0.7rem', color: '#94a3b8' }}>Total</Typography>
                                <Typography sx={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>{outletDetailAll.length}</Typography>
                            </Box>
                        </Box>
                        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
                            {statusChartData.map((d, i) => (
                                <Chip key={i} size="small" label={`${d.name}: ${d.value}`} sx={{ bgcolor: `${d.color}15`, color: d.color, fontWeight: 600, fontSize: '0.7rem', height: 22 }} />
                            ))}
                        </Stack>
                    </ChartCard>
                </Grid>

                <Grid size={{ xs: 12, md: 4 }}>
                    <ChartCard title="Overall Service Level" subtitle="Rata-rata pengiriman vs PO" icon={Target}>
                        <Box sx={{ height: 280, position: 'relative' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={slDonutData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={85}
                                        outerRadius={110}
                                        startAngle={90}
                                        endAngle={-270}
                                        dataKey="value"
                                        stroke="none"
                                        isAnimationActive={true}
                                        animationDuration={800}
                                    >
                                        {slDonutData.map((entry, index) => (
                                            <Cell key={`sl-${index}`} fill={entry.color} />
                                        ))}
                                    </Pie>
                                </PieChart>
                            </ResponsiveContainer>
                            <Box sx={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                                <Typography sx={{ fontSize: '2.6rem', fontWeight: 800, color: slColor, lineHeight: 1 }}>
                                    {overallSL}%
                                </Typography>
                                <Chip
                                    size="small"
                                    label={slLabel}
                                    sx={{ mt: 0.75, bgcolor: `${slColor}15`, color: slColor, fontWeight: 700, height: 24 }}
                                />
                            </Box>
                        </Box>
                        <Box sx={{ my: 1.5, borderTop: '1px solid #f1f5f9' }} />
                        <Grid container spacing={1}>
                            <Grid size={6}>
                                <Box sx={{ p: 1.5, bgcolor: COLORS.bg.success, borderRadius: 2, textAlign: 'center' }}>
                                    <Typography sx={{ fontSize: '0.7rem', color: '#64748b' }}>PO</Typography>
                                    <Typography sx={{ fontSize: '1.1rem', fontWeight: 700, color: COLORS.success }}>{formatPcs(outletTotal.poTotal)}</Typography>
                                </Box>
                            </Grid>
                            <Grid size={6}>
                                <Box sx={{ p: 1.5, bgcolor: COLORS.bg.primary, borderRadius: 2, textAlign: 'center' }}>
                                    <Typography sx={{ fontSize: '0.7rem', color: '#64748b' }}>Terkirim</Typography>
                                    <Typography sx={{ fontSize: '1.1rem', fontWeight: 700, color: COLORS.primary }}>{formatPcs(outletTotal.terkirimTotal)}</Typography>
                                </Box>
                            </Grid>
                        </Grid>
                    </ChartCard>
                </Grid>

                <Grid size={{ xs: 12, md: 4 }}>
                    <ChartCard title="Qty per Kategori Produk" subtitle="PO vs Terkirim (PCS)" icon={BarChart3}>
                        <Box sx={{ height: 280 }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={productChartData} barGap={8}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                    <ReTooltip content={<CustomTooltip />} cursor={{ fill: '#f1f5f9' }} />
                                    <Legend wrapperStyle={{ fontSize: '0.75rem' }} />
                                    <Bar dataKey="PO" fill={COLORS.primary} radius={[8, 8, 0, 0]} />
                                    <Bar dataKey="Terkirim" fill={COLORS.success} radius={[8, 8, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </Box>
                        <Stack direction="row" justifyContent="space-around" sx={{ mt: 1, pt: 1, borderTop: '1px solid #f1f5f9' }}>
                            <Box textAlign="center">
                                <Typography sx={{ fontSize: '0.7rem', color: '#94a3b8' }}>Total PO</Typography>
                                <Typography sx={{ fontSize: '1rem', fontWeight: 700, color: COLORS.primary }}>{formatPcs(outletTotal.poTotal)}</Typography>
                            </Box>
                            <Box textAlign="center">
                                <Typography sx={{ fontSize: '0.7rem', color: '#94a3b8' }}>Total Kirim</Typography>
                                <Typography sx={{ fontSize: '1rem', fontWeight: 700, color: COLORS.success }}>{formatPcs(outletTotal.terkirimTotal)}</Typography>
                            </Box>
                            <Box textAlign="center">
                                <Typography sx={{ fontSize: '0.7rem', color: '#94a3b8' }}>Gap</Typography>
                                <Typography sx={{ fontSize: '1rem', fontWeight: 700, color: outletTotal.gapTotal > 0 ? COLORS.danger : COLORS.success }}>
                                    {outletTotal.gapTotal > 0 ? '+' : ''}{formatPcs(outletTotal.gapTotal)}
                                </Typography>
                            </Box>
                        </Stack>
                    </ChartCard>
                </Grid>
            </Grid>

            {/* CHARTS ROW 2 */}
            <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid size={{ xs: 12, md: 7 }}>
                    <ChartCard title="Top 5 Area by PO Volume" subtitle="Perbandingan PO vs Terkirim per area" icon={Building2}>
                        <Box sx={{ height: 300 }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={topAreaData} layout="vertical" barGap={4}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                                    <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                    <YAxis dataKey="area" type="category" tick={{ fontSize: 12, fill: '#0f172a', fontWeight: 600 }} axisLine={false} tickLine={false} width={80} />
                                    <ReTooltip content={<CustomTooltip />} cursor={{ fill: '#f1f5f9' }} />
                                    <Legend wrapperStyle={{ fontSize: '0.75rem' }} />
                                    <Bar dataKey="PO" fill={COLORS.primary} radius={[0, 8, 8, 0]} />
                                    <Bar dataKey="Terkirim" fill={COLORS.success} radius={[0, 8, 8, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </Box>
                    </ChartCard>
                </Grid>

                <Grid size={{ xs: 12, md: 5 }}>
                    <ChartCard title="Service Level Distribution" subtitle="Kategorisasi performa pengiriman" icon={LineIcon}>
                        <Box sx={{ height: 300 }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={slDistributionData}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                    <ReTooltip content={<CustomTooltip />} cursor={{ fill: '#f1f5f9' }} />
                                    <Bar dataKey="value" name="Jumlah Kantin" radius={[8, 8, 0, 0]}>
                                        {slDistributionData.map((entry, index) => (
                                            <Cell key={`sl-cell-${index}`} fill={entry.color} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </Box>
                        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
                            {slDistributionData.map((d, i) => (
                                <Chip key={i} size="small" label={`${d.name}: ${d.value}`} sx={{ bgcolor: `${d.color}15`, color: d.color, fontWeight: 600, fontSize: '0.7rem', height: 22 }} />
                            ))}
                        </Stack>
                    </ChartCard>
                </Grid>
            </Grid>

            {/* TABEL SUMMARY PER AREA */}
            <Card variant="outlined" sx={{ borderRadius: 3, border: 'none', bgcolor: 'white', mb: 3, boxShadow: '0 4px 20px rgba(0,0,0,0.04)' }}>
                <CardContent sx={{ p: 2.5 }}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1} sx={{ mb: 2 }}>
                        <Box>
                            <Typography fontWeight={800} color="#0f172a" sx={{ fontSize: '1.1rem', letterSpacing: '-0.02em' }}>Summary PO & Distribusi per Area</Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.25, display: 'block' }}>Karton dihitung dari konversi PCS per kategori produk.</Typography>
                        </Box>
                        <Chip size="small" color="primary" variant="outlined" label={`${summary.rows.length} area`} sx={{ alignSelf: 'center', fontWeight: 600 }} />
                    </Stack>
                    <TableContainer sx={{ overflowX: 'auto', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                        <Table size="small" sx={{ minWidth: 1120, '& th': { bgcolor: COLORS.primary, color: '#fff', fontWeight: 700, fontSize: 11, textAlign: 'center', whiteSpace: 'normal', lineHeight: 1.25, py: 1.5, letterSpacing: '0.02em' }, '& td': { fontSize: 12, whiteSpace: 'nowrap', py: 1.25 }, '& tbody tr:hover': { bgcolor: '#f8fafc' } }}>
                            <TableHead>
                                <TableRow>
                                    <TableCell>No</TableCell><TableCell>Area</TableCell><TableCell>Total Kantin</TableCell>
                                    <TableCell>Kantin Belum PO</TableCell><TableCell>Kantin Sudah PO</TableCell>
                                    <TableCell>Kantin PO + Terkirim</TableCell><TableCell>Kantin PO Belum Terdistribusi</TableCell>
                                    <TableCell>PO (Karton)</TableCell><TableCell>Terdelivery (Karton)</TableCell><TableCell>Gap PO (Karton)</TableCell>
                                    <TableCell>PO (PCS)</TableCell><TableCell>Terdelivery (PCS)</TableCell><TableCell>Gap (PCS)</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {summary.rows.map((row, index) => (
                                    <TableRow key={row.area} hover>
                                        <TableCell align="center" sx={{ color: '#64748b', fontWeight: 600 }}>{index + 1}</TableCell>
                                        <TableCell sx={{ fontWeight: 700, color: COLORS.primary, fontSize: 13 }}>{row.area}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>{formatNumber(row.totalKantin)}</TableCell>
                                        <TableCell align="right" sx={{ bgcolor: '#fef2f2', color: '#991b1b', fontWeight: 700, fontSize: 12 }}>{formatNumber(row.belumPO)}</TableCell>
                                        <TableCell align="right" sx={{ bgcolor: '#f0fdf4', color: '#166534', fontWeight: 700, fontSize: 12 }}>{formatNumber(row.sudahPO)}</TableCell>
                                        <TableCell align="right" sx={{ bgcolor: '#ecfdf5', color: '#065f46', fontWeight: 700, fontSize: 12 }}>{formatNumber(row.poTerkirim)}</TableCell>
                                        <TableCell align="right" sx={{ bgcolor: '#fef3c7', color: '#92400e', fontWeight: 700, fontSize: 12 }}>{formatNumber(row.poBelumDistribusi)}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>{formatNumber(row.poCartons, 2)}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>{formatNumber(row.deliveredCartons, 2)}</TableCell>
                                        <TableCell align="right" sx={{ bgcolor: '#fff7ed', color: '#9a3412', fontWeight: 700, fontSize: 12 }}>{formatNumber(row.gapCartons, 2)}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>{formatNumber(row.poPcs)}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>{formatNumber(row.deliveredPcs)}</TableCell>
                                        <TableCell align="right" sx={{ bgcolor: '#fff7ed', color: '#9a3412', fontWeight: 700, fontSize: 12 }}>{formatNumber(row.gapPcs)}</TableCell>
                                    </TableRow>
                                ))}
                                {summary.rows.length === 0 && <TableRow><TableCell colSpan={13} align="center" sx={{ py: 4, color: '#94a3b8' }}>Tidak ada data untuk filter ini.</TableCell></TableRow>}
                                <TableRow sx={{ '& td': { fontWeight: 800, bgcolor: '#f1f5f9', borderTop: '2px solid #cbd5e1', fontSize: 13 } }}>
                                    <TableCell colSpan={2} align="center" sx={{ color: COLORS.primary }}>TOTAL</TableCell>
                                    <TableCell align="right">{formatNumber(summary.total.totalKantin)}</TableCell>
                                    <TableCell align="right">{formatNumber(summary.total.belumPO)}</TableCell>
                                    <TableCell align="right">{formatNumber(summary.total.sudahPO)}</TableCell>
                                    <TableCell align="right">{formatNumber(summary.total.poTerkirim)}</TableCell>
                                    <TableCell align="right">{formatNumber(summary.total.poBelumDistribusi)}</TableCell>
                                    <TableCell align="right">{formatNumber(summary.total.poCartons, 2)}</TableCell>
                                    <TableCell align="right">{formatNumber(summary.total.deliveredCartons, 2)}</TableCell>
                                    <TableCell align="right">{formatNumber(summary.total.gapCartons, 2)}</TableCell>
                                    <TableCell align="right">{formatNumber(summary.total.poPcs)}</TableCell>
                                    <TableCell align="right">{formatNumber(summary.total.deliveredPcs)}</TableCell>
                                    <TableCell align="right">{formatNumber(summary.total.gapPcs)}</TableCell>
                                </TableRow>
                            </TableBody>
                        </Table>
                    </TableContainer>
                </CardContent>
            </Card>

            {/* ===== TABEL DETAIL PER KANTIN — VERSI IDEAL ===== */}
            <Card variant="outlined" sx={{ borderRadius: 3, border: 'none', bgcolor: 'white', mb: 3, boxShadow: '0 4px 20px rgba(0,0,0,0.04)' }}>
                <CardContent sx={{ p: 2.5 }}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1} sx={{ mb: 2 }}>
                        <Box>
                            <Typography fontWeight={800} color="#0f172a" sx={{ fontSize: '1.1rem', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 1 }}>
                                <ClipboardList size={20} color={COLORS.primary} />
                                Detail PO per Kantin
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.25, display: 'block' }}>
                                Breakdown jumlah order vs pengiriman per kategori produk.
                            </Typography>
                        </Box>
                        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                            <Chip size="small" label={`${outletDetail.length} kantin`} color="primary" variant="outlined" sx={{ fontWeight: 600 }} />
                            <Chip size="small" icon={<XCircle size={14} />} label={`${outletTotal.belumPO} belum PO`} sx={{ bgcolor: '#fef2f2', color: '#991b1b', fontWeight: 600, borderColor: '#fecaca' }} />
                            <Chip size="small" icon={<Clock size={14} />} label={`${outletTotal.belumKirim} belum kirim`} sx={{ bgcolor: '#fffbeb', color: '#92400e', fontWeight: 600, borderColor: '#fde68a' }} />
                            <Chip size="small" icon={<Clock size={14} />} label={`${outletTotal.belumLengkap} belum lengkap`} sx={{ bgcolor: '#fffbeb', color: '#92400e', fontWeight: 600, borderColor: '#fde68a' }} />
                            <Chip size="small" icon={<CheckCircle size={14} />} label={`${outletTotal.sudahKirim} sudah kirim`} sx={{ bgcolor: '#f0fdf4', color: '#065f46', fontWeight: 600, borderColor: '#bbf7d0' }} />
                            <Chip size="small" icon={<TrendingUp size={14} />} label={`${outletTotal.overDelivery} over`} sx={{ bgcolor: '#eff6ff', color: '#1e40af', fontWeight: 600, borderColor: '#bfdbfe' }} />
                        </Stack>
                    </Stack>

                    {/* Filter Status */}
                    <Box sx={{ mb: 2, p: 2, bgcolor: '#f8fafc', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', mb: 1.5, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <Filter size={14} /> Filter Status Kantin
                        </Typography>
                        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
                            {[
                                { key: 'all', label: 'Semua', icon: Building2, color: COLORS.primary },
                                { key: 'belumPO', label: 'Belum PO', icon: XCircle, color: COLORS.danger },
                                { key: 'belumKirim', label: 'Belum Kirim', icon: Clock, color: COLORS.orange },
                                { key: 'belumLengkap', label: 'Belum Lengkap', icon: Clock, color: COLORS.warning },
                                { key: 'sudahKirim', label: 'Sudah Kirim', icon: CheckCircle, color: COLORS.success },
                                { key: 'overDelivery', label: 'Over', icon: TrendingUp, color: COLORS.info },
                                { key: 'gap', label: 'GAP', icon: AlertCircle, color: '#dc2626' },
                            ].map((f) => {
                                const FIcon = f.icon;
                                const isActive = kantinStatusFilter === f.key;
                                return (
                                    <Chip
                                        key={f.key}
                                        label={f.label}
                                        onClick={() => setKantinStatusFilter(f.key)}
                                        icon={<FIcon size={14} />}
                                        sx={{
                                            bgcolor: isActive ? f.color : 'white',
                                            color: isActive ? 'white' : f.color,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                            '&:hover': { bgcolor: isActive ? f.color : `${f.color}10` },
                                            borderColor: f.color,
                                        }}
                                        variant={isActive ? 'filled' : 'outlined'}
                                    />
                                );
                            })}
                        </Stack>
                    </Box>

                    {/* ===== TABEL DETAIL IDEAL ===== */}
                    <TableContainer
                        sx={{
                            overflow: 'auto',
                            borderRadius: 2.5,
                            border: '1px solid #e2e8f0',
                            maxHeight: 600,
                            // WAJIB: borderCollapse separate agar sticky cell punya background sendiri
                            '& table': { borderCollapse: 'separate', borderSpacing: 0 },
                        }}
                    >
                        <Table
                            size="small"
                            sx={{
                                minWidth: 1600,
                                '& th': {
                                    fontWeight: 700,
                                    fontSize: 10,
                                    textAlign: 'center',
                                    whiteSpace: 'normal',
                                    lineHeight: 1.2,
                                    py: 1.2,
                                    letterSpacing: '0.02em',
                                    borderBottom: '1px solid rgba(255,255,255,0.2)',
                                    // WAJIB: semua th sticky top
                                    position: 'sticky',
                                    top: 0,
                                    zIndex: 2,
                                    color: '#fff',
                                },
                                '& td': { fontSize: 11, whiteSpace: 'nowrap', py: 1 },
                                '& tbody tr:hover': { bgcolor: '#f8fafc' },
                            }}
                        >
                            <TableHead>
                                {/* BARIS 1: Header Utama */}
                                <TableRow>
                                    <TableCell
                                        rowSpan={2}
                                        sx={{
                                            minWidth: 50,
                                            textAlign: 'center',
                                            bgcolor: COLORS.headerMain,
                                            position: 'sticky',
                                            top: 0,
                                            zIndex: 5,
                                        }}
                                    >
                                        No
                                    </TableCell>
                                    <TableCell
                                        rowSpan={2}
                                        sx={{
                                            minWidth: 90,
                                            textAlign: 'center',
                                            bgcolor: COLORS.headerMain,
                                            position: 'sticky',
                                            top: 0,
                                            zIndex: 5,
                                        }}
                                    >
                                        Area
                                    </TableCell>
                                    <TableCell
                                        rowSpan={2}
                                        sx={{
                                            minWidth: 180,
                                            textAlign: 'left',
                                            bgcolor: COLORS.headerMain,
                                            position: 'sticky',
                                            top: 0,
                                            zIndex: 5,
                                        }}
                                    >
                                        Nama Sekolah
                                    </TableCell>
                                    <TableCell
                                        rowSpan={2}
                                        sx={{
                                            minWidth: 180,
                                            textAlign: 'left',
                                            bgcolor: COLORS.headerMain,
                                            position: 'sticky',
                                            top: 0,
                                            zIndex: 5,
                                        }}
                                    >
                                        Nama Kantin
                                    </TableCell>
                                    <TableCell
                                        rowSpan={2}
                                        sx={{
                                            minWidth: 60,
                                            bgcolor: COLORS.headerMain,
                                            position: 'sticky',
                                            top: 0,
                                            zIndex: 5,
                                        }}
                                    >
                                        Jml PO
                                    </TableCell>
                                    <TableCell
                                        colSpan={8}
                                        sx={{
                                            bgcolor: COLORS.headerPO,
                                            position: 'sticky',
                                            top: 0,
                                            zIndex: 2,
                                            fontSize: 11,
                                            letterSpacing: '0.05em',
                                        }}
                                    >
                                        PO
                                    </TableCell>
                                    <TableCell
                                        colSpan={8}
                                        sx={{
                                            bgcolor: COLORS.headerTerkirim,
                                            position: 'sticky',
                                            top: 0,
                                            zIndex: 2,
                                            fontSize: 11,
                                            letterSpacing: '0.05em',
                                        }}
                                    >
                                        PO TERDELIVERY
                                    </TableCell>
                                    <TableCell
                                        colSpan={8}
                                        sx={{
                                            bgcolor: COLORS.headerGap,
                                            position: 'sticky',
                                            top: 0,
                                            zIndex: 2,
                                            fontSize: 11,
                                            letterSpacing: '0.05em',
                                        }}
                                    >
                                        GAP (PO - TERDELIVERY)
                                    </TableCell>
                                    <TableCell
                                        rowSpan={2}
                                        sx={{
                                            minWidth: 240,
                                            textAlign: 'left',
                                            bgcolor: COLORS.headerMain,
                                            position: 'sticky',
                                            top: 0,
                                            zIndex: 5,
                                        }}
                                    >
                                        KET
                                    </TableCell>
                                </TableRow>

                                {/* BARIS 2: Sub-Header */}
                                <TableRow>
                                    {['UHT PCS', 'UHT KRT', 'BOTOL PCS', 'BOTOL KRT', 'YGH PCS', 'YGH KRT', 'Total PCS', 'Total KRT'].map((h) => (
                                        <TableCell
                                            key={`po-${h}`}
                                            sx={{
                                                bgcolor: COLORS.headerPO,
                                                fontSize: 9,
                                                fontWeight: 700,
                                                position: 'sticky',
                                                top: 42,
                                                zIndex: 1,
                                            }}
                                        >
                                            {h}
                                        </TableCell>
                                    ))}
                                    {['UHT PCS', 'UHT KRT', 'BOTOL PCS', 'BOTOL KRT', 'YGH PCS', 'YGH KRT', 'Total PCS', 'Total KRT'].map((h) => (
                                        <TableCell
                                            key={`terkirim-${h}`}
                                            sx={{
                                                bgcolor: COLORS.headerTerkirim,
                                                fontSize: 9,
                                                fontWeight: 700,
                                                position: 'sticky',
                                                top: 42,
                                                zIndex: 1,
                                            }}
                                        >
                                            {h}
                                        </TableCell>
                                    ))}
                                    {['UHT PCS', 'UHT KRT', 'BOTOL PCS', 'BOTOL KRT', 'YGH PCS', 'YGH KRT', 'Total PCS', 'Total KRT'].map((h) => (
                                        <TableCell
                                            key={`gap-${h}`}
                                            sx={{
                                                bgcolor: COLORS.headerGap,
                                                fontSize: 9,
                                                fontWeight: 700,
                                                position: 'sticky',
                                                top: 42,
                                                zIndex: 1,
                                            }}
                                        >
                                            {h}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            </TableHead>

                            <TableBody>
                                {outletDetail.length > 0 ? outletDetail.map((o, idx) => {
                                    const poKartonUht = toCartons(o.po.uht, 'uht');
                                    const poKartonBotol = toCartons(o.po.botol, 'botol');
                                    const poKartonYogurt = toCartons(o.po.yogurt, 'yogurt');
                                    const poKartonTotal = poKartonUht + poKartonBotol + poKartonYogurt;
                                    const terkirimKartonUht = toCartons(o.terkirim.uht, 'uht');
                                    const terkirimKartonBotol = toCartons(o.terkirim.botol, 'botol');
                                    const terkirimKartonYogurt = toCartons(o.terkirim.yogurt, 'yogurt');
                                    const terkirimKartonTotal = terkirimKartonUht + terkirimKartonBotol + terkirimKartonYogurt;
                                    const gapKartonUht = toCartons(o.gapUht, 'uht');
                                    const gapKartonBotol = toCartons(o.gapBotol, 'botol');
                                    const gapKartonYogurt = toCartons(o.gapYogurt, 'yogurt');
                                    const gapKartonTotal = gapKartonUht + gapKartonBotol + gapKartonYogurt;

                                    return (
                                        <TableRow key={`${o.area}-${o.namaSekolah}-${o.namaKantin}`} hover sx={{ bgcolor: o.rowBg }}>
                                            <TableCell sx={{ fontWeight: 600, color: '#64748b' }}>{idx + 1}</TableCell>
                                            <TableCell sx={{ fontWeight: 700, color: COLORS.primary }}>{o.area}</TableCell>
                                            <TableCell sx={{ fontWeight: 600, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.namaSekolah}</TableCell>
                                            <TableCell sx={{ fontWeight: 600, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.namaKantin}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>{o.poCount || '-'}</TableCell>

                                            {/* PO */}
                                            <TableCell align="right">{formatPcs(o.po.uht)}</TableCell>
                                            <TableCell align="right">{formatKarton(poKartonUht)}</TableCell>
                                            <TableCell align="right">{formatPcs(o.po.botol)}</TableCell>
                                            <TableCell align="right">{formatKarton(poKartonBotol)}</TableCell>
                                            <TableCell align="right">{formatPcs(o.po.yogurt)}</TableCell>
                                            <TableCell align="right">{formatKarton(poKartonYogurt)}</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatPcs(o.poTotal)}</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatKarton(poKartonTotal)}</TableCell>

                                            {/* TERKIRIM */}
                                            <TableCell align="right">{formatPcs(o.terkirim.uht)}</TableCell>
                                            <TableCell align="right">{formatKarton(terkirimKartonUht)}</TableCell>
                                            <TableCell align="right">{formatPcs(o.terkirim.botol)}</TableCell>
                                            <TableCell align="right">{formatKarton(terkirimKartonBotol)}</TableCell>
                                            <TableCell align="right">{formatPcs(o.terkirim.yogurt)}</TableCell>
                                            <TableCell align="right">{formatKarton(terkirimKartonYogurt)}</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatPcs(o.terkirimTotal)}</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatKarton(terkirimKartonTotal)}</TableCell>

                                            {/* GAP */}
                                            <TableCell align="right" sx={{ color: o.gapUht > 0 ? COLORS.danger : o.gapUht < 0 ? COLORS.info : '#6b7280', fontWeight: 600 }}>{formatPcs(o.gapUht)}</TableCell>
                                            <TableCell align="right" sx={{ color: o.gapUht > 0 ? COLORS.danger : o.gapUht < 0 ? COLORS.info : '#6b7280', fontWeight: 600 }}>{formatKarton(gapKartonUht)}</TableCell>
                                            <TableCell align="right" sx={{ color: o.gapBotol > 0 ? COLORS.danger : o.gapBotol < 0 ? COLORS.info : '#6b7280', fontWeight: 600 }}>{formatPcs(o.gapBotol)}</TableCell>
                                            <TableCell align="right" sx={{ color: o.gapBotol > 0 ? COLORS.danger : o.gapBotol < 0 ? COLORS.info : '#6b7280', fontWeight: 600 }}>{formatKarton(gapKartonBotol)}</TableCell>
                                            <TableCell align="right" sx={{ color: o.gapYogurt > 0 ? COLORS.danger : o.gapYogurt < 0 ? COLORS.info : '#6b7280', fontWeight: 600 }}>{formatPcs(o.gapYogurt)}</TableCell>
                                            <TableCell align="right" sx={{ color: o.gapYogurt > 0 ? COLORS.danger : o.gapYogurt < 0 ? COLORS.info : '#6b7280', fontWeight: 600 }}>{formatKarton(gapKartonYogurt)}</TableCell>
                                            <TableCell align="right" sx={{ color: o.gapTotal > 0 ? COLORS.danger : o.gapTotal < 0 ? COLORS.info : '#6b7280', fontWeight: 700 }}>{formatPcs(o.gapTotal)}</TableCell>
                                            <TableCell align="right" sx={{ color: o.gapTotal > 0 ? COLORS.danger : o.gapTotal < 0 ? COLORS.info : '#6b7280', fontWeight: 700 }}>{formatKarton(gapKartonTotal)}</TableCell>

                                            {/* KETERANGAN */}
                                            <TableCell sx={{ fontWeight: 600, color: o.ketColor, minWidth: 240 }}>
                                                <Stack direction="row" alignItems="center" spacing={0.75}>
                                                    {o.status === 'belumPO' && <XCircle size={14} />}
                                                    {(o.status === 'belumKirim' || o.status === 'belumLengkap') && <Clock size={14} />}
                                                    {o.status === 'sudahKirim' && <CheckCircle size={14} />}
                                                    {o.status === 'overDelivery' && <TrendingUp size={14} />}
                                                    <span>{o.ket}</span>
                                                </Stack>
                                            </TableCell>
                                        </TableRow>
                                    );
                                }) : (
                                    <TableRow>
                                        <TableCell colSpan={30} align="center" sx={{ py: 4, color: '#94a3b8' }}>
                                            Tidak ada data kantin untuk filter ini.
                                        </TableCell>
                                    </TableRow>
                                )}

                                {/* TOTAL ROW */}
                                {outletDetail.length > 0 && (
                                    <TableRow
                                        sx={{
                                            '& td': {
                                                fontWeight: 800,
                                                bgcolor: '#f1f5f9',
                                                borderTop: '2px solid #cbd5e1',
                                                fontSize: 12,
                                            },
                                        }}
                                    >
                                        <TableCell colSpan={4} align="center" sx={{ color: COLORS.primary }}>
                                            TOTAL ({outletDetail.length} kantin)
                                        </TableCell>
                                        <TableCell>-</TableCell>
                                        <TableCell align="right">{formatPcs(outletTotal.poUht)}</TableCell>
                                        <TableCell align="right">{formatKarton(toCartons(outletTotal.poUht, 'uht'))}</TableCell>
                                        <TableCell align="right">{formatPcs(outletTotal.poBotol)}</TableCell>
                                        <TableCell align="right">{formatKarton(toCartons(outletTotal.poBotol, 'botol'))}</TableCell>
                                        <TableCell align="right">{formatPcs(outletTotal.poYogurt)}</TableCell>
                                        <TableCell align="right">{formatKarton(toCartons(outletTotal.poYogurt, 'yogurt'))}</TableCell>
                                        <TableCell align="right">{formatPcs(outletTotal.poTotal)}</TableCell>
                                        <TableCell align="right">{formatKarton(toCartons(outletTotal.poUht, 'uht') + toCartons(outletTotal.poBotol, 'botol') + toCartons(outletTotal.poYogurt, 'yogurt'))}</TableCell>
                                        <TableCell align="right">{formatPcs(outletTotal.terkirimUht)}</TableCell>
                                        <TableCell align="right">{formatKarton(toCartons(outletTotal.terkirimUht, 'uht'))}</TableCell>
                                        <TableCell align="right">{formatPcs(outletTotal.terkirimBotol)}</TableCell>
                                        <TableCell align="right">{formatKarton(toCartons(outletTotal.terkirimBotol, 'botol'))}</TableCell>
                                        <TableCell align="right">{formatPcs(outletTotal.terkirimYogurt)}</TableCell>
                                        <TableCell align="right">{formatKarton(toCartons(outletTotal.terkirimYogurt, 'yogurt'))}</TableCell>
                                        <TableCell align="right">{formatPcs(outletTotal.terkirimTotal)}</TableCell>
                                        <TableCell align="right">{formatKarton(toCartons(outletTotal.terkirimUht, 'uht') + toCartons(outletTotal.terkirimBotol, 'botol') + toCartons(outletTotal.terkirimYogurt, 'yogurt'))}</TableCell>
                                        <TableCell align="right" sx={{ color: outletTotal.gapUht > 0 ? COLORS.danger : outletTotal.gapUht < 0 ? COLORS.info : '#6b7280' }}>{formatPcs(outletTotal.gapUht)}</TableCell>
                                        <TableCell align="right" sx={{ color: outletTotal.gapUht > 0 ? COLORS.danger : outletTotal.gapUht < 0 ? COLORS.info : '#6b7280' }}>{formatKarton(toCartons(outletTotal.gapUht, 'uht'))}</TableCell>
                                        <TableCell align="right" sx={{ color: outletTotal.gapBotol > 0 ? COLORS.danger : outletTotal.gapBotol < 0 ? COLORS.info : '#6b7280' }}>{formatPcs(outletTotal.gapBotol)}</TableCell>
                                        <TableCell align="right" sx={{ color: outletTotal.gapBotol > 0 ? COLORS.danger : outletTotal.gapBotol < 0 ? COLORS.info : '#6b7280' }}>{formatKarton(toCartons(outletTotal.gapBotol, 'botol'))}</TableCell>
                                        <TableCell align="right" sx={{ color: outletTotal.gapYogurt > 0 ? COLORS.danger : outletTotal.gapYogurt < 0 ? COLORS.info : '#6b7280' }}>{formatPcs(outletTotal.gapYogurt)}</TableCell>
                                        <TableCell align="right" sx={{ color: outletTotal.gapYogurt > 0 ? COLORS.danger : outletTotal.gapYogurt < 0 ? COLORS.info : '#6b7280' }}>{formatKarton(toCartons(outletTotal.gapYogurt, 'yogurt'))}</TableCell>
                                        <TableCell align="right" sx={{ color: outletTotal.gapTotal > 0 ? COLORS.danger : outletTotal.gapTotal < 0 ? COLORS.info : '#6b7280' }}>{formatPcs(outletTotal.gapTotal)}</TableCell>
                                        <TableCell align="right" sx={{ color: outletTotal.gapTotal > 0 ? COLORS.danger : outletTotal.gapTotal < 0 ? COLORS.info : '#6b7280' }}>{formatKarton(toCartons(outletTotal.gapUht, 'uht') + toCartons(outletTotal.gapBotol, 'botol') + toCartons(outletTotal.gapYogurt, 'yogurt'))}</TableCell>
                                        <TableCell sx={{ color: COLORS.primary, minWidth: 240 }}>
                                            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                                                <Chip size="small" label={`Belum PO: ${outletTotal.belumPO}`} sx={{ bgcolor: '#fef2f2', color: '#991b1b', fontWeight: 700, height: 20 }} />
                                                <Chip size="small" label={`Belum Kirim: ${outletTotal.belumKirim}`} sx={{ bgcolor: '#fffbeb', color: '#92400e', fontWeight: 700, height: 20 }} />
                                                <Chip size="small" label={`Belum Lengkap: ${outletTotal.belumLengkap}`} sx={{ bgcolor: '#fffbeb', color: '#92400e', fontWeight: 700, height: 20 }} />
                                                <Chip size="small" label={`Sudah Kirim: ${outletTotal.sudahKirim}`} sx={{ bgcolor: '#f0fdf4', color: '#065f46', fontWeight: 700, height: 20 }} />
                                                <Chip size="small" label={`Over: ${outletTotal.overDelivery}`} sx={{ bgcolor: '#eff6ff', color: '#1e40af', fontWeight: 700, height: 20 }} />
                                            </Stack>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>

                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5, fontStyle: 'italic', fontSize: '0.72rem' }}>
                        Catatan: Konversi karton → UHT: 40 PCS/karton, Botol Cair: 24 PCS/karton, Yogurt: 24 PCS/karton.
                        Data dikelompokkan per kombinasi Nama Sekolah + Nama Kantin.
                        <br />
                        <strong>GAP</strong> = kantin yang sudah ada pengiriman, tapi jumlah PO masih lebih besar dari Terkirim.
                    </Typography>
                </CardContent>
            </Card>

            {/* BOTTOM CARDS */}
            <Grid container spacing={2}>
                <Grid size={{ xs: 12, md: 4 }}><SummaryCard icon={Truck} label="Total Terdelivery" value={`${formatNumber(summary.total.deliveredCartons, 2)} krt`} caption={`${formatNumber(summary.total.deliveredPcs)} PCS terkirim`} color={COLORS.teal} /></Grid>
                <Grid size={{ xs: 12, md: 4 }}><SummaryCard icon={TrendingDown} label="Gap Distribusi" value={`${formatNumber(summary.total.gapCartons, 2)} krt`} caption={`${formatNumber(summary.total.gapPcs)} PCS belum terkirim`} color={COLORS.warning} /></Grid>
                <Grid size={{ xs: 12, md: 4 }}><SummaryCard icon={CheckCircle2} label="POSM Terpasang" value={formatNumber(posmStats.sticker + posmStats.banner + posmStats.tablecloth + posmStats.floormat)} caption={`Stiker ${formatNumber(posmStats.sticker)} • Banner ${formatNumber(posmStats.banner)} • Taplak ${formatNumber(posmStats.tablecloth)} • Floor mat ${formatNumber(posmStats.floormat)}`} color={COLORS.success} /></Grid>
            </Grid>
        </Box>
    );
}
