// src/components/DashboardCharts.jsx
import React from 'react';
import { Box, Chip, Grid, Stack, Typography } from '@mui/material';
import {
    PieChart, Pie, Cell,
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip, ResponsiveContainer, Legend, LabelList
} from 'recharts';
import { PieChart as PieIcon, BarChart3, LineChart as LineIcon, Building2, Target } from 'lucide-react';
import { formatPcs, formatNumber } from '../utils/dashboardHelpers';
import { ChartCard, CustomTooltip } from './DashboardCards';

// ===== HARD-CODED COLORS =====
const C = {
    primary: '#2563eb',
    success: '#10b981',
    warning: '#f59e0b',
    danger: '#ef4444',
    info: '#06b6d4',
    purple: '#8b5cf6',
    orange: '#f97316',
    teal: '#14b8a6',
};

// ===== CUSTOM LEGEND (tidak terpotong) =====
const CustomLegend = ({ payload }) => (
    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5, mt: 1, justifyContent: 'center' }}>
        {payload?.map((entry, index) => (
            <Chip
                key={index}
                size="small"
                label={`${entry.value}: ${entry.payload?.value || 0}`}
                sx={{
                    bgcolor: `${entry.color}15`,
                    color: entry.color,
                    fontWeight: 600,
                    fontSize: '0.7rem',
                    height: 22,
                }}
            />
        ))}
    </Stack>
);

// ===== 1. STATUS DISTRIBUSI (Pie Chart) =====
export const StatusDistribusiChart = ({ outletDetailAll, outletTotal }) => {
    const statusChartData = [
        { name: 'Sudah Kirim', value: outletTotal.sudahKirim, color: C.success },
        { name: 'Belum Lengkap', value: outletTotal.belumLengkap, color: C.warning },
        { name: 'Belum Kirim', value: outletTotal.belumKirim, color: C.orange },
        { name: 'Belum PO', value: outletTotal.belumPO, color: C.danger },
        { name: 'Over Delivery', value: outletTotal.overDelivery, color: C.info },
    ].filter(d => d.value > 0);

    return (
        <Grid size={{ xs: 12, md: 4 }}>
            <ChartCard title="Status Distribusi" subtitle={`${outletDetailAll.length} total kantin`} icon={PieIcon}>
                {/* ===== FIX: Container dengan position relative yang jelas ===== */}
                <Box sx={{ height: 280, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie
                                data={statusChartData}
                                cx="50%"
                                cy="50%"
                                innerRadius={45}
                                outerRadius={80}
                                paddingAngle={3}
                                dataKey="value"
                                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                labelLine={true}
                                labelStyle={{ fontSize: 1, fill: '#475569' }}
                            >
                                {statusChartData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                            </Pie>
                            <ReTooltip content={<CustomTooltip />} />
                        </PieChart>
                    </ResponsiveContainer>
                    {/* ===== FIX: Center label dengan flexbox ===== */}
                    <Box
                        sx={{
                            position: 'absolute',
                            top: '50%',
                            left: '50%',
                            transform: 'translate(-50%, -50%)',
                            textAlign: 'center',
                            pointerEvents: 'none',
                            zIndex: 10,
                        }}
                    >
                        <Typography sx={{ fontSize: '0.7rem', color: '#94a3b8', mb: 0.25 }}>Total</Typography>
                        <Typography sx={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>
                            {outletDetailAll.length}
                        </Typography>
                    </Box>
                </Box>
                <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
                    {statusChartData.map((d, i) => (
                        <Chip
                            key={i}
                            size="small"
                            label={`${d.name}: ${d.value}`}
                            sx={{ bgcolor: `${d.color}15`, color: d.color, fontWeight: 600, fontSize: '0.7rem', height: 22 }}
                        />
                    ))}
                </Stack>
            </ChartCard>
        </Grid>
    );
};

// ===== 2. OVERALL SERVICE LEVEL (Donut Chart) =====
export const OverallSLChart = ({ outletTotal }) => {
    const overallSL = outletTotal.poTotal === 0 ? 0 : Math.round((outletTotal.terkirimTotal / outletTotal.poTotal) * 100);
    const slColor = overallSL >= 95 ? C.success : overallSL >= 80 ? C.primary : overallSL >= 60 ? C.warning : C.danger;
    const slLabel = overallSL >= 95 ? 'Excellent' : overallSL >= 80 ? 'Good' : overallSL >= 60 ? 'Warning' : 'Critical';

    const slDonutData = [
        { name: 'Service Level', value: overallSL, color: slColor },
        { name: 'Belum Terkirim', value: Math.max(0, 100 - overallSL), color: '#f1f5f9' },
    ];

    return (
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
                        <Typography sx={{ fontSize: '2.6rem', fontWeight: 800, color: slColor, lineHeight: 1 }}>{overallSL}%</Typography>
                        <Chip size="small" label={slLabel} sx={{ mt: 0.75, bgcolor: `${slColor}15`, color: slColor, fontWeight: 700, height: 24 }} />
                    </Box>
                </Box>
                <Box sx={{ my: 1.5, borderTop: '1px solid #f1f5f9' }} />
                <Grid container spacing={1}>
                    <Grid size={6}>
                        <Box sx={{ p: 1.5, bgcolor: `${C.success}10`, borderRadius: 2, textAlign: 'center' }}>
                            <Typography sx={{ fontSize: '0.7rem', color: '#64748b' }}>PO</Typography>
                            <Typography sx={{ fontSize: '1.1rem', fontWeight: 700, color: C.success }}>{formatPcs(outletTotal.poTotal)}</Typography>
                        </Box>
                    </Grid>
                    <Grid size={6}>
                        <Box sx={{ p: 1.5, bgcolor: `${C.primary}10`, borderRadius: 2, textAlign: 'center' }}>
                            <Typography sx={{ fontSize: '0.7rem', color: '#64748b' }}>Terkirim</Typography>
                            <Typography sx={{ fontSize: '1.1rem', fontWeight: 700, color: C.primary }}>{formatPcs(outletTotal.terkirimTotal)}</Typography>
                        </Box>
                    </Grid>
                </Grid>
            </ChartCard>
        </Grid>
    );
};

// ===== 3. QTY PER KATEGORI PRODUK (Bar Chart Vertikal) =====
export const QtyProdukChart = ({ outletTotal }) => {
    const productChartData = [
        { name: 'UHT', PO: outletTotal.poUht, Terkirim: outletTotal.terkirimUht },
        { name: 'Botol', PO: outletTotal.poBotol, Terkirim: outletTotal.terkirimBotol },
        { name: 'Yogurt', PO: outletTotal.poYogurt, Terkirim: outletTotal.terkirimYogurt },
    ];

    const renderBarLabel = ({ x, y, width, value }) => {
        if (!value || value === 0) return null;
        return (
            <text x={x + width / 2} y={y - 5} fill="#374151" textAnchor="middle" fontSize={10} fontWeight={700}>
                {formatPcs(value)}
            </text>
        );
    };

    return (
        <Grid size={{ xs: 12, md: 4 }}>
            <ChartCard title="Qty per Kategori Produk" subtitle="PO vs Terkirim (PCS)" icon={BarChart3}>
                <Box sx={{ height: 300 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={productChartData} barGap={8} margin={{ top: 25, right: 10, left: 0, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                            <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                            <ReTooltip content={<CustomTooltip />} cursor={{ fill: '#f1f5f9' }} />
                            <Legend wrapperStyle={{ fontSize: '0.75rem', paddingTop: '10px' }} />
                            <Bar dataKey="PO" fill={C.primary} radius={[8, 8, 0, 0]}>
                                {productChartData.map((entry, index) => (
                                    <Cell key={`po-${index}`} fill={C.primary} />
                                ))}
                                <LabelList dataKey="PO" content={renderBarLabel} />
                            </Bar>
                            <Bar dataKey="Terkirim" fill={C.success} radius={[8, 8, 0, 0]}>
                                {productChartData.map((entry, index) => (
                                    <Cell key={`terkirim-${index}`} fill={C.success} />
                                ))}
                                <LabelList dataKey="Terkirim" content={renderBarLabel} />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </Box>
                <Stack direction="row" justifyContent="space-around" sx={{ mt: 1, pt: 1, borderTop: '1px solid #f1f5f9' }}>
                    <Box sx={{ textAlign: 'center' }}>
                        <Typography sx={{ fontSize: '0.7rem', color: '#94a3b8' }}>Total PO</Typography>
                        <Typography sx={{ fontSize: '1rem', fontWeight: 700, color: C.primary }}>{formatPcs(outletTotal.poTotal)}</Typography>
                    </Box>
                    <Box sx={{ textAlign: 'center' }}>
                        <Typography sx={{ fontSize: '0.7rem', color: '#94a3b8' }}>Total Kirim</Typography>
                        <Typography sx={{ fontSize: '1rem', fontWeight: 700, color: C.success }}>{formatPcs(outletTotal.terkirimTotal)}</Typography>
                    </Box>
                    <Box sx={{ textAlign: 'center' }}>
                        <Typography sx={{ fontSize: '0.7rem', color: '#94a3b8' }}>Gap</Typography>
                        <Typography sx={{ fontSize: '1rem', fontWeight: 700, color: outletTotal.gapTotal > 0 ? C.danger : C.success }}>
                            {outletTotal.gapTotal > 0 ? '+' : ''}{formatPcs(outletTotal.gapTotal)}
                        </Typography>
                    </Box>
                </Stack>
            </ChartCard>
        </Grid>
    );
};

// ===== 4. TOP 5 AREA BY PO VOLUME (Bar Chart Horizontal) =====
export const TopAreaChart = ({ outletDetailAll }) => {
    const areaMap = new Map();
    outletDetailAll.forEach(o => {
        if (!areaMap.has(o.area)) areaMap.set(o.area, { area: o.area, PO: 0, Terkirim: 0 });
        const d = areaMap.get(o.area);
        d.PO += o.poTotal;
        d.Terkirim += o.terkirimTotal;
    });
    const topAreaData = [...areaMap.values()].sort((a, b) => b.PO - a.PO).slice(0, 5);

    const renderHorizontalLabel = ({ x, y, width, height, value }) => {
        if (!value || value === 0) return null;
        return (
            <text x={x + width + 6} y={y + height / 2} fill="#374151" textAnchor="start" dominantBaseline="middle" fontSize={10} fontWeight={700}>
                {formatPcs(value)}
            </text>
        );
    };

    return (
        <Grid size={{ xs: 12, md: 7 }}>
            <ChartCard title={`Top ${Math.min(5, topAreaData.length)} Area by PO Volume`} subtitle="Perbandingan PO vs Terkirim per area" icon={Building2}>
                <Box sx={{ height: 320 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={topAreaData} layout="vertical" barGap={4} margin={{ top: 0, right: 70, left: 0, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                            <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                            <YAxis
                                dataKey="area"
                                type="category"
                                tick={{ fontSize: 12, fill: '#0f172a', fontWeight: 600 }}
                                axisLine={false}
                                tickLine={false}
                                width={90}
                            />
                            <ReTooltip content={<CustomTooltip />} cursor={{ fill: '#f1f5f9' }} />
                            <Legend wrapperStyle={{ fontSize: '0.75rem', paddingTop: '10px' }} />
                            <Bar dataKey="PO" fill={C.primary} radius={[0, 8, 8, 0]}>
                                {topAreaData.map((entry, index) => (
                                    <Cell key={`po-area-${index}`} fill={C.primary} />
                                ))}
                                <LabelList dataKey="PO" content={renderHorizontalLabel} />
                            </Bar>
                            <Bar dataKey="Terkirim" fill={C.success} radius={[0, 8, 8, 0]}>
                                {topAreaData.map((entry, index) => (
                                    <Cell key={`terkirim-area-${index}`} fill={C.success} />
                                ))}
                                <LabelList dataKey="Terkirim" content={renderHorizontalLabel} />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </Box>
            </ChartCard>
        </Grid>
    );
};

// ===== 5. SERVICE LEVEL DISTRIBUTION (Bar Chart) =====
export const SLDistributionChart = ({ outletDetailAll }) => {
    const withPO = outletDetailAll.filter(o => o.poTotal > 0);
    const slDistributionData = [
        { name: 'Excellent', fullName: 'Excellent (≥95%)', value: withPO.filter(o => (o.terkirimTotal / o.poTotal) * 100 >= 95).length, color: C.success },
        { name: 'Good', fullName: 'Good (80-94%)', value: withPO.filter(o => { const s = (o.terkirimTotal / o.poTotal) * 100; return s >= 80 && s < 95; }).length, color: C.primary },
        { name: 'Warning', fullName: 'Warning (60-79%)', value: withPO.filter(o => { const s = (o.terkirimTotal / o.poTotal) * 100; return s >= 60 && s < 80; }).length, color: C.warning },
        { name: 'Critical', fullName: 'Critical (<60%)', value: withPO.filter(o => (o.terkirimTotal / o.poTotal) * 100 < 60).length, color: C.danger },
    ].filter(d => d.value > 0);

    return (
        <Grid size={{ xs: 12, md: 5 }}>
            <ChartCard title="Service Level Distribution" subtitle="Kategorisasi performa pengiriman" icon={LineIcon}>
                <Box sx={{ height: 320 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={slDistributionData} margin={{ top: 25, right: 20, left: 0, bottom: 60 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                            <XAxis
                                dataKey="fullName"
                                tick={{ fontSize: 10, fill: '#64748b' }}
                                axisLine={false}
                                tickLine={false}
                                angle={-20}
                                textAnchor="end"
                                interval={0}
                                height={60}
                            />
                            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                            <ReTooltip content={<CustomTooltip />} cursor={{ fill: '#f1f5f9' }} />
                            <Bar dataKey="value" name="Jumlah Kantin" radius={[8, 8, 0, 0]}>
                                {slDistributionData.map((entry, index) => (
                                    <Cell key={`sl-cell-${index}`} fill={entry.color} />
                                ))}
                                <LabelList
                                    dataKey="value"
                                    position="top"
                                    fontSize={11}
                                    fontWeight={700}
                                    fill="#374151"
                                />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </Box>
                <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
                    {slDistributionData.map((d, i) => (
                        <Chip
                            key={i}
                            size="small"
                            label={`${d.fullName}: ${d.value}`}
                            sx={{ bgcolor: `${d.color}15`, color: d.color, fontWeight: 600, fontSize: '0.7rem', height: 22 }}
                        />
                    ))}
                </Stack>
            </ChartCard>
        </Grid>
    );
};
