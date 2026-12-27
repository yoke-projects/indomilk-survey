// src/components/DashboardTables.jsx
import React from 'react';
import { Box, Button, Card, CardContent, Chip, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { Building2, ClipboardList, Filter, XCircle, Clock, CheckCircle, TrendingUp, AlertCircle, Download } from 'lucide-react';
import * as XLSX from 'xlsx-js-style';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';
import { COLORS, formatPcs, formatKarton, formatNumber, toCartons } from '../utils/dashboardHelpers';

// ===== TOMBOL DOWNLOAD KONSISTEN =====
const DownloadButton = ({ onClick, disabled }) => (
    <Button
        variant="outlined"
        size="small"
        onClick={onClick}
        disabled={disabled}
        startIcon={<Download size={14} />}
        sx={{
            borderRadius: 999,
            borderColor: '#10b981',
            color: '#10b981',
            textTransform: 'none',
            fontWeight: 600,
            fontSize: '0.75rem',
            px: 2,
            height: 32,
            minWidth: 140,
            '&:hover': { borderColor: '#059669', bgcolor: 'rgba(16,185,129,0.04)' },
            '&.Mui-disabled': { borderColor: '#d1d5db', color: '#9ca3af' },
        }}
    >
        Download Excel
    </Button>
);

// ===== HELPER: Warna Kategori =====
const getKategoriStyle = (kategori) => {
    const v = String(kategori || '').trim().toLowerCase();
    if (v === 'prioritas') return { bg: '#ecfdf5', color: '#065f46', border: '#a7f3d0' };
    if (v === 'others') return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
    return { bg: '#f8fafc', color: '#64748b', border: '#e2e8f0' };
};

// ===== DOWNLOAD SUMMARY EXCEL =====
const downloadSummaryExcel = (summary) => {
    if (summary.rows.length === 0) { toast.error('Tidak ada data untuk di-download.'); return; }
    const headerRow1 = ['No', 'Area', 'Total Kantin', 'Kantin Belum PO', 'Kantin Sudah PO', 'Kantin PO + Terkirim', 'Kantin PO Belum Terdistribusi', 'PO (Karton)', 'Terdelivery (Karton)', 'Gap PO (Karton)', 'PO (PCS)', 'Terdelivery (PCS)', 'Gap (PCS)'];
    const dataRows = summary.rows.map((row, idx) => [idx + 1, row.area, row.totalKantin, row.belumPO, row.sudahPO, row.poTerkirim, row.poBelumDistribusi, Number(row.poCartons.toFixed(2)), Number(row.deliveredCartons.toFixed(2)), Number(row.gapCartons.toFixed(2)), row.poPcs, row.deliveredPcs, row.gapPcs]);
    const totalRow = ['', 'TOTAL', summary.total.totalKantin, summary.total.belumPO, summary.total.sudahPO, summary.total.poTerkirim, summary.total.poBelumDistribusi, Number(summary.total.poCartons.toFixed(2)), Number(summary.total.deliveredCartons.toFixed(2)), Number(summary.total.gapCartons.toFixed(2)), summary.total.poPcs, summary.total.deliveredPcs, summary.total.gapPcs];
    const allRows = [headerRow1, ...dataRows, totalRow];
    const ws = XLSX.utils.aoa_to_sheet(allRows);
    const headerStyle = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 }, fill: { fgColor: { rgb: '1E40AF' } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true } };
    for (let c = 0; c < headerRow1.length; c++) { const cell = ws[XLSX.utils.encode_cell({ r: 0, c })]; if (cell) cell.s = headerStyle; }
    const totalStyle = { font: { bold: true, color: { rgb: '1E40AF' }, sz: 12 }, fill: { fgColor: { rgb: 'F1F5F9' } }, alignment: { horizontal: 'center', vertical: 'center' }, border: { top: { style: 'medium', color: { rgb: 'CBD5E1' } } } };
    const lastRowIdx = allRows.length - 1;
    for (let c = 0; c < headerRow1.length; c++) { const cell = ws[XLSX.utils.encode_cell({ r: lastRowIdx, c })]; if (cell) cell.s = totalStyle; }
    dataRows.forEach((_, rowIdx) => {
        const r = rowIdx + 1;
        const cellBelumPO = ws[XLSX.utils.encode_cell({ r, c: 3 })]; if (cellBelumPO) cellBelumPO.s = { font: { bold: true, color: { rgb: '991B1B' }, sz: 11 }, fill: { fgColor: { rgb: 'FEF2F2' } }, alignment: { horizontal: 'right' } };
        const cellSudahPO = ws[XLSX.utils.encode_cell({ r, c: 4 })]; if (cellSudahPO) cellSudahPO.s = { font: { bold: true, color: { rgb: '166534' }, sz: 11 }, fill: { fgColor: { rgb: 'F0FDF4' } }, alignment: { horizontal: 'right' } };
        const cellTerkirim = ws[XLSX.utils.encode_cell({ r, c: 5 })]; if (cellTerkirim) cellTerkirim.s = { font: { bold: true, color: { rgb: '065F46' }, sz: 11 }, fill: { fgColor: { rgb: 'ECFDF5' } }, alignment: { horizontal: 'right' } };
        const cellBelumDist = ws[XLSX.utils.encode_cell({ r, c: 6 })]; if (cellBelumDist) cellBelumDist.s = { font: { bold: true, color: { rgb: '92400E' }, sz: 11 }, fill: { fgColor: { rgb: 'FEF3C7' } }, alignment: { horizontal: 'right' } };
        const cellGapKrt = ws[XLSX.utils.encode_cell({ r, c: 9 })]; if (cellGapKrt) cellGapKrt.s = { font: { bold: true, color: { rgb: '9A3412' }, sz: 11 }, fill: { fgColor: { rgb: 'FFF7ED' } }, alignment: { horizontal: 'right' } };
        const cellGapPcs = ws[XLSX.utils.encode_cell({ r, c: 12 })]; if (cellGapPcs) cellGapPcs.s = { font: { bold: true, color: { rgb: '9A3412' }, sz: 11 }, fill: { fgColor: { rgb: 'FFF7ED' } }, alignment: { horizontal: 'right' } };
    });
    ws['!cols'] = [{ wch: 5 }, { wch: 18 }, { wch: 12 }, { wch: 16 }, { wch: 16 }, { wch: 20 }, { wch: 26 }, { wch: 14 }, { wch: 18 }, { wch: 16 }, { wch: 12 }, { wch: 16 }, { wch: 12 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Summary Area');
    saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), `Summary_Area_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success('✅ Summary Area berhasil di-download!');
};

// ===== DOWNLOAD DETAIL EXCEL =====
const downloadDetailExcel = (outletDetail, outletTotal) => {
    if (outletDetail.length === 0) { toast.error('Tidak ada data untuk di-download.'); return; }
    const subHeaders = ['UHT PCS', 'UHT KRT', 'BOTOL PCS', 'BOTOL KRT', 'YGH PCS', 'YGH KRT', 'Total PCS', 'Total KRT'];
    const fullHeaderRow1 = ['No', 'Area', 'Nama Sekolah', 'Nama Kantin', 'Jml PO', ...Array(8).fill('PO'), ...Array(8).fill('PO TERDELIVERY'), ...Array(8).fill('GAP (PO - TERDELIVERY)'), 'KET', 'KATEGORI'];
    const fullHeaderRow2 = ['', '', '', '', '', ...subHeaders, ...subHeaders, ...subHeaders, '', ''];
    const dataRows = outletDetail.map((o, idx) => {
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
        return [idx + 1, o.area, o.namaSekolah, o.namaKantin, o.poCount || 0, o.po.uht, Number(poKartonUht.toFixed(2)), o.po.botol, Number(poKartonBotol.toFixed(2)), o.po.yogurt, Number(poKartonYogurt.toFixed(2)), o.poTotal, Number(poKartonTotal.toFixed(2)), o.terkirim.uht, Number(terkirimKartonUht.toFixed(2)), o.terkirim.botol, Number(terkirimKartonBotol.toFixed(2)), o.terkirim.yogurt, Number(terkirimKartonYogurt.toFixed(2)), o.terkirimTotal, Number(terkirimKartonTotal.toFixed(2)), o.gapUht, Number(gapKartonUht.toFixed(2)), o.gapBotol, Number(gapKartonBotol.toFixed(2)), o.gapYogurt, Number(gapKartonYogurt.toFixed(2)), o.gapTotal, Number(gapKartonTotal.toFixed(2)), o.ket, o.kategori || '-'];
    });
    const totalRow = ['', '', '', '', '', outletTotal.poUht, Number(toCartons(outletTotal.poUht, 'uht').toFixed(2)), outletTotal.poBotol, Number(toCartons(outletTotal.poBotol, 'botol').toFixed(2)), outletTotal.poYogurt, Number(toCartons(outletTotal.poYogurt, 'yogurt').toFixed(2)), outletTotal.poTotal, Number((toCartons(outletTotal.poUht, 'uht') + toCartons(outletTotal.poBotol, 'botol') + toCartons(outletTotal.poYogurt, 'yogurt')).toFixed(2)), outletTotal.terkirimUht, Number(toCartons(outletTotal.terkirimUht, 'uht').toFixed(2)), outletTotal.terkirimBotol, Number(toCartons(outletTotal.terkirimBotol, 'botol').toFixed(2)), outletTotal.terkirimYogurt, Number(toCartons(outletTotal.terkirimYogurt, 'yogurt').toFixed(2)), outletTotal.terkirimTotal, Number((toCartons(outletTotal.terkirimUht, 'uht') + toCartons(outletTotal.terkirimBotol, 'botol') + toCartons(outletTotal.terkirimYogurt, 'yogurt')).toFixed(2)), outletTotal.gapUht, Number(toCartons(outletTotal.gapUht, 'uht').toFixed(2)), outletTotal.gapBotol, Number(toCartons(outletTotal.gapBotol, 'botol').toFixed(2)), outletTotal.gapYogurt, Number(toCartons(outletTotal.gapYogurt, 'yogurt').toFixed(2)), outletTotal.gapTotal, Number((toCartons(outletTotal.gapUht, 'uht') + toCartons(outletTotal.gapBotol, 'botol') + toCartons(outletTotal.gapYogurt, 'yogurt')).toFixed(2)), `Belum PO: ${outletTotal.belumPO} | Belum Kirim: ${outletTotal.belumKirim} | Belum Lengkap: ${outletTotal.belumLengkap} | Sudah Kirim: ${outletTotal.sudahKirim} | Over: ${outletTotal.overDelivery}`, '-'];
    const allRows = [fullHeaderRow1, fullHeaderRow2, ...dataRows, totalRow];
    const ws = XLSX.utils.aoa_to_sheet(allRows);
    const headerMainStyle = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 }, fill: { fgColor: { rgb: '1E40AF' } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true } };
    const headerPOStyle = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 }, fill: { fgColor: { rgb: '1E3A8A' } }, alignment: { horizontal: 'center', vertical: 'center' } };
    const headerTerkirimStyle = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 }, fill: { fgColor: { rgb: '0F766E' } }, alignment: { horizontal: 'center', vertical: 'center' } };
    const headerGapStyle = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 }, fill: { fgColor: { rgb: '92400E' } }, alignment: { horizontal: 'center', vertical: 'center' } };
    const subHeaderStyle = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 9 }, alignment: { horizontal: 'center', vertical: 'center' } };
    const totalStyle = { font: { bold: true, color: { rgb: '1E40AF' }, sz: 11 }, fill: { fgColor: { rgb: 'F1F5F9' } }, alignment: { horizontal: 'center', vertical: 'center' }, border: { top: { style: 'medium', color: { rgb: 'CBD5E1' } } } };
    for (let c = 0; c < fullHeaderRow1.length; c++) { const cell = ws[XLSX.utils.encode_cell({ r: 0, c })]; if (cell) { if (c <= 4) cell.s = headerMainStyle; else if (c <= 12) cell.s = headerPOStyle; else if (c <= 20) cell.s = headerTerkirimStyle; else if (c <= 28) cell.s = headerGapStyle; else cell.s = headerMainStyle; } }
    for (let c = 0; c < fullHeaderRow2.length; c++) { const cell = ws[XLSX.utils.encode_cell({ r: 1, c })]; if (cell) { if (c <= 4 || c >= 29) cell.s = { ...subHeaderStyle, fill: { fgColor: { rgb: '1E40AF' } } }; else if (c <= 12) cell.s = { ...subHeaderStyle, fill: { fgColor: { rgb: '1E3A8A' } } }; else if (c <= 20) cell.s = { ...subHeaderStyle, fill: { fgColor: { rgb: '0F766E' } } }; else if (c <= 28) cell.s = { ...subHeaderStyle, fill: { fgColor: { rgb: '92400E' } } }; } }
    const lastRowIdx = allRows.length - 1;
    for (let c = 0; c < fullHeaderRow1.length; c++) { const cell = ws[XLSX.utils.encode_cell({ r: lastRowIdx, c })]; if (cell) cell.s = totalStyle; }
    dataRows.forEach((_, rowIdx) => { const r = rowIdx + 2; [21, 22, 23, 24, 25, 26, 27, 28].forEach(c => { const cell = ws[XLSX.utils.encode_cell({ r, c })]; if (cell && typeof cell.v === 'number') { const color = cell.v > 0 ? 'DC2626' : cell.v < 0 ? '2563EB' : '6B7280'; cell.s = { font: { bold: true, color: { rgb: color }, sz: 11 }, alignment: { horizontal: 'right' } }; } }); });
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 1, c: 0 } }, { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } }, { s: { r: 0, c: 2 }, e: { r: 1, c: 2 } }, { s: { r: 0, c: 3 }, e: { r: 1, c: 3 } }, { s: { r: 0, c: 4 }, e: { r: 1, c: 4 } }, { s: { r: 0, c: 5 }, e: { r: 0, c: 12 } }, { s: { r: 0, c: 13 }, e: { r: 0, c: 20 } }, { s: { r: 0, c: 21 }, e: { r: 0, c: 28 } }, { s: { r: 0, c: 29 }, e: { r: 1, c: 29 } }, { s: { r: 0, c: 30 }, e: { r: 1, c: 30 } }];
    ws['!cols'] = [{ wch: 5 }, { wch: 12 }, { wch: 25 }, { wch: 25 }, { wch: 8 }, ...Array(8).fill({ wch: 10 }), ...Array(8).fill({ wch: 10 }), ...Array(8).fill({ wch: 10 }), { wch: 35 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Detail Kantin');
    saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/octet-stream' }), `Detail_Kantin_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success('✅ Detail Kantin berhasil di-download!');
};

// ===== AREA SUMMARY TABLE =====
export const AreaSummaryTable = ({ summary }) => (
    <Card variant="outlined" sx={{ borderRadius: 3, border: 'none', bgcolor: 'white', mb: 3, boxShadow: '0 4px 20px rgba(0,0,0,0.04)' }}>
        <CardContent sx={{ p: 2.5 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} spacing={1} sx={{ mb: 2 }}>
                <Box>
                    <Typography fontWeight={800} color="#0f172a" sx={{ fontSize: '1.1rem', letterSpacing: '-0.02em' }}>Summary PO & Distribusi per Area</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ mt: 0.25, display: 'block' }}>Quantity in Pcs dan Karton.</Typography>
                </Box>
                <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5, alignItems: 'center' }}>
                    <Chip size="small" color="primary" variant="outlined" label={`${summary.rows.length} area`} sx={{ fontWeight: 600 }} />
                    <DownloadButton onClick={() => downloadSummaryExcel(summary)} disabled={summary.rows.length === 0} />
                </Stack>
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
);

// ===== OUTLET DETAIL TABLE =====
export const OutletDetailTable = ({ outletDetail, outletTotal, kantinStatusFilter, setKantinStatusFilter }) => {
    const statusFilters = [
        { key: 'all', label: 'Semua', icon: Building2, color: COLORS.primary },
        { key: 'belumPO', label: 'Belum PO', icon: XCircle, color: COLORS.danger },
        { key: 'belumKirim', label: 'Belum Kirim', icon: Clock, color: COLORS.orange },
        { key: 'belumLengkap', label: 'Belum Lengkap', icon: Clock, color: COLORS.warning },
        { key: 'sudahKirim', label: 'Sudah Kirim', icon: CheckCircle, color: COLORS.success },
        { key: 'overDelivery', label: 'Over', icon: TrendingUp, color: COLORS.info },
        { key: 'gap', label: 'GAP', icon: AlertCircle, color: '#dc2626' },
    ];

    return (
        <Card variant="outlined" sx={{ borderRadius: 3, border: 'none', bgcolor: 'white', mb: 3, boxShadow: '0 4px 20px rgba(0,0,0,0.04)' }}>
            <CardContent sx={{ p: 2.5 }}>
                {/* ===== BARIS 1: Judul + Chip + Download ===== */}
                <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} spacing={1} sx={{ mb: 1.5 }}>
                    <Box>
                        <Typography fontWeight={800} color="#0f172a" sx={{ fontSize: '1.1rem', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 1 }}>
                            <ClipboardList size={20} color={COLORS.primary} />
                            Detail PO per Kantin
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.25, display: 'block' }}>
                            Breakdown jumlah order vs pengiriman per kategori produk.
                        </Typography>
                    </Box>
                    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5, alignItems: 'center' }}>
                        <Chip size="small" label={`${outletDetail.length} kantin`} color="primary" variant="outlined" sx={{ fontWeight: 600 }} />
                        <DownloadButton onClick={() => downloadDetailExcel(outletDetail, outletTotal)} disabled={outletDetail.length === 0} />
                    </Stack>
                </Stack>

                {/* ===== BARIS 2: Chip status summary ===== */}
                <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5, mb: 2 }}>
                    <Chip size="small" icon={<XCircle size={14} />} label={`${outletTotal.belumPO} belum PO`} sx={{ bgcolor: '#fef2f2', color: '#991b1b', fontWeight: 600, borderColor: '#fecaca' }} />
                    <Chip size="small" icon={<Clock size={14} />} label={`${outletTotal.belumKirim} belum kirim`} sx={{ bgcolor: '#fffbeb', color: '#92400e', fontWeight: 600, borderColor: '#fde68a' }} />
                    <Chip size="small" icon={<Clock size={14} />} label={`${outletTotal.belumLengkap} belum lengkap`} sx={{ bgcolor: '#fffbeb', color: '#92400e', fontWeight: 600, borderColor: '#fde68a' }} />
                    <Chip size="small" icon={<CheckCircle size={14} />} label={`${outletTotal.sudahKirim} sudah kirim`} sx={{ bgcolor: '#f0fdf4', color: '#065f46', fontWeight: 600, borderColor: '#bbf7d0' }} />
                    <Chip size="small" icon={<TrendingUp size={14} />} label={`${outletTotal.overDelivery} over`} sx={{ bgcolor: '#eff6ff', color: '#1e40af', fontWeight: 600, borderColor: '#bfdbfe' }} />
                </Stack>

                {/* ===== Filter Status ===== */}
                <Box sx={{ mb: 2, p: 2, bgcolor: '#f8fafc', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                    <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', mb: 1.5, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <Filter size={14} /> Filter Status Kantin
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
                        {statusFilters.map((f) => {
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

                {/* ===== TABEL DETAIL ===== */}
                <TableContainer sx={{ overflow: 'auto', borderRadius: 2.5, border: '1px solid #e2e8f0', maxHeight: 600, '& table': { borderCollapse: 'separate', borderSpacing: 0 } }}>
                    <Table size="small" sx={{
                        minWidth: 1720,
                        '& th': { fontWeight: 700, fontSize: 10, textAlign: 'center', whiteSpace: 'normal', lineHeight: 1.2, py: 1.2, letterSpacing: '0.02em', borderBottom: '1px solid rgba(255,255,255,0.2)', color: '#fff' },
                        '& td': { fontSize: 11, whiteSpace: 'nowrap', py: 1 },
                        '& tbody tr:hover': { bgcolor: '#f8fafc' },
                    }}>
                        <TableHead>
                            {/* ===== BARIS 1: Header Utama ===== */}
                            <TableRow>
                                <TableCell rowSpan={2} sx={{ minWidth: 50, textAlign: 'center', bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>No</TableCell>
                                <TableCell rowSpan={2} sx={{ minWidth: 90, textAlign: 'center', bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>Area</TableCell>
                                <TableCell rowSpan={2} sx={{ minWidth: 180, textAlign: 'left', bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>Nama Sekolah</TableCell>
                                <TableCell rowSpan={2} sx={{ minWidth: 180, textAlign: 'left', bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>Nama Kantin</TableCell>
                                <TableCell rowSpan={2} sx={{ minWidth: 60, bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>Jml PO</TableCell>
                                <TableCell colSpan={8} sx={{ bgcolor: COLORS.headerPO, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 4, fontSize: 11, letterSpacing: '0.05em' }}>PO</TableCell>
                                <TableCell colSpan={8} sx={{ bgcolor: COLORS.headerTerkirim, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 4, fontSize: 11, letterSpacing: '0.05em' }}>PO TERDELIVERY</TableCell>
                                <TableCell colSpan={8} sx={{ bgcolor: COLORS.headerGap, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 4, fontSize: 11, letterSpacing: '0.05em' }}>GAP</TableCell>
                                <TableCell rowSpan={2} sx={{ minWidth: 240, textAlign: 'left', bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>KET</TableCell>
                                {/* ===== BARU: Kolom Kategori di paling kanan ===== */}
                                <TableCell rowSpan={2} sx={{ minWidth: 130, textAlign: 'center', bgcolor: COLORS.headerMain, position: 'sticky', top: 0, height: 44, boxSizing: 'border-box', zIndex: 6 }}>KATEGORI</TableCell>
                            </TableRow>
                            {/* ===== BARIS 2: Sub-Header ===== */}
                            <TableRow>
                                {['UHT PCS', 'UHT KRT', 'BOTOL PCS', 'BOTOL KRT', 'YGH PCS', 'YGH KRT', 'Total PCS', 'Total KRT'].map((h) => (
                                    <TableCell key={`po-${h}`} sx={{ bgcolor: COLORS.headerPO, fontSize: 9, fontWeight: 700, position: 'sticky', top: 44, zIndex: 3 }}>{h}</TableCell>
                                ))}
                                {['UHT PCS', 'UHT KRT', 'BOTOL PCS', 'BOTOL KRT', 'YGH PCS', 'YGH KRT', 'Total PCS', 'Total KRT'].map((h) => (
                                    <TableCell key={`terkirim-${h}`} sx={{ bgcolor: COLORS.headerTerkirim, fontSize: 9, fontWeight: 700, position: 'sticky', top: 44, zIndex: 3 }}>{h}</TableCell>
                                ))}
                                {['UHT PCS', 'UHT KRT', 'BOTOL PCS', 'BOTOL KRT', 'YGH PCS', 'YGH KRT', 'Total PCS', 'Total KRT'].map((h) => (
                                    <TableCell key={`gap-${h}`} sx={{ bgcolor: COLORS.headerGap, fontSize: 9, fontWeight: 700, position: 'sticky', top: 44, zIndex: 3 }}>{h}</TableCell>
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
                                const katStyle = getKategoriStyle(o.kategori);
                                return (
                                    <TableRow key={`${o.area}-${o.namaSekolah}-${o.namaKantin}`} hover sx={{ bgcolor: o.rowBg }}>
                                        <TableCell sx={{ fontWeight: 600, color: '#64748b' }}>{idx + 1}</TableCell>
                                        <TableCell sx={{ fontWeight: 700, color: COLORS.primary }}>{o.area}</TableCell>
                                        <TableCell sx={{ fontWeight: 600, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.namaSekolah}</TableCell>
                                        <TableCell sx={{ fontWeight: 600, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.namaKantin}</TableCell>
                                        <TableCell sx={{ fontWeight: 700 }}>{o.poCount || '-'}</TableCell>
                                        <TableCell align="right">{formatPcs(o.po.uht)}</TableCell>
                                        <TableCell align="right">{formatKarton(poKartonUht)}</TableCell>
                                        <TableCell align="right">{formatPcs(o.po.botol)}</TableCell>
                                        <TableCell align="right">{formatKarton(poKartonBotol)}</TableCell>
                                        <TableCell align="right">{formatPcs(o.po.yogurt)}</TableCell>
                                        <TableCell align="right">{formatKarton(poKartonYogurt)}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatPcs(o.poTotal)}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatKarton(poKartonTotal)}</TableCell>
                                        <TableCell align="right">{formatPcs(o.terkirim.uht)}</TableCell>
                                        <TableCell align="right">{formatKarton(terkirimKartonUht)}</TableCell>
                                        <TableCell align="right">{formatPcs(o.terkirim.botol)}</TableCell>
                                        <TableCell align="right">{formatKarton(terkirimKartonBotol)}</TableCell>
                                        <TableCell align="right">{formatPcs(o.terkirim.yogurt)}</TableCell>
                                        <TableCell align="right">{formatKarton(terkirimKartonYogurt)}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatPcs(o.terkirimTotal)}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatKarton(terkirimKartonTotal)}</TableCell>
                                        <TableCell align="right" sx={{ color: o.gapUht > 0 ? COLORS.danger : o.gapUht < 0 ? COLORS.info : '#6b7280', fontWeight: 600 }}>{formatPcs(o.gapUht)}</TableCell>
                                        <TableCell align="right" sx={{ color: o.gapUht > 0 ? COLORS.danger : o.gapUht < 0 ? COLORS.info : '#6b7280', fontWeight: 600 }}>{formatKarton(gapKartonUht)}</TableCell>
                                        <TableCell align="right" sx={{ color: o.gapBotol > 0 ? COLORS.danger : o.gapBotol < 0 ? COLORS.info : '#6b7280', fontWeight: 600 }}>{formatPcs(o.gapBotol)}</TableCell>
                                        <TableCell align="right" sx={{ color: o.gapBotol > 0 ? COLORS.danger : o.gapBotol < 0 ? COLORS.info : '#6b7280', fontWeight: 600 }}>{formatKarton(gapKartonBotol)}</TableCell>
                                        <TableCell align="right" sx={{ color: o.gapYogurt > 0 ? COLORS.danger : o.gapYogurt < 0 ? COLORS.info : '#6b7280', fontWeight: 600 }}>{formatPcs(o.gapYogurt)}</TableCell>
                                        <TableCell align="right" sx={{ color: o.gapYogurt > 0 ? COLORS.danger : o.gapYogurt < 0 ? COLORS.info : '#6b7280', fontWeight: 600 }}>{formatKarton(gapKartonYogurt)}</TableCell>
                                        <TableCell align="right" sx={{ color: o.gapTotal > 0 ? COLORS.danger : o.gapTotal < 0 ? COLORS.info : '#6b7280', fontWeight: 700 }}>{formatPcs(o.gapTotal)}</TableCell>
                                        <TableCell align="right" sx={{ color: o.gapTotal > 0 ? COLORS.danger : o.gapTotal < 0 ? COLORS.info : '#6b7280', fontWeight: 700 }}>{formatKarton(gapKartonTotal)}</TableCell>
                                        <TableCell sx={{ fontWeight: 600, color: o.ketColor, minWidth: 240 }}>
                                            <Stack direction="row" alignItems="center" spacing={0.75}>
                                                {o.status === 'belumPO' && <XCircle size={14} />}
                                                {(o.status === 'belumKirim' || o.status === 'belumLengkap') && <Clock size={14} />}
                                                {o.status === 'sudahKirim' && <CheckCircle size={14} />}
                                                {o.status === 'overDelivery' && <TrendingUp size={14} />}
                                                <span>{o.ket}</span>
                                            </Stack>
                                        </TableCell>
                                        {/* ===== BARU: Cell Kategori dengan Chip berwarna ===== */}
                                        <TableCell align="center">
                                            <Chip
                                                label={o.kategori || '-'}
                                                size="small"
                                                sx={{
                                                    height: 22,
                                                    fontSize: '0.7rem',
                                                    fontWeight: 700,
                                                    borderRadius: 999,
                                                    bgcolor: katStyle.bg,
                                                    color: katStyle.color,
                                                    border: `1px solid ${katStyle.border}`,
                                                }}
                                            />
                                        </TableCell>
                                    </TableRow>
                                );
                            }) : (
                                <TableRow><TableCell colSpan={31} align="center" sx={{ py: 4, color: '#94a3b8' }}>Tidak ada data kantin untuk filter ini.</TableCell></TableRow>
                            )}
                            {outletDetail.length > 0 && (
                                <TableRow sx={{ '& td': { fontWeight: 800, bgcolor: '#f1f5f9', borderTop: '2px solid #cbd5e1', fontSize: 12 } }}>
                                    <TableCell colSpan={4} align="center" sx={{ color: COLORS.primary }}>TOTAL ({outletDetail.length} kantin)</TableCell>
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
                                    {/* ===== BARU: Cell Kategori di Total Row ===== */}
                                    <TableCell align="center" sx={{ color: COLORS.primary }}>-</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5, fontStyle: 'italic', fontSize: '0.72rem' }}>
                    Catatan: Konversi karton → UHT: 40 PCS/karton, Botol Cair: 24 PCS/karton, Yogurt: 24 PCS/karton.
                    <br />
                    <strong>GAP</strong> = PO &gt; Terdelivery (selisih positif yang belum dikirim).
                </Typography>
            </CardContent>
        </Card>
    );
};
