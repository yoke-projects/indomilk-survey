// src/components/DashboardPosm.jsx
import React from 'react';
import {
    Box, Button, Card, CardContent, Chip, Grid, Stack, Table, TableBody,
    TableCell, TableContainer, TableHead, TableRow, Typography
} from '@mui/material';
import { Package, Download, Target } from 'lucide-react';
import * as XLSX from 'xlsx-js-style';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';
import { COLORS, formatNumber } from '../utils/dashboardHelpers';
import { parseTanggal, formatTanggal } from '../utils/posmColumns';

// ===== TARGET PEMASANGAN POSM =====
const TARGET_POSM = {
    sticker: 53,
    banner: 200,
    tablecloth: 74,
    floormat: 126,
    tray: 147,
    total: 600,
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

// ===== HELPER: Warna Status =====
const getPosmStatusColor = (value) => {
    if (isTerpasang(value)) return { bg: '#f0fdf4', color: '#065f46', border: '#bbf7d0' };
    if (isTidakTerpasang(value)) return { bg: '#fef2f2', color: '#991b1b', border: '#fecaca' };
    return { bg: '#f8fafc', color: '#64748b', border: '#e2e8f0' };
};

// ===== HELPER: Get Area =====
const getArea = (row) => String(row.area || 'AREA BELUM DIISI').trim().toUpperCase();

// ===== HELPER: Format Tanggal dd/mm/yyyy =====
const formatTanggalDisplay = (value) => {
    if (value === null || value === undefined || value === '') return '-';
    const str = String(value).trim();
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(str)) return str;
    const d = parseTanggal(str);
    if (d && !isNaN(d.getTime())) return formatTanggal(d);
    return str;
};

// ===== TOMBOL DOWNLOAD =====
const DownloadButton = ({ onClick, disabled }) => (
    <Button
        variant="outlined"
        size="small"
        onClick={onClick}
        disabled={disabled}
        startIcon={<Download size={14} />}
        sx={{
            borderRadius: 999, borderColor: '#10b981', color: '#10b981',
            textTransform: 'none', fontWeight: 600, fontSize: '0.75rem',
            px: 2, height: 32, minWidth: 140,
            '&:hover': { borderColor: '#059669', bgcolor: 'rgba(16,185,129,0.04)' },
            '&.Mui-disabled': { borderColor: '#d1d5db', color: '#9ca3af' },
        }}
    >
        Download Excel
    </Button>
);

// ===== DOWNLOAD SUMMARY POSM EXCEL (pakai TARGET) =====
const downloadSummaryPosmExcel = (posmStats, posmData) => {
    if (posmData.length === 0) { toast.error('Tidak ada data POSM untuk di-download.'); return; }

    const headers = ['Jenis POSM', 'Terpasang', 'Target', 'Persentase vs Target', 'Kurang', 'Status'];
    const basis = posmStats.total || 0;

    const buildRow = (label, data, target) => {
        const terpasang = data?.terpasang || 0;
        const pct = target > 0 ? Math.round((terpasang / target) * 100) : 0;
        const kurang = Math.max(target - terpasang, 0);
        const status = terpasang >= target ? 'SELESAI' : 'PROSES';
        return [label, terpasang, target, `${pct}%`, kurang, status];
    };

    const totalTerpasang =
        (posmStats.sticker?.terpasang || 0) +
        (posmStats.banner?.terpasang || 0) +
        (posmStats.tablecloth?.terpasang || 0) +
        (posmStats.floormat?.terpasang || 0) +
        (posmStats.tray?.terpasang || 0);

    const dataRows = [
        buildRow('Stiker Chiller', posmStats.sticker, TARGET_POSM.sticker),
        buildRow('Banner Kantin', posmStats.banner, TARGET_POSM.banner),
        buildRow('Taplak Meja', posmStats.tablecloth, TARGET_POSM.tablecloth),
        buildRow('Floor Mat', posmStats.floormat, TARGET_POSM.floormat),
        buildRow('Tray', posmStats.tray, TARGET_POSM.tray),
        buildRow('TOTAL', { terpasang: totalTerpasang }, TARGET_POSM.total),
    ];

    const allRows = [headers, ...dataRows];
    const ws = XLSX.utils.aoa_to_sheet(allRows);

    const headerStyle = {
        font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
        fill: { fgColor: { rgb: '1E40AF' } },
        alignment: { horizontal: 'center', vertical: 'center' },
    };
    for (let c = 0; c < headers.length; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r: 0, c })];
        if (cell) cell.s = headerStyle;
    }

    // Highlight row TOTAL (baris terakhir)
    const lastRowIdx = allRows.length - 1;
    for (let c = 0; c < headers.length; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r: lastRowIdx, c })];
        if (cell) cell.s = {
            font: { bold: true, color: { rgb: '1E40AF' }, sz: 11 },
            fill: { fgColor: { rgb: 'F1F5F9' } },
            alignment: { horizontal: 'center' },
            border: { top: { style: 'medium', color: { rgb: 'CBD5E1' } } },
        };
    }

    // Warna kolom Status: SELESAI hijau, PROSES kuning
    dataRows.forEach((row, i) => {
        const cell = ws[XLSX.utils.encode_cell({ r: i + 1, c: 5 })];
        if (cell) {
            const done = row[5] === 'SELESAI';
            cell.s = {
                font: { bold: true, color: { rgb: done ? '065F46' : '92400E' }, sz: 10 },
                fill: { fgColor: { rgb: done ? 'F0FDF4' : 'FEF3C7' } },
                alignment: { horizontal: 'center' },
            };
        }
    });

    ws['!cols'] = [{ wch: 18 }, { wch: 12 }, { wch: 10 }, { wch: 22 }, { wch: 10 }, { wch: 12 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Summary POSM');
    saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }),
        `Summary_POSM_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success('✅ Summary POSM berhasil di-download!');
};

// ===== DOWNLOAD DETAIL POSM EXCEL =====
const downloadDetailPosmExcel = (posmData) => {
    if (posmData.length === 0) { toast.error('Tidak ada data POSM untuk di-download.'); return; }
    const headers = ['No', 'Tanggal', 'Area', 'Nama Sekolah', 'Nama Kantin', 'Nama Personil', 'Stiker Chiller', 'Banner Kantin', 'Taplak Meja', 'Floor Mat', 'Tray'];
    const dataRows = posmData.map((p, idx) => [
        idx + 1,
        formatTanggalDisplay(p.tanggal),
        getArea(p),
        p.namaSekolah || '-',
        p.kantinName || p.namaKantin || '-',
        p.namaPersonil || '-',
        p.stikerChiller || '-',
        p.bannerKantin || '-',
        p.taplakMeja || '-',
        p.floorMat || '-',
        p.tray || '-',
    ]);
    const totalRow = ['', '', 'TOTAL', `${posmData.length} data`, '', '', '', '', '', '', ''];
    const allRows = [headers, ...dataRows, totalRow];
    const ws = XLSX.utils.aoa_to_sheet(allRows);
    const headerStyle = {
        font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
        fill: { fgColor: { rgb: '1E40AF' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    };
    for (let c = 0; c < headers.length; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r: 0, c })];
        if (cell) cell.s = headerStyle;
    }
    const totalStyle = {
        font: { bold: true, color: { rgb: '1E40AF' }, sz: 11 },
        fill: { fgColor: { rgb: 'F1F5F9' } },
        alignment: { horizontal: 'center' },
        border: { top: { style: 'medium', color: { rgb: 'CBD5E1' } } },
    };
    const lastRowIdx = allRows.length - 1;
    for (let c = 0; c < headers.length; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r: lastRowIdx, c })];
        if (cell) cell.s = totalStyle;
    }
    dataRows.forEach((_, rowIdx) => {
        const r = rowIdx + 1;
        [6, 7, 8, 9, 10].forEach(c => {
            const cell = ws[XLSX.utils.encode_cell({ r, c })];
            if (cell && typeof cell.v === 'string') {
                const style = getPosmStatusColor(cell.v);
                cell.s = {
                    font: { bold: true, color: { rgb: style.color.replace('#', '') }, sz: 10 },
                    fill: { fgColor: { rgb: style.bg.replace('#', '') } },
                    alignment: { horizontal: 'center' },
                };
            }
        });
    });
    ws['!cols'] = [{ wch: 5 }, { wch: 12 }, { wch: 15 }, { wch: 25 }, { wch: 20 }, { wch: 18 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Detail POSM');
    saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }),
        `Detail_POSM_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success('✅ Detail POSM berhasil di-download!');
};

// ===== POSM SUMMARY CARDS (PAKAI TARGET) =====
export const PosmSummaryCards = ({ posmStats }) => {
    const totalTerpasang =
        (posmStats.sticker?.terpasang || 0) +
        (posmStats.banner?.terpasang || 0) +
        (posmStats.tablecloth?.terpasang || 0) +
        (posmStats.floormat?.terpasang || 0) +
        (posmStats.tray?.terpasang || 0);

    const posmItems = [
        { label: 'Total Pemasangan', key: '__total__', color: '#1e40af', icon: '🎯', target: TARGET_POSM.total, terpasang: totalTerpasang },
        { label: 'Stiker Chiller', key: 'sticker', color: '#10b981', icon: '🏷️', target: TARGET_POSM.sticker },
        { label: 'Banner Kantin', key: 'banner', color: '#8b5cf6', icon: '🚩', target: TARGET_POSM.banner },
        { label: 'Taplak Meja', key: 'tablecloth', color: '#f59e0b', icon: '🧵', target: TARGET_POSM.tablecloth },
        { label: 'Floor Mat', key: 'floormat', color: '#ec4899', icon: '🟪', target: TARGET_POSM.floormat },
        { label: 'Tray', key: 'tray', color: '#06b6d4', icon: '🍽️', target: TARGET_POSM.tray },
    ];

    return (
        <Grid container spacing={2} sx={{ mb: 3 }}>
            {posmItems.map((item) => {
                const data = item.key === '__total__' ? null : posmStats[item.key];
                const terpasang = item.key === '__total__' ? item.terpasang : (data?.terpasang || 0);
                const target = item.target || 0;

                // ===== FIX: Persentase vs TARGET (bukan total data POSM) =====
                const pct = target > 0 ? Math.round((terpasang / target) * 100) : 0;
                const barWidth = Math.min(pct, 100); // cap 100% biar bar tidak overflow
                const isDone = terpasang >= target;
                const kurang = Math.max(target - terpasang, 0);

                return (
                    <Grid size={{ xs: 6, sm: 4, md: 2 }} key={item.key}>
                        <Card
                            variant="outlined"
                            sx={{
                                height: '100%',
                                borderRadius: 3,
                                border: item.key === '__total__' ? `2px solid ${item.color}40` : 'none',
                                background: `linear-gradient(135deg, ${item.color}08 0%, ${item.color}03 100%)`,
                                boxShadow: '0 4px 20px rgba(0,0,0,0.04)',
                                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                '&:hover': { transform: 'translateY(-4px)', boxShadow: `0 12px 32px ${item.color}20` },
                            }}
                        >
                            <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                                <Typography sx={{ fontSize: '0.68rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', mb: 0.5 }}>
                                    {item.icon} {item.label}
                                </Typography>
                                <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.5 }}>
                                    <Typography sx={{ fontSize: '1.75rem', fontWeight: 800, color: item.color, lineHeight: 1 }}>
                                        {terpasang}
                                    </Typography>
                                    <Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#94a3b8' }}>
                                        / {target}
                                    </Typography>
                                </Box>
                                <Typography sx={{ fontSize: '0.68rem', color: isDone ? '#059669' : '#94a3b8', mt: 0.5, fontWeight: isDone ? 700 : 400 }}>
                                    {isDone ? `✅ Target tercapai (${pct}%)` : `${pct}% — kurang ${kurang}`}
                                </Typography>
                                <Box sx={{ mt: 1.5, height: 6, bgcolor: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
                                    <Box sx={{
                                        height: '100%',
                                        width: `${barWidth}%`,
                                        bgcolor: isDone ? '#10b981' : item.color,
                                        borderRadius: 999,
                                        transition: 'width 0.5s ease',
                                    }} />
                                </Box>
                            </CardContent>
                        </Card>
                    </Grid>
                );
            })}
        </Grid>
    );
};

// ===== POSM DETAIL TABLE =====
export const PosmDetailTable = ({ posmData }) => (
    <Card variant="outlined" sx={{ borderRadius: 3, border: 'none', bgcolor: 'white', mb: 3, boxShadow: '0 4px 20px rgba(0,0,0,0.04)' }}>
        <CardContent sx={{ p: 2.5 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} spacing={1} sx={{ mb: 2 }}>
                <Box>
                    <Typography fontWeight={800} color="#0f172a" sx={{ fontSize: '1.1rem', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Package size={20} color={COLORS.teal} />
                        Detail Pemasangan POSM
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ mt: 0.25, display: 'block' }}>
                        Monitoring status pemasangan per jenis material promosi.
                    </Typography>
                </Box>
                <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                    <Chip size="small" color="primary" variant="outlined" label={`${posmData.length} data POSM`} sx={{ fontWeight: 600 }} />
                    <DownloadButton onClick={() => downloadDetailPosmExcel(posmData)} disabled={posmData.length === 0} />
                </Stack>
            </Stack>
            <TableContainer sx={{ overflow: 'auto', borderRadius: 2.5, border: '1px solid #e2e8f0', maxHeight: 500, '& table': { borderCollapse: 'separate', borderSpacing: 0 } }}>
                <Table size="small" sx={{
                    minWidth: 1200,
                    '& th': { fontWeight: 700, fontSize: 10, textAlign: 'center', whiteSpace: 'normal', lineHeight: 1.2, py: 1.2, letterSpacing: '0.02em', borderBottom: '1px solid rgba(255,255,255,0.2)', color: '#fff' },
                    '& td': { fontSize: 11, whiteSpace: 'nowrap', py: 1 },
                    '& tbody tr:hover': { bgcolor: '#f8fafc' },
                }}>
                    <TableHead>
                        <TableRow>
                            <TableCell rowSpan={2} sx={{ minWidth: 50, textAlign: 'center', bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>No</TableCell>
                            <TableCell rowSpan={2} sx={{ minWidth: 100, textAlign: 'center', bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>Tanggal</TableCell>
                            <TableCell rowSpan={2} sx={{ minWidth: 90, textAlign: 'center', bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>Area</TableCell>
                            <TableCell rowSpan={2} sx={{ minWidth: 180, textAlign: 'left', bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>Nama Sekolah</TableCell>
                            <TableCell rowSpan={2} sx={{ minWidth: 180, textAlign: 'left', bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>Nama Kantin</TableCell>
                            <TableCell rowSpan={2} sx={{ minWidth: 120, bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>Nama Personil</TableCell>
                            <TableCell colSpan={5} sx={{ bgcolor: COLORS.headerTerkirim, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 4, fontSize: 11, letterSpacing: '0.05em' }}>STATUS PEMASANGAN POSM</TableCell>
                        </TableRow>
                        <TableRow>
                            {['Stiker', 'Banner', 'Taplak', 'Floor Mat', 'Tray'].map((h, i) => {
                                const colors = ['#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];
                                return (
                                    <TableCell key={h} sx={{ bgcolor: colors[i], fontSize: 9, fontWeight: 700, position: 'sticky', top: 44, zIndex: 3, color: '#fff' }}>{h}</TableCell>
                                );
                            })}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {posmData.length > 0 ? posmData.map((p, idx) => {
                            const fields = ['stikerChiller', 'bannerKantin', 'taplakMeja', 'floorMat', 'tray'];
                            return (
                                <TableRow key={p.id || idx} hover>
                                    <TableCell sx={{ fontWeight: 600, color: '#64748b' }}>{idx + 1}</TableCell>
                                    <TableCell sx={{ fontSize: 10 }}>{formatTanggalDisplay(p.tanggal)}</TableCell>
                                    <TableCell sx={{ fontWeight: 700, color: COLORS.primary }}>{getArea(p)}</TableCell>
                                    <TableCell sx={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.namaSekolah || '-'}</TableCell>
                                    <TableCell sx={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.kantinName || p.namaKantin || '-'}</TableCell>
                                    <TableCell>{p.namaPersonil || '-'}</TableCell>
                                    {fields.map(f => {
                                        const style = getPosmStatusColor(p[f]);
                                        return (
                                            <TableCell key={f} sx={{ bgcolor: style.bg, color: style.color, fontWeight: 700, fontSize: 10, textAlign: 'center', border: `1px solid ${style.border}` }}>
                                                {p[f] || '-'}
                                            </TableCell>
                                        );
                                    })}
                                </TableRow>
                            );
                        }) : (
                            <TableRow>
                                <TableCell colSpan={11} align="center" sx={{ py: 4, color: '#94a3b8' }}>
                                    Tidak ada data POSM untuk filter ini.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5, fontStyle: 'italic', fontSize: '0.72rem' }}>
                <strong>Legend:</strong> 🟢 Terpasang | 🔴 Tidak Terpasang | ⏳ Belum ada data.
            </Typography>
        </CardContent>
    </Card>
);

// ===== POSM SECTION =====
export const PosmSection = ({ posmData, posmStats }) => (
    <>
        <Card variant="outlined" sx={{ borderRadius: 3, border: 'none', bgcolor: 'white', mb: 3, boxShadow: '0 4px 20px rgba(0,0,0,0.04)' }}>
            <CardContent sx={{ p: 2.5 }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} spacing={1} sx={{ mb: 2 }}>
                    <Box>
                        <Typography fontWeight={800} color="#0f172a" sx={{ fontSize: '1.1rem', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Target size={20} color={COLORS.teal} />
                            Summary Pemasangan POSM vs Target
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.25, display: 'block' }}>
                            Progress pemasangan POSM Kantin.
                        </Typography>
                    </Box>
                    <DownloadButton onClick={() => downloadSummaryPosmExcel(posmStats, posmData)} disabled={posmData.length === 0} />
                </Stack>
                <PosmSummaryCards posmStats={posmStats} />
            </CardContent>
        </Card>
        <PosmDetailTable posmData={posmData} posmStats={posmStats} />
    </>
);
