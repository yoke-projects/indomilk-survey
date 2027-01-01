// src/pages/Dashboard.jsx
import React, { useEffect, useMemo, useState } from 'react';
import {
    Alert, Box, Button, Card, CardContent, Chip, CircularProgress,
    FormControl, Grid, InputLabel, MenuItem, Select, Stack,
    TextField, Typography
} from '@mui/material';
import {
    Activity, Building2, CheckCircle2, Package, RefreshCw, Truck,
    TrendingDown, ClipboardList, Filter, MapPin,
    AlertCircle, Clock, CheckCircle, TrendingUp, Target,
    PieChart as PieIcon, BarChart3, LineChart as LineIcon, XCircle
} from 'lucide-react';
import { ref, onValue } from 'firebase/database';
import { db } from '../firebase';
import {
    COLORS, MONTHS, outletKey, poKey, getArea, getQty, toCartons,
    getDateFor, filterRows, filterPOByDate, filterDeliveryByDate,
    formatNumber, formatPcs, formatKarton, emptyArea, addQty,
    buildOutletDetail
} from '../utils/dashboardHelpers';
import { SummaryCard } from '../components/DashboardCards';
import {
    StatusDistribusiChart, OverallSLChart, QtyProdukChart,
    TopAreaChart, SLDistributionChart
} from '../components/DashboardCharts';
import { AreaSummaryTable, OutletDetailTable } from '../components/DashboardTables';
import { SellingKantinTable } from '../components/DashboardSelling';   // ← TAMBAH INI
import { PosmSection } from '../components/DashboardPosm';

// ===== HELPER: Cek Status POSM (WAJIB di atas komponen) =====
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

export default function Dashboard() {
    const [surveyData, setSurveyData] = useState([]);
    const [poData, setPoData] = useState([]);
    const [deliveryData, setDeliveryData] = useState([]);
    const [posmData, setPosmData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filters, setFilters] = useState({
        area: '', month: '', year: '', from: '', to: '',
        poFrom: '', poTo: '', deliveryFrom: '', deliveryTo: '',
        kategori: 'Prioritas'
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
            .map(getArea).filter((area) => area && area !== 'AREA BELUM DIISI');
        return [...new Set(all)].sort((a, b) => a.localeCompare(b, 'id'));
    }, [surveyData, poData, deliveryData, posmData]);

    const yearOptions = useMemo(() => {
        const years = [...surveyData, ...poData, ...deliveryData]
            .map((row, index) => {
                const type = index < surveyData.length ? 'survey' :
                    index < surveyData.length + poData.length ? 'po' : 'delivery';
                return getDateFor(row, type)?.getFullYear();
            }).filter(Boolean);
        return [...new Set(years)].sort((a, b) => b - a);
    }, [surveyData, poData, deliveryData]);

    const kategoriOptions = useMemo(() => {
        const all = [...new Set(surveyData.map(s => s.kategori).filter(Boolean))];
        return all.sort();
    }, [surveyData]);

    const filteredSurvey = useMemo(() => filterRows(surveyData, 'survey', filters), [surveyData, filters]);

    const kategoriOutletKeys = useMemo(() => {
        if (!filters.kategori) return null;
        return new Set(filteredSurvey.map(s => outletKey(s)));
    }, [filteredSurvey, filters.kategori]);

    const filteredPO = useMemo(() => filterPOByDate(poData, filters, kategoriOutletKeys), [poData, filters, kategoriOutletKeys]);

    const filteredDelivery = useMemo(() => {
        const poMap = new Map(filteredPO.filter((row) => poKey(row)).map((row) => [poKey(row), row]));
        return filterDeliveryByDate(deliveryData, poMap, filters, kategoriOutletKeys);
    }, [deliveryData, filteredPO, filters, kategoriOutletKeys]);

    const filteredPOSM = useMemo(() => {
        return posmData.filter((row) => {
            if (filters.area && getArea(row) !== filters.area) return false;
            if (kategoriOutletKeys && !kategoriOutletKeys.has(outletKey(row))) return false;
            return true;
        });
    }, [posmData, filters.area, kategoriOutletKeys]);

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
        if (kantinStatusFilter === 'gap') return outletDetailAll.filter(o => o.status === 'belumLengkap');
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

    // ===== FIX: posmStats dengan struktur lengkap (terpasang, tidak, belum, total) =====
    const posmStats = useMemo(() => {
        const total = filteredPOSM.length;
        const calc = (field) => {
            const terpasang = filteredPOSM.filter(p => isTerpasang(p[field])).length;
            const tidak = filteredPOSM.filter(p => isTidakTerpasang(p[field])).length;
            const belum = total - terpasang - tidak;
            return { terpasang, tidak, belum, total };
        };
        return {
            total,
            sticker: calc('stikerChiller'),
            banner: calc('bannerKantin'),
            tablecloth: calc('taplakMeja'),
            floormat: calc('floorMat'),
            tray: calc('tray'),
        };
    }, [filteredPOSM]);

    const updateFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));
    const resetFilters = () => setFilters({
        area: '', month: '', year: '', from: '', to: '',
        poFrom: '', poTo: '', deliveryFrom: '', deliveryTo: '',
        kategori: 'Prioritas'
    });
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
                    <Grid container spacing={1.5} alignItems="center" sx={{ mb: 2.5 }}>
                        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                            <FormControl fullWidth size="small">
                                <InputLabel id="filter-area-label">Area</InputLabel>
                                <Select labelId="filter-area-label" value={filters.area} label="Area" onChange={(e) => updateFilter('area', e.target.value)}>
                                    <MenuItem value="">Semua Area</MenuItem>
                                    {areaOptions.map((area) => <MenuItem key={area} value={area}><Stack direction="row" alignItems="center" spacing={1}><MapPin size={14} /><span>{area}</span></Stack></MenuItem>)}
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                            <FormControl fullWidth size="small">
                                <InputLabel id="filter-kategori-label">Kategori</InputLabel>
                                <Select labelId="filter-kategori-label" value={filters.kategori} label="Kategori" onChange={(e) => updateFilter('kategori', e.target.value)}>
                                    <MenuItem value="">Semua Kategori</MenuItem>
                                    {kategoriOptions.map((kat) => <MenuItem key={kat} value={kat}>{kat}</MenuItem>)}
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                            <FormControl fullWidth size="small">
                                <InputLabel id="filter-month-label">Bulan</InputLabel>
                                <Select labelId="filter-month-label" value={filters.month} label="Bulan" onChange={(e) => updateFilter('month', e.target.value)}>
                                    <MenuItem value="">Semua Bulan</MenuItem>
                                    {MONTHS.map((month, index) => <MenuItem key={month} value={String(index + 1)}>{month}</MenuItem>)}
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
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

                    <Grid container spacing={2} sx={{ mb: 2 }}>
                        <Grid size={{ xs: 12, md: 6 }}>
                            <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: COLORS.primary, mb: 1, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <Package size={14} /> Filter PO (Tanggal Pembuatan PO)
                            </Typography>
                            <Grid container spacing={1.5}>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <TextField fullWidth size="small" type="date" label="PO Dari Tanggal" value={filters.poFrom} onChange={(e) => updateFilter('poFrom', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                                </Grid>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <TextField fullWidth size="small" type="date" label="PO Sampai Tanggal" value={filters.poTo} onChange={(e) => updateFilter('poTo', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                                </Grid>
                            </Grid>
                        </Grid>
                        <Grid size={{ xs: 12, md: 6 }}>
                            <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: COLORS.teal, mb: 1, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <Truck size={14} /> Filter PO Kirim (Tanggal PO Datang)
                            </Typography>
                            <Grid container spacing={1.5}>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <TextField fullWidth size="small" type="date" label="Kirim Dari Tanggal" value={filters.deliveryFrom} onChange={(e) => updateFilter('deliveryFrom', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                                </Grid>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <TextField fullWidth size="small" type="date" label="Kirim Sampai Tanggal" value={filters.deliveryTo} onChange={(e) => updateFilter('deliveryTo', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                                </Grid>
                            </Grid>
                        </Grid>
                    </Grid>

                    <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <Button variant="outlined" onClick={resetFilters} startIcon={<RefreshCw size={14} />} sx={{ borderRadius: 2.5, borderColor: COLORS.danger, color: COLORS.danger, textTransform: 'none', fontWeight: 600, '&:hover': { borderColor: '#dc2626', bgcolor: '#fef2f2' } }}>Reset</Button>
                    </Box>
                </CardContent>
            </Card>

            {/* 5 SCORECARDS */}
            <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid size={{ xs: 12, sm: 6, md: 2.4 }}><SummaryCard icon={Building2} label="Total Kantin" value={formatNumber(summary.total.totalKantin)} caption="Kantin unik dari survei" color={COLORS.primary} /></Grid>
                <Grid size={{ xs: 12, sm: 6, md: 2.4 }}><SummaryCard icon={ClipboardList} label="Kantin Sudah PO" value={formatNumber(summary.total.sudahPO)} caption={`${formatNumber(summary.total.belumPO)} belum PO`} color={COLORS.success} /></Grid>
                <Grid size={{ xs: 12, sm: 6, md: 2.4 }}><SummaryCard icon={Truck} label="Kantin PO Terkirim" value={formatNumber(summary.total.poTerkirim)} caption={`${formatNumber(summary.total.poBelumDistribusi)} belum distribusi`} color={COLORS.teal} /></Grid>
                <Grid size={{ xs: 12, sm: 6, md: 2.4 }}><SummaryCard icon={Package} label="Total PO" value={`${formatNumber(summary.total.poCartons, 2)} krt`} caption={`${formatNumber(summary.total.poPcs)} PCS`} color={COLORS.purple} /></Grid>
                <Grid size={{ xs: 12, sm: 6, md: 2.4 }}><SummaryCard icon={CheckCircle2} label="Total PO Kirim" value={`${formatNumber(summary.total.deliveredCartons, 2)} krt`} caption={`${formatNumber(summary.total.deliveredPcs)} PCS`} color={COLORS.orange} /></Grid>
            </Grid>

            {/* CHARTS ROW 1 */}
            <Grid container spacing={2} sx={{ mb: 2 }}>
                <StatusDistribusiChart outletDetailAll={outletDetailAll} outletTotal={outletTotal} />
                <OverallSLChart outletTotal={outletTotal} />
                <QtyProdukChart outletTotal={outletTotal} />
            </Grid>

            {/* CHARTS ROW 2 */}
            <Grid container spacing={2} sx={{ mb: 3 }}>
                <TopAreaChart outletDetailAll={outletDetailAll} />
                <SLDistributionChart outletDetailAll={outletDetailAll} />
            </Grid>

            {/* TABEL SUMMARY PER AREA */}
            <AreaSummaryTable summary={summary} />

            {/* TABEL DETAIL PER KANTIN */}
            <OutletDetailTable
                outletDetail={outletDetail}
                outletTotal={outletTotal}
                kantinStatusFilter={kantinStatusFilter}
                setKantinStatusFilter={setKantinStatusFilter}
            />

            {/* TABEL SELLING KANTIN */}
<SellingKantinTable outletDetailAll={outletDetailAll} />

            {/* BOTTOM CARDS */}
            <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid size={{ xs: 12, md: 4 }}><SummaryCard icon={Truck} label="Total Terdelivery" value={`${formatNumber(summary.total.deliveredCartons, 2)} krt`} caption={`${formatNumber(summary.total.deliveredPcs)} PCS terkirim`} color={COLORS.teal} /></Grid>
                <Grid size={{ xs: 12, md: 4 }}><SummaryCard icon={TrendingDown} label="Gap Distribusi" value={`${formatNumber(summary.total.gapCartons, 2)} krt`} caption={`${formatNumber(summary.total.gapPcs)} PCS belum terkirim`} color={COLORS.warning} /></Grid>
                <Grid size={{ xs: 12, md: 4 }}><SummaryCard icon={CheckCircle2} label="POSM Terpasang" value={formatNumber(posmStats.sticker.terpasang + posmStats.banner.terpasang + posmStats.tablecloth.terpasang + posmStats.floormat.terpasang + posmStats.tray.terpasang)} caption={`Stiker ${formatNumber(posmStats.sticker.terpasang)} • Banner ${formatNumber(posmStats.banner.terpasang)} • Taplak ${formatNumber(posmStats.tablecloth.terpasang)} • Floor mat ${formatNumber(posmStats.floormat.terpasang)} • Tray ${formatNumber(posmStats.tray.terpasang)}`} color={COLORS.success} /></Grid>
            </Grid>

            {/* ===== SECTION POSM (dari komponen terpisah) ===== */}
            <PosmSection
    posmData={filteredPOSM}
    posmStats={posmStats}
    totalKantinPrioritas={summary.total.totalKantin}  // ← TAMBAH INI
/>
        </Box>
    );
}
