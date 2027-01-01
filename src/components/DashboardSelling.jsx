// src/components/DashboardSelling.jsx
import React, { useMemo, useState } from 'react';
import {
    Box, Button, Card, CardContent, Chip, Stack, Tab, Tabs,
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography
} from '@mui/material';
import { Store, MapPin, Download, Trophy, EyeOff } from 'lucide-react';
import * as XLSX from 'xlsx-js-style';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';
import { COLORS, formatPcs, formatKarton, formatNumber, toCartons } from '../utils/dashboardHelpers';

// ===== HELPER: Warna Kategori =====
const getKategoriStyle = (kategori) => {
    const v = String(kategori || '').trim().toLowerCase();
    if (v === 'prioritas') return { bg: '#ecfdf5', color: '#065f46', border: '#a7f3d0' };
    if (v === 'others') return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
    return { bg: '#f8fafc', color: '#64748b', border: '#e2e8f0' };
};

// ===== TOMBOL DOWNLOAD KONSISTEN =====
const DownloadButton = ({ onClick, disabled }) => (
    <Button
        variant="outlined" size="small" onClick={onClick} disabled={disabled}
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

// ===== HITUNG DATA SELLING =====
const buildSellingKantin = (outletDetailAll, hideZero) => {
    const rows = outletDetailAll.map((o) => {
        const uht = o.terkirim?.uht || 0;
        const botol = o.terkirim?.botol || 0;
        const yogurt = o.terkirim?.yogurt || 0;
        const totalPcs = o.terkirimTotal || (uht + botol + yogurt);
        const uhtKrt = toCartons(uht, 'uht');
        const botolKrt = toCartons(botol, 'botol');
        const yogurtKrt = toCartons(yogurt, 'yogurt');
        const totalKrt = uhtKrt + botolKrt + yogurtKrt;
        return {
            area: o.area,
            namaSekolah: o.namaSekolah,
            namaKantin: o.namaKantin,
            kategori: o.kategori || '-',
            uht, botol, yogurt, totalPcs,
            uhtKrt, botolKrt, yogurtKrt, totalKrt,
        };
    });
    const filtered = hideZero ? rows.filter(r => r.totalPcs > 0) : rows;
    return filtered.sort((a, b) => b.totalPcs - a.totalPcs);
};

const buildSellingArea = (sellingKantin) => {
    const map = {};
    sellingKantin.forEach(r => {
        if (!map[r.area]) {
            map[r.area] = { area: r.area, jumlahKantin: 0, kantinKirim: 0, uht: 0, botol: 0, yogurt: 0, totalPcs: 0, uhtKrt: 0, botolKrt: 0, yogurtKrt: 0, totalKrt: 0 };
        }
        const d = map[r.area];
        d.jumlahKantin += 1;
        if (r.totalPcs > 0) d.kantinKirim += 1;
        d.uht += r.uht; d.botol += r.botol; d.yogurt += r.yogurt;
        d.totalPcs += r.totalPcs;
        d.uhtKrt += r.uhtKrt; d.botolKrt += r.botolKrt; d.yogurtKrt += r.yogurtKrt;
        d.totalKrt += r.totalKrt;
    });
    return Object.values(map).sort((a, b) => b.totalPcs - a.totalPcs);
};

// ===== DOWNLOAD EXCEL: BY KANTIN =====
const downloadSellingKantin = (rows) => {
    if (!rows.length) { toast.error('Tidak ada data untuk di-download.'); return; }
    const headers = ['No', 'Area', 'Nama Sekolah', 'Nama Kantin', 'UHT (PCS)', 'BOTOL (PCS)', 'YOGURT (PCS)', 'TOTAL (PCS)', 'UHT (KARTON)', 'BOTOL (KARTON)', 'YOGURT (KARTON)', 'TOTAL (KARTON)', 'KATEGORI'];
    const dataRows = rows.map((r, i) => [
        i + 1, r.area, r.namaSekolah, r.namaKantin,
        r.uht, r.botol, r.yogurt, r.totalPcs,
        Number(r.uhtKrt.toFixed(2)), Number(r.botolKrt.toFixed(2)), Number(r.yogurtKrt.toFixed(2)), Number(r.totalKrt.toFixed(2)),
        r.kategori,
    ]);
    const t = rows.reduce((a, r) => ({ uht: a.uht + r.uht, botol: a.botol + r.botol, yogurt: a.yogurt + r.yogurt, totalPcs: a.totalPcs + r.totalPcs, totalKrt: a.totalKrt + r.totalKrt }), { uht: 0, botol: 0, yogurt: 0, totalPcs: 0, totalKrt: 0 });
    const totalRow = ['', 'TOTAL', `${rows.length} kantin`, '', t.uht, t.botol, t.yogurt, t.totalPcs, '', '', '', Number(t.totalKrt.toFixed(2)), ''];
    const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows, totalRow]);
    const headerStyle = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 }, fill: { fgColor: { rgb: '1E40AF' } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true } };
    for (let c = 0; c < headers.length; c++) { const cell = ws[XLSX.utils.encode_cell({ r: 0, c })]; if (cell) cell.s = headerStyle; }
    const lastIdx = dataRows.length + 1;
    for (let c = 0; c < headers.length; c++) { const cell = ws[XLSX.utils.encode_cell({ r: lastIdx, c })]; if (cell) cell.s = { font: { bold: true, color: { rgb: '1E40AF' }, sz: 11 }, fill: { fgColor: { rgb: 'F1F5F9' } }, alignment: { horizontal: 'center' }, border: { top: { style: 'medium', color: { rgb: 'CBD5E1' } } } }; }
    ws['!cols'] = [{ wch: 5 }, { wch: 14 }, { wch: 25 }, { wch: 25 }, { wch: 11 }, { wch: 12 }, { wch: 13 }, { wch: 12 }, { wch: 13 }, { wch: 14 }, { wch: 14 }, { wch: 13 }, { wch: 12 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Selling Kantin');
    saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), `Selling_Kantin_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success('✅ Selling Kantin berhasil di-download!');
};

// ===== DOWNLOAD EXCEL: BY AREA =====
const downloadSellingArea = (rows) => {
    if (!rows.length) { toast.error('Tidak ada data untuk di-download.'); return; }
    const headers = ['No', 'Area', 'Jumlah Kantin', 'Kantin Kirim', 'UHT (PCS)', 'BOTOL (PCS)', 'YOGURT (PCS)', 'TOTAL (PCS)', 'UHT (KARTON)', 'BOTOL (KARTON)', 'YOGURT (KARTON)', 'TOTAL (KARTON)'];
    const dataRows = rows.map((r, i) => [
        i + 1, r.area, r.jumlahKantin, r.kantinKirim,
        r.uht, r.botol, r.yogurt, r.totalPcs,
        Number(r.uhtKrt.toFixed(2)), Number(r.botolKrt.toFixed(2)), Number(r.yogurtKrt.toFixed(2)), Number(r.totalKrt.toFixed(2)),
    ]);
    const t = rows.reduce((a, r) => ({ jk: a.jk + r.jumlahKantin, kk: a.kk + r.kantinKirim, uht: a.uht + r.uht, botol: a.botol + r.botol, yogurt: a.yogurt + r.yogurt, totalPcs: a.totalPcs + r.totalPcs, totalKrt: a.totalKrt + r.totalKrt }), { jk: 0, kk: 0, uht: 0, botol: 0, yogurt: 0, totalPcs: 0, totalKrt: 0 });
    const totalRow = ['', 'TOTAL', t.jk, t.kk, t.uht, t.botol, t.yogurt, t.totalPcs, '', '', '', Number(t.totalKrt.toFixed(2))];
    const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows, totalRow]);
    const headerStyle = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 }, fill: { fgColor: { rgb: '1E40AF' } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true } };
    for (let c = 0; c < headers.length; c++) { const cell = ws[XLSX.utils.encode_cell({ r: 0, c })]; if (cell) cell.s = headerStyle; }
    const lastIdx = dataRows.length + 1;
    for (let c = 0; c < headers.length; c++) { const cell = ws[XLSX.utils.encode_cell({ r: lastIdx, c })]; if (cell) cell.s = { font: { bold: true, color: { rgb: '1E40AF' }, sz: 11 }, fill: { fgColor: { rgb: 'F1F5F9' } }, alignment: { horizontal: 'center' }, border: { top: { style: 'medium', color: { rgb: 'CBD5E1' } } } }; }
    ws['!cols'] = [{ wch: 5 }, { wch: 16 }, { wch: 14 }, { wch: 13 }, { wch: 11 }, { wch: 12 }, { wch: 13 }, { wch: 12 }, { wch: 13 }, { wch: 14 }, { wch: 14 }, { wch: 13 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Selling Area');
    saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), `Selling_Area_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success('✅ Selling Area berhasil di-download!');
};

// ===== CELL: RANK BADGE =====
const RankCell = ({ idx }) => {
    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : null;
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5 }}>
            <Typography sx={{ fontSize: 12, fontWeight: 600, color: medal ? 'transparent' : '#64748b', width: medal ? 0 : 'auto' }}>{idx + 1}</Typography>
            {medal && <span style={{ fontSize: 14 }}>{medal}</span>}
        </Box>
    );
};

// ===== CELL: TOTAL PCS (bold + warna top3) =====
const TotalPcsCell = ({ value, rank }) => {
    const color = rank === 0 ? '#d97706' : rank === 1 ? '#64748b' : rank === 2 ? '#b45309' : COLORS.primary;
    return <Typography align="right" sx={{ fontWeight: 800, fontSize: 12, color }}>{formatPcs(value)}</Typography>;
};

// ===== COMPONENT UTAMA =====
export const SellingKantinTable = ({ outletDetailAll }) => {
    const [view, setView] = useState(0); // 0 = kantin, 1 = area
    const [hideZero, setHideZero] = useState(false);

    const sellingKantin = useMemo(() => buildSellingKantin(outletDetailAll, hideZero), [outletDetailAll, hideZero]);
    const sellingArea = useMemo(() => buildSellingArea(sellingKantin), [sellingKantin]);

    const totalPcs = sellingKantin.reduce((s, r) => s + r.totalPcs, 0);
    const totalKrt = sellingKantin.reduce((s, r) => s + r.totalKrt, 0);
    const kantinKirim = sellingKantin.filter(r => r.totalPcs > 0).length;

    const commonTableSx = {
        minWidth: view === 0 ? 1500 : 1250,
        '& th': { fontWeight: 700, fontSize: 10, textAlign: 'center', whiteSpace: 'normal', lineHeight: 1.2, py: 1.2, letterSpacing: '0.02em', borderBottom: '1px solid rgba(255,255,255,0.2)', color: '#fff' },
        '& td': { fontSize: 11, whiteSpace: 'nowrap', py: 1 },
        '& tbody tr:hover': { bgcolor: '#f8fafc' },
    };
    const stickyRow1 = { position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 };
    const stickyRow2 = { position: 'sticky', top: 44, zIndex: 3, fontSize: 9, fontWeight: 700 };

    return (
        <Card variant="outlined" sx={{ borderRadius: 3, border: 'none', bgcolor: 'white', mb: 3, boxShadow: '0 4px 20px rgba(0,0,0,0.04)' }}>
            <CardContent sx={{ p: 2.5 }}>
                {/* ===== HEADER + TABS + DOWNLOAD ===== */}
                <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} spacing={1.5} sx={{ mb: 2 }}>
                    <Box>
                        <Typography fontWeight={800} color="#0f172a" sx={{ fontSize: '1.1rem', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Trophy size={20} color="#d97706" />
                            Selling Kantin
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.25, display: 'block' }}>
                            Volume PO Terdelivery (selling) — {formatPcs(totalPcs)} PCS / {formatKarton(totalKrt)} karton dari {kantinKirim} kantin aktif kirim.
                        </Typography>
                    </Box>
                    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5, alignItems: 'center' }}>
                        <Chip
                            size="small"
                            icon={<EyeOff size={13} />}
                            label={hideZero ? 'Menyembunyikan 0 kirim' : 'Tampilkan semua kantin'}
                            onClick={() => setHideZero(v => !v)}
                            sx={{ fontWeight: 600, cursor: 'pointer', bgcolor: hideZero ? '#fffbeb' : '#f1f5f9', color: hideZero ? '#92400e' : '#475569', border: `1px solid ${hideZero ? '#fde68a' : '#e2e8f0'}` }}
                        />
                        <DownloadButton
                            onClick={() => view === 0 ? downloadSellingKantin(sellingKantin) : downloadSellingArea(sellingArea)}
                            disabled={sellingKantin.length === 0}
                        />
                    </Stack>
                </Stack>

                {/* ===== TABS ===== */}
                <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
                    <Tabs value={view} onChange={(e, v) => setView(v)} variant="scrollable" scrollButtons="auto">
                        <Tab icon={<Store size={16} />} iconPosition="start" label={`By Kantin (${sellingKantin.length})`} sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.85rem', minHeight: 44 }} />
                        <Tab icon={<MapPin size={16} />} iconPosition="start" label={`By Area (${sellingArea.length})`} sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.85rem', minHeight: 44 }} />
                    </Tabs>
                </Box>

                {/* ===== TABLE: BY KANTIN ===== */}
                {view === 0 && (
                    <TableContainer sx={{ overflow: 'auto', borderRadius: 2.5, border: '1px solid #e2e8f0', maxHeight: 600, '& table': { borderCollapse: 'separate', borderSpacing: 0 } }}>
                        <Table size="small" sx={commonTableSx}>
                            <TableHead>
                                <TableRow>
                                    <TableCell rowSpan={2} sx={{ minWidth: 60, textAlign: 'center', bgcolor: COLORS.headerMain, ...stickyRow1 }}>No</TableCell>
                                    <TableCell rowSpan={2} sx={{ minWidth: 90, textAlign: 'center', bgcolor: COLORS.headerMain, ...stickyRow1 }}>Area</TableCell>
                                    <TableCell rowSpan={2} sx={{ minWidth: 180, textAlign: 'left', bgcolor: COLORS.headerMain, ...stickyRow1 }}>Nama Sekolah</TableCell>
                                    <TableCell rowSpan={2} sx={{ minWidth: 180, textAlign: 'left', bgcolor: COLORS.headerMain, ...stickyRow1 }}>Nama Kantin</TableCell>
                                    <TableCell colSpan={4} sx={{ bgcolor: COLORS.headerTerkirim, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 4, fontSize: 11, letterSpacing: '0.05em' }}>PO TERDELIVERY (PCS)</TableCell>
                                    <TableCell colSpan={4} sx={{ bgcolor: '#0d9488', position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 4, fontSize: 11, letterSpacing: '0.05em' }}>PO TERDELIVERY (KARTON)</TableCell>
                                    <TableCell rowSpan={2} sx={{ minWidth: 120, textAlign: 'center', bgcolor: COLORS.headerMain, ...stickyRow1 }}>KATEGORI</TableCell>
                                </TableRow>
                                <TableRow>
                                    {['UHT', 'BOTOL', 'YOGURT', 'TOTAL'].map(h => (
                                        <TableCell key={`p-${h}`} sx={{ bgcolor: COLORS.headerTerkirim, ...stickyRow2 }}>{h} (pcs)</TableCell>
                                    ))}
                                    {['UHT', 'BOTOL', 'YOGURT', 'TOTAL'].map(h => (
                                        <TableCell key={`k-${h}`} sx={{ bgcolor: '#0d9488', ...stickyRow2 }}>{h} (karton)</TableCell>
                                    ))}
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {sellingKantin.length > 0 ? sellingKantin.map((r, idx) => {
                                    const katStyle = getKategoriStyle(r.kategori);
                                    return (
                                        <TableRow key={`${r.area}-${r.namaSekolah}-${r.namaKantin}`} hover sx={{ bgcolor: idx < 3 && r.totalPcs > 0 ? '#fffbeb' : 'transparent' }}>
                                            <TableCell><RankCell idx={idx} /></TableCell>
                                            <TableCell sx={{ fontWeight: 700, color: COLORS.primary }}>{r.area}</TableCell>
                                            <TableCell sx={{ fontWeight: 600, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.namaSekolah}</TableCell>
                                            <TableCell sx={{ fontWeight: 600, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.namaKantin}</TableCell>
                                            <TableCell align="right">{formatPcs(r.uht)}</TableCell>
                                            <TableCell align="right">{formatPcs(r.botol)}</TableCell>
                                            <TableCell align="right">{formatPcs(r.yogurt)}</TableCell>
                                            <TableCell><TotalPcsCell value={r.totalPcs} rank={idx} /></TableCell>
                                            <TableCell align="right">{formatKarton(r.uhtKrt)}</TableCell>
                                            <TableCell align="right">{formatKarton(r.botolKrt)}</TableCell>
                                            <TableCell align="right">{formatKarton(r.yogurtKrt)}</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatKarton(r.totalKrt)}</TableCell>
                                            <TableCell align="center">
                                                <Chip label={String(r.kategori || '-').toUpperCase()} size="small" sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700, borderRadius: 999, bgcolor: katStyle.bg, color: katStyle.color, border: `1px solid ${katStyle.border}` }} />
                                            </TableCell>
                                        </TableRow>
                                    );
                                }) : (
                                    <TableRow><TableCell colSpan={13} align="center" sx={{ py: 4, color: '#94a3b8' }}>Tidak ada data selling untuk filter ini.</TableCell></TableRow>
                                )}
                                {sellingKantin.length > 0 && (
                                    <TableRow sx={{ '& td': { fontWeight: 800, bgcolor: '#f1f5f9', borderTop: '2px solid #cbd5e1', fontSize: 12 } }}>
                                        <TableCell colSpan={4} align="center" sx={{ color: COLORS.primary }}>TOTAL ({sellingKantin.length} kantin)</TableCell>
                                        <TableCell align="right">{formatPcs(sellingKantin.reduce((s, r) => s + r.uht, 0))}</TableCell>
                                        <TableCell align="right">{formatPcs(sellingKantin.reduce((s, r) => s + r.botol, 0))}</TableCell>
                                        <TableCell align="right">{formatPcs(sellingKantin.reduce((s, r) => s + r.yogurt, 0))}</TableCell>
                                        <TableCell align="right" sx={{ color: COLORS.primary }}>{formatPcs(totalPcs)}</TableCell>
                                        <TableCell align="right">{formatKarton(sellingKantin.reduce((s, r) => s + r.uhtKrt, 0))}</TableCell>
                                        <TableCell align="right">{formatKarton(sellingKantin.reduce((s, r) => s + r.botolKrt, 0))}</TableCell>
                                        <TableCell align="right">{formatKarton(sellingKantin.reduce((s, r) => s + r.yogurtKrt, 0))}</TableCell>
                                        <TableCell align="right" sx={{ color: COLORS.primary }}>{formatKarton(totalKrt)}</TableCell>
                                        <TableCell align="center">-</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}

                {/* ===== TABLE: BY AREA ===== */}
                {view === 1 && (
                    <TableContainer sx={{ overflow: 'auto', borderRadius: 2.5, border: '1px solid #e2e8f0', maxHeight: 600, '& table': { borderCollapse: 'separate', borderSpacing: 0 } }}>
                        <Table size="small" sx={commonTableSx}>
                            <TableHead>
                                <TableRow>
                                    <TableCell rowSpan={2} sx={{ minWidth: 60, textAlign: 'center', bgcolor: COLORS.headerMain, ...stickyRow1 }}>No</TableCell>
                                    <TableCell rowSpan={2} sx={{ minWidth: 120, textAlign: 'center', bgcolor: COLORS.headerMain, ...stickyRow1 }}>Area</TableCell>
                                    <TableCell rowSpan={2} sx={{ minWidth: 90, textAlign: 'center', bgcolor: COLORS.headerMain, ...stickyRow1 }}>Jumlah Kantin</TableCell>
                                    <TableCell rowSpan={2} sx={{ minWidth: 90, textAlign: 'center', bgcolor: COLORS.headerMain, ...stickyRow1 }}>Kantin Kirim</TableCell>
                                    <TableCell colSpan={4} sx={{ bgcolor: COLORS.headerTerkirim, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 4, fontSize: 11, letterSpacing: '0.05em' }}>PO TERDELIVERY (PCS)</TableCell>
                                    <TableCell colSpan={4} sx={{ bgcolor: '#0d9488', position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 4, fontSize: 11, letterSpacing: '0.05em' }}>PO TERDELIVERY (KARTON)</TableCell>
                                </TableRow>
                                <TableRow>
                                    {['UHT', 'BOTOL', 'YOGURT', 'TOTAL'].map(h => (
                                        <TableCell key={`p-${h}`} sx={{ bgcolor: COLORS.headerTerkirim, ...stickyRow2 }}>{h} (pcs)</TableCell>
                                    ))}
                                    {['UHT', 'BOTOL', 'YOGURT', 'TOTAL'].map(h => (
                                        <TableCell key={`k-${h}`} sx={{ bgcolor: '#0d9488', ...stickyRow2 }}>{h} (karton)</TableCell>
                                    ))}
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {sellingArea.length > 0 ? sellingArea.map((r, idx) => (
                                    <TableRow key={r.area} hover sx={{ bgcolor: idx < 3 ? '#fffbeb' : 'transparent' }}>
                                        <TableCell><RankCell idx={idx} /></TableCell>
                                        <TableCell sx={{ fontWeight: 700, color: COLORS.primary, fontSize: 13 }}>{r.area}</TableCell>
                                        <TableCell align="center" sx={{ fontWeight: 600 }}>{formatNumber(r.jumlahKantin)}</TableCell>
                                        <TableCell align="center" sx={{ fontWeight: 700, color: '#059669' }}>{formatNumber(r.kantinKirim)}</TableCell>
                                        <TableCell align="right">{formatPcs(r.uht)}</TableCell>
                                        <TableCell align="right">{formatPcs(r.botol)}</TableCell>
                                        <TableCell align="right">{formatPcs(r.yogurt)}</TableCell>
                                        <TableCell><TotalPcsCell value={r.totalPcs} rank={idx} /></TableCell>
                                        <TableCell align="right">{formatKarton(r.uhtKrt)}</TableCell>
                                        <TableCell align="right">{formatKarton(r.botolKrt)}</TableCell>
                                        <TableCell align="right">{formatKarton(r.yogurtKrt)}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatKarton(r.totalKrt)}</TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow><TableCell colSpan={12} align="center" sx={{ py: 4, color: '#94a3b8' }}>Tidak ada data.</TableCell></TableRow>
                                )}
                                {sellingArea.length > 0 && (
                                    <TableRow sx={{ '& td': { fontWeight: 800, bgcolor: '#f1f5f9', borderTop: '2px solid #cbd5e1', fontSize: 12 } }}>
                                        <TableCell colSpan={2} align="center" sx={{ color: COLORS.primary }}>TOTAL</TableCell>
                                        <TableCell align="center">{formatNumber(sellingArea.reduce((s, r) => s + r.jumlahKantin, 0))}</TableCell>
                                        <TableCell align="center">{formatNumber(sellingArea.reduce((s, r) => s + r.kantinKirim, 0))}</TableCell>
                                        <TableCell align="right">{formatPcs(sellingArea.reduce((s, r) => s + r.uht, 0))}</TableCell>
                                        <TableCell align="right">{formatPcs(sellingArea.reduce((s, r) => s + r.botol, 0))}</TableCell>
                                        <TableCell align="right">{formatPcs(sellingArea.reduce((s, r) => s + r.yogurt, 0))}</TableCell>
                                        <TableCell align="right" sx={{ color: COLORS.primary }}>{formatPcs(totalPcs)}</TableCell>
                                        <TableCell align="right">{formatKarton(sellingArea.reduce((s, r) => s + r.uhtKrt, 0))}</TableCell>
                                        <TableCell align="right">{formatKarton(sellingArea.reduce((s, r) => s + r.botolKrt, 0))}</TableCell>
                                        <TableCell align="right">{formatKarton(sellingArea.reduce((s, r) => s + r.yogurtKrt, 0))}</TableCell>
                                        <TableCell align="right" sx={{ color: COLORS.primary }}>{formatKarton(totalKrt)}</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}

                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5, fontStyle: 'italic', fontSize: '0.72rem' }}>
                    Catatan: Diurutkan berdasarkan Total PCS terbanyak. 🥇🥈🥉 = Top 3 selling. Konversi karton: UHT 40 PCS, Botol 24 PCS, Yogurt 24 PCS.
                </Typography>
            </CardContent>
        </Card>
    );
};