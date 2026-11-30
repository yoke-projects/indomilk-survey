import React, { useState, useEffect, useMemo } from 'react';
import {
    Box, Typography, Paper, IconButton, Chip, Dialog, DialogTitle, DialogContent,
    DialogActions, Button, Grid, TextField, Table, TableBody, TableCell,
    TableContainer, TableHead, TableRow, Alert, InputAdornment, CircularProgress, Tooltip
} from '@mui/material';
import {
    X, CheckCircle, AlertCircle, AlertTriangle, Search, Edit, Save, Zap, Copy,
    Link2, Unlink, ArrowLeftRight, FileText, BarChart3, Eye
} from 'lucide-react';
import { ref, onValue, update } from 'firebase/database';
import { db } from '../firebase';

const COLORS = {
    primary: '#3b82f6', success: '#10b981', warning: '#f59e0b', error: '#ef4444',
    purple: '#8b5cf6', gray: '#6b7280',
};

// ===== HELPER LOKAL =====
const normalizeString = (str) => String(str || '').toLowerCase().trim().replace(/\s+/g, ' ');

const makeMatchKey = (namaSekolah, namaKantin) => {
    return `${normalizeString(namaSekolah)}|${normalizeString(namaKantin)}`;
};

const isTertarik = (value) => {
    if (!value) return false;
    const v = String(value).toLowerCase().trim();
    return ['ya', 'tertarik', 'iya', 'yes', 'y', 'setuju', 'mau'].includes(v);
};

const findSimilarSurvei = (po, allSurveiTertarik) => {
    const pNormSekolah = normalizeString(po.namaSekolah);
    const pNormKantin = normalizeString(po.namaKantin);
    return allSurveiTertarik.filter(s => {
        const sNormSekolah = normalizeString(s.namaSekolah);
        const sNormKantin = normalizeString(s.kantinName);
        if (pNormSekolah === sNormSekolah && pNormKantin === sNormKantin) return false;
        const sekolahMatch = pNormSekolah.includes(sNormSekolah) || sNormSekolah.includes(pNormSekolah) ||
            pNormSekolah.split(' ').some(w => sNormSekolah.includes(w) && w.length > 3);
        const kantinMatch = pNormKantin.includes(sNormKantin) || sNormKantin.includes(pNormKantin) ||
            pNormKantin.split(' ').some(w => sNormKantin.includes(w) && w.length > 3);
        return sekolahMatch || kantinMatch;
    }).slice(0, 3);
};

const findSimilarPO = (survei, allPO) => {
    const sNormSekolah = normalizeString(survei.namaSekolah);
    const sNormKantin = normalizeString(survei.kantinName);
    return allPO.filter(p => {
        const pNormSekolah = normalizeString(p.namaSekolah);
        const pNormKantin = normalizeString(p.namaKantin);
        if (sNormSekolah === pNormSekolah && sNormKantin === pNormKantin) return false;
        const sekolahMatch = sNormSekolah.includes(pNormSekolah) || pNormSekolah.includes(sNormSekolah) ||
            sNormSekolah.split(' ').some(w => pNormSekolah.includes(w) && w.length > 3);
        const kantinMatch = sNormKantin.includes(pNormKantin) || pNormKantin.includes(sNormKantin) ||
            sNormKantin.split(' ').some(w => pNormKantin.includes(w) && w.length > 3);
        return sekolahMatch || kantinMatch;
    }).slice(0, 3);
};

export default function MatchingDetection() {
    const [surveiData, setSurveiData] = useState([]);
    const [poData, setPoData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Search global
    const [globalSearch, setGlobalSearch] = useState('');
    const [searchResults, setSearchResults] = useState({ po: [], survei: [] });

    // List dialog (saat klik scorecard)
    const [listDialog, setListDialog] = useState({ open: false, title: '', data: [], type: '' });

    // Edit dialog
    const [editDialog, setEditDialog] = useState({ open: false, type: '', data: null });
    const [editForm, setEditForm] = useState({ namaSekolah: '', kantinName: '' });
    const [editLoading, setEditLoading] = useState(false);
    const [editNotification, setEditNotification] = useState(null);

    useEffect(() => {
        setLoading(true);
        const unsub1 = onValue(ref(db, 'survei_data'), (snap) => {
            const d = snap.val();
            setSurveiData(d ? Object.keys(d).map(k => ({ id: k, ...d[k] })) : []);
        }, (err) => { console.error(err); setError('Gagal memuat data survei.'); });

        const unsub2 = onValue(ref(db, 'po_data'), (snap) => {
            const d = snap.val();
            setPoData(d ? Object.keys(d).map(k => ({ id: k, ...d[k] })) : []);
            setLoading(false);
        }, (err) => { console.error(err); setError('Gagal memuat data PO.'); setLoading(false); });

        return () => { unsub1(); unsub2(); };
    }, []);

    // ===== GLOBAL SEARCH =====
    useEffect(() => {
        if (!globalSearch.trim()) {
            setSearchResults({ po: [], survei: [] });
            return;
        }
        const q = globalSearch.toLowerCase();
        const po = poData.filter(p =>
            (p.namaSekolah || '').toLowerCase().includes(q) ||
            (p.namaKantin || '').toLowerCase().includes(q) ||
            (p.nomorPO || '').toLowerCase().includes(q)
        ).slice(0, 20);
        const survei = surveiData.filter(s =>
            (s.namaSekolah || '').toLowerCase().includes(q) ||
            (s.kantinName || '').toLowerCase().includes(q) ||
            (s.namaPersonil || '').toLowerCase().includes(q)
        ).slice(0, 20);
        setSearchResults({ po, survei });
    }, [globalSearch, poData, surveiData]);

    // ===== MATCHING LOGIC =====
    const allSurveiTertarik = useMemo(() => surveiData.filter(s => isTertarik(s.tertarik)), [surveiData]);

    const matchingResult = useMemo(() => {
        const poMap = {};
        poData.forEach(po => {
            const key = makeMatchKey(po.namaSekolah, po.namaKantin);
            if (!poMap[key]) poMap[key] = [];
            poMap[key].push(po);
        });

        const surveiMap = {};
        allSurveiTertarik.forEach(s => {
            const key = makeMatchKey(s.namaSekolah, s.kantinName);
            if (!surveiMap[key]) surveiMap[key] = [];
            surveiMap[key].push(s);
        });

        const allKeys = new Set([...Object.keys(poMap), ...Object.keys(surveiMap)]);
        const poOnly = [];
        const surveiOnly = [];

        allKeys.forEach(key => {
            const surveys = surveiMap[key] || [];
            const pos = poMap[key] || [];

            if (pos.length > 0 && surveys.length === 0) {
                pos.forEach(p => {
                    const similar = findSimilarSurvei(p, allSurveiTertarik);
                    poOnly.push({
                        namaSekolah: p.namaSekolah,
                        kantinName: p.namaKantin,
                        area: p.area || '-',
                        nomorPO: p.nomorPO || '-',
                        tanggalPO: p.tanggalPembuatanPO || '-',
                        nominal: p.nominalInvoice || 0,
                        poId: p.id,
                        similarSurvei: similar,
                    });
                });
            } else if (surveys.length > 0 && pos.length === 0) {
                surveys.forEach(s => {
                    const similarPO = findSimilarPO(s, poData);
                    surveiOnly.push({
                        namaSekolah: s.namaSekolah,
                        kantinName: s.kantinName,
                        area: s.area || '-',
                        personil: s.namaPersonil || '-',
                        grade: s.gradeSekolah || '-',
                        tertarik: s.tertarik || '-',
                        surveiId: s.id,
                        similarPO: similarPO,
                    });
                });
            }
        });

        return { poOnly, surveiOnly };
    }, [surveiData, poData, allSurveiTertarik]);

    const stats = useMemo(() => ({
        totalSurveiTertarik: allSurveiTertarik.length,
        totalPO: poData.length,
        poOnly: matchingResult.poOnly.length,
        surveiOnly: matchingResult.surveiOnly.length,
    }), [matchingResult, allSurveiTertarik, poData]);

    // ===== EDIT HANDLERS =====
    const openEditDialog = (type, data) => {
        setEditDialog({ open: true, type, data });
        setEditForm({
            namaSekolah: data.namaSekolah || '',
            kantinName: data.kantinName || '',
        });
        setEditNotification(null);
    };

    const handleQuickMatch = (sourceData, sourceType) => {
        setEditForm({
            namaSekolah: sourceData.namaSekolah || '',
            kantinName: sourceData.kantinName || sourceData.namaKantin || '',
        });
        setEditNotification({ type: 'info', message: `Data disamakan dengan ${sourceType}. Klik "Simpan" untuk apply.` });
    };

    const handleSaveEdit = async () => {
        if (!editForm.namaSekolah || !editForm.kantinName) {
            setEditNotification({ type: 'error', message: 'Nama Sekolah dan Kantin wajib diisi!' });
            return;
        }
        setEditLoading(true);
        try {
            const { type, data } = editDialog;
            const payload = {
                namaSekolah: editForm.namaSekolah,
                namaKantin: editForm.kantinName,
                updatedAt: new Date().toISOString(),
            };
            if (type === 'po') {
                await update(ref(db, `po_data/${data.poId}`), payload);
                setEditNotification({ type: 'success', message: 'Data PO berhasil diupdate!' });
            } else if (type === 'survei') {
                await update(ref(db, `survei_data/${data.surveiId}`), {
                    namaSekolah: editForm.namaSekolah,
                    kantinName: editForm.kantinName,
                    updatedAt: new Date().toISOString(),
                });
                setEditNotification({ type: 'success', message: 'Data Survei berhasil diupdate!' });
            }
            setTimeout(() => {
                setEditDialog({ ...editDialog, open: false });
                setEditNotification(null);
                setListDialog({ ...listDialog, open: false });
            }, 1200);
        } catch (err) {
            console.error(err);
            setEditNotification({ type: 'error', message: 'Gagal mengupdate: ' + err.message });
        } finally {
            setEditLoading(false);
        }
    };

    const handleScorecardClick = (category) => {
        if (category === 'poOnly') {
            setListDialog({
                open: true,
                title: `PO Tanpa Survei Tertarik (${matchingResult.poOnly.length})`,
                data: matchingResult.poOnly,
                type: 'poOnly',
            });
        } else if (category === 'surveiOnly') {
            setListDialog({
                open: true,
                title: `Survei Tertarik Tanpa PO (${matchingResult.surveiOnly.length})`,
                data: matchingResult.surveiOnly,
                type: 'surveiOnly',
            });
        }
    };

    const fieldStyle = { '& .MuiInputBase-root': { fontSize: '0.82rem', borderRadius: 999, bgcolor: 'background.paper' } };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <CircularProgress size={40} sx={{ color: COLORS.primary }} />
                <Typography sx={{ mt: 2, color: '#6b7280', fontSize: '0.85rem' }}>Menganalisis matching data...</Typography>
            </Box>
        );
    }

    return (
        <Box sx={{ width: '100%', maxWidth: '100%' }}>
            {/* Breadcrumb */}
            <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontSize: '0.78rem', color: '#6b7280' }}>
                    Home &gt; <span style={{ color: '#111827', fontWeight: 500 }}>Matching Detection</span>
                </Typography>
            </Box>

            {/* Title */}
            <Box sx={{ mb: 2.5 }}>
                <Typography variant="h4" sx={{ color: '#111827', display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Link2 size={28} color={COLORS.primary} /> Matching Detection
                </Typography>
                <Typography variant="body2" sx={{ color: '#6b7280', mt: 0.5 }}>
                    Deteksi & perbaiki selisih nama antara Survei dan PO
                </Typography>
            </Box>

            {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

            {/* ===== GLOBAL SEARCH ===== */}
            <Paper sx={{ p: 2, mb: 2.5, borderRadius: 2 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Search size={18} color={COLORS.primary} /> Cari Nama Sekolah / Kantin
                </Typography>
                <TextField
                    fullWidth
                    size="small"
                    placeholder="Ketik nama sekolah atau kantin untuk mencari di data PO dan Survei..."
                    value={globalSearch}
                    onChange={(e) => setGlobalSearch(e.target.value)}
                    slotProps={{
                        input: {
                            startAdornment: (<InputAdornment position="start"><Search size={16} color="#9ca3af" /></InputAdornment>),
                            endAdornment: globalSearch && (
                                <InputAdornment position="end">
                                    <IconButton size="small" onClick={() => setGlobalSearch('')}><X size={14} /></IconButton>
                                </InputAdornment>
                            ),
                        },
                    }}
                    sx={fieldStyle}
                />

                {/* Search Results */}
                {globalSearch.trim() && (
                    <Box sx={{ mt: 2 }}>
                        <Grid container spacing={2}>
                            {/* Hasil dari PO */}
                            <Grid size={{ xs: 12, md: 6 }}>
                                <Paper sx={{ p: 1.5, border: '1px solid #bfdbfe', bgcolor: '#eff6ff', borderRadius: 2 }}>
                                    <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: COLORS.primary, mb: 1, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                        <FileText size={14} /> Hasil dari PO ({searchResults.po.length})
                                    </Typography>
                                    {searchResults.po.length > 0 ? (
                                        <Box sx={{ maxHeight: 300, overflow: 'auto' }}>
                                            {searchResults.po.map((p, i) => (
                                                <Box key={i} sx={{ p: 1, mb: 0.5, bgcolor: 'white', borderRadius: 1, border: '1px solid #e5e7eb' }}>
                                                    <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#111827' }}>{p.namaSekolah}</Typography>
                                                    <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>{p.namaKantin}</Typography>
                                                    <Box sx={{ display: 'flex', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                                                        <Chip label={`PO: ${p.nomorPO || '-'}`} size="small" sx={{ height: 20, fontSize: '0.65rem' }} />
                                                        <Chip label={p.area || '-'} size="small" sx={{ height: 20, fontSize: '0.65rem', bgcolor: '#f3f4f6' }} />
                                                        <Chip label={p.tanggalPembuatanPO || '-'} size="small" sx={{ height: 20, fontSize: '0.65rem', bgcolor: '#f3f4f6' }} />
                                                    </Box>
                                                </Box>
                                            ))}
                                        </Box>
                                    ) : (
                                        <Typography sx={{ fontSize: '0.78rem', color: '#9ca3af', textAlign: 'center', py: 2 }}>Tidak ada hasil di PO</Typography>
                                    )}
                                </Paper>
                            </Grid>

                            {/* Hasil dari Survei */}
                            <Grid size={{ xs: 12, md: 6 }}>
                                <Paper sx={{ p: 1.5, border: '1px solid #bbf7d0', bgcolor: '#f0fdf4', borderRadius: 2 }}>
                                    <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', color: COLORS.success, mb: 1, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                        <BarChart3 size={14} /> Hasil dari Survei ({searchResults.survei.length})
                                    </Typography>
                                    {searchResults.survei.length > 0 ? (
                                        <Box sx={{ maxHeight: 300, overflow: 'auto' }}>
                                            {searchResults.survei.map((s, i) => (
                                                <Box key={i} sx={{ p: 1, mb: 0.5, bgcolor: 'white', borderRadius: 1, border: '1px solid #e5e7eb' }}>
                                                    <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#111827' }}>{s.namaSekolah}</Typography>
                                                    <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>{s.kantinName}</Typography>
                                                    <Box sx={{ display: 'flex', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                                                        <Chip label={s.area || '-'} size="small" sx={{ height: 20, fontSize: '0.65rem' }} />
                                                        <Chip label={s.namaPersonil || '-'} size="small" sx={{ height: 20, fontSize: '0.65rem', bgcolor: '#f3f4f6' }} />
                                                        <Chip label={s.gradeSekolah || '-'} size="small" sx={{ height: 20, fontSize: '0.65rem', bgcolor: '#f3f4f6' }} />
                                                        <Chip label={isTertarik(s.tertarik) ? 'Tertarik' : s.tertarik || '-'} size="small"
                                                            color={isTertarik(s.tertarik) ? 'success' : 'default'} sx={{ height: 20, fontSize: '0.65rem' }} />
                                                    </Box>
                                                </Box>
                                            ))}
                                        </Box>
                                    ) : (
                                        <Typography sx={{ fontSize: '0.78rem', color: '#9ca3af', textAlign: 'center', py: 2 }}>Tidak ada hasil di Survei</Typography>
                                    )}
                                </Paper>
                            </Grid>
                        </Grid>
                    </Box>
                )}
            </Paper>

            {/* ===== SCORECARDS (HANYA 4 KARTU) ===== */}
            <Grid container spacing={2} sx={{ mb: 2.5 }}>
                <Grid size={{ xs: 6, md: 3 }}>
                    <Paper sx={{ p: 1.75, border: `2px solid ${COLORS.primary}30`, bgcolor: `${COLORS.primary}08` }}>
                        <Typography sx={{ fontSize: '0.68rem', color: '#6b7280', fontWeight: 500, mb: 0.4 }}>Total Survei Tertarik</Typography>
                        <Typography sx={{ fontSize: '1.5rem', fontWeight: 700, color: COLORS.primary }}>{stats.totalSurveiTertarik}</Typography>
                    </Paper>
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                    <Paper sx={{ p: 1.75, border: `2px solid ${COLORS.purple}30`, bgcolor: `${COLORS.purple}08` }}>
                        <Typography sx={{ fontSize: '0.68rem', color: '#6b7280', fontWeight: 500, mb: 0.4 }}>Total PO</Typography>
                        <Typography sx={{ fontSize: '1.5rem', fontWeight: 700, color: COLORS.purple }}>{stats.totalPO}</Typography>
                    </Paper>
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                    <Paper onClick={() => handleScorecardClick('poOnly')} sx={{ p: 1.75, cursor: 'pointer', border: `2px solid ${COLORS.warning}30`, bgcolor: `${COLORS.warning}08`, transition: 'all 0.2s', '&:hover': { border: `2px solid ${COLORS.warning}`, bgcolor: `${COLORS.warning}15`, transform: 'translateY(-2px)' } }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.4 }}>
                            <AlertCircle size={14} color={COLORS.warning} />
                            <Typography sx={{ fontSize: '0.68rem', color: '#6b7280', fontWeight: 500 }}>PO Tanpa Survei</Typography>
                        </Box>
                        <Typography sx={{ fontSize: '1.5rem', fontWeight: 700, color: COLORS.warning }}>{stats.poOnly}</Typography>
                        <Typography sx={{ fontSize: '0.65rem', color: '#9ca3af', mt: 0.5 }}>Klik untuk lihat detail</Typography>
                    </Paper>
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                    <Paper onClick={() => handleScorecardClick('surveiOnly')} sx={{ p: 1.75, cursor: 'pointer', border: `2px solid ${COLORS.error}30`, bgcolor: `${COLORS.error}08`, transition: 'all 0.2s', '&:hover': { border: `2px solid ${COLORS.error}`, bgcolor: `${COLORS.error}15`, transform: 'translateY(-2px)' } }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.4 }}>
                            <Unlink size={14} color={COLORS.error} />
                            <Typography sx={{ fontSize: '0.68rem', color: '#6b7280', fontWeight: 500 }}>Survei Tanpa PO</Typography>
                        </Box>
                        <Typography sx={{ fontSize: '1.5rem', fontWeight: 700, color: COLORS.error }}>{stats.surveiOnly}</Typography>
                        <Typography sx={{ fontSize: '0.65rem', color: '#9ca3af', mt: 0.5 }}>Klik untuk lihat detail</Typography>
                    </Paper>
                </Grid>
            </Grid>

            {/* ===== INFO PANEL ===== */}
            <Paper sx={{ p: 2, borderRadius: 2, bgcolor: '#eff6ff', border: '1px solid #bfdbfe' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, display: 'flex', alignItems: 'center', gap: 1, color: '#1e40af' }}>
                    <AlertTriangle size={16} /> Cara Penggunaan
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                    <Typography sx={{ fontSize: '0.78rem', color: '#1e40af' }}>
                        ?? <strong>Search:</strong> Ketik nama sekolah/kantin di atas untuk mencari di data PO dan Survei secara bersamaan.
                    </Typography>
                    <Typography sx={{ fontSize: '0.78rem', color: '#1e40af' }}>
                        ?? <strong>PO Tanpa Survei:</strong> Klik kartu kuning untuk melihat PO yang tidak match dengan survei. Bisa edit nama langsung.
                    </Typography>
                    <Typography sx={{ fontSize: '0.78rem', color: '#1e40af' }}>
                        ?? <strong>Survei Tanpa PO:</strong> Klik kartu merah untuk melihat survei tertarik yang belum ada PO-nya.
                    </Typography>
                </Box>
            </Paper>

            {/* ===== LIST DIALOG (saat klik scorecard) ===== */}
            <Dialog open={listDialog.open} onClose={() => setListDialog({ ...listDialog, open: false })} maxWidth="lg" fullWidth>
                <DialogTitle sx={{
                    bgcolor: listDialog.type === 'poOnly' ? COLORS.warning : COLORS.error,
                    color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5
                }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {listDialog.type === 'poOnly' ? <AlertCircle size={20} /> : <Unlink size={20} />}
                        {listDialog.title}
                    </Box>
                    <IconButton size="small" onClick={() => setListDialog({ ...listDialog, open: false })} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers sx={{ p: 0, maxHeight: 600, overflow: 'auto' }}>
                    {listDialog.type === 'poOnly' ? (
                        <TableContainer>
                            <Table size="small" stickyHeader>
                                <TableHead>
                                    <TableRow>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>No</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>Nama Sekolah (PO)</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>Kantin (PO)</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>No. PO</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>Area</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>Survei Mirip</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem', textAlign: 'center' }}>Aksi</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {listDialog.data.length > 0 ? listDialog.data.map((d, i) => (
                                        <TableRow key={i} hover>
                                            <TableCell>{i + 1}</TableCell>
                                            <TableCell sx={{ fontWeight: 600 }}>{d.namaSekolah}</TableCell>
                                            <TableCell>{d.kantinName}</TableCell>
                                            <TableCell sx={{ color: COLORS.primary, fontWeight: 600 }}>{d.nomorPO}</TableCell>
                                            <TableCell>{d.area}</TableCell>
                                            <TableCell>
                                                {d.similarSurvei && d.similarSurvei.length > 0 ? (
                                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.3 }}>
                                                        {d.similarSurvei.map((s, idx) => (
                                                            <Chip key={idx}
                                                                label={`${s.namaSekolah} - ${s.kantinName}`}
                                                                size="small"
                                                                sx={{ bgcolor: '#dbeafe', color: '#1e40af', fontSize: '0.65rem' }} />
                                                        ))}
                                                    </Box>
                                                ) : (
                                                    <Chip label="Tidak ada kemiripan" size="small" sx={{ bgcolor: '#fee2e2', color: '#991b1b', fontSize: '0.65rem' }} />
                                                )}
                                            </TableCell>
                                            <TableCell align="center">
                                                <Tooltip title="Edit Nama PO">
                                                    <IconButton size="small" onClick={() => openEditDialog('po', d)} sx={{ color: COLORS.warning, padding: '4px' }}>
                                                        <Edit size={16} />
                                                    </IconButton>
                                                </Tooltip>
                                            </TableCell>
                                        </TableRow>
                                    )) : (
                                        <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: '#9ca3af' }}>Tidak ada data</TableCell></TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    ) : (
                        <TableContainer>
                            <Table size="small" stickyHeader>
                                <TableHead>
                                    <TableRow>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>No</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>Nama Sekolah</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>Kantin</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>Personil</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>Area</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>Grade</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem' }}>PO Mirip</TableCell>
                                        <TableCell sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.75rem', textAlign: 'center' }}>Aksi</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {listDialog.data.length > 0 ? listDialog.data.map((d, i) => (
                                        <TableRow key={i} hover>
                                            <TableCell>{i + 1}</TableCell>
                                            <TableCell sx={{ fontWeight: 600 }}>{d.namaSekolah}</TableCell>
                                            <TableCell>{d.kantinName}</TableCell>
                                            <TableCell>{d.personil}</TableCell>
                                            <TableCell>{d.area}</TableCell>
                                            <TableCell><Chip label={d.grade} size="small" sx={{ height: 20, fontSize: '0.65rem' }} /></TableCell>
                                            <TableCell>
                                                {d.similarPO && d.similarPO.length > 0 ? (
                                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.3 }}>
                                                        {d.similarPO.map((p, idx) => (
                                                            <Chip key={idx}
                                                                label={`${p.namaSekolah} - PO: ${p.nomorPO}`}
                                                                size="small"
                                                                sx={{ bgcolor: '#fef3c7', color: '#92400e', fontSize: '0.65rem' }} />
                                                        ))}
                                                    </Box>
                                                ) : (
                                                    <Chip label="Tidak ada PO mirip" size="small" sx={{ bgcolor: '#fee2e2', color: '#991b1b', fontSize: '0.65rem' }} />
                                                )}
                                            </TableCell>
                                            <TableCell align="center">
                                                <Tooltip title="Edit Nama Survei">
                                                    <IconButton size="small" onClick={() => openEditDialog('survei', d)} sx={{ color: COLORS.error, padding: '4px' }}>
                                                        <Edit size={16} />
                                                    </IconButton>
                                                </Tooltip>
                                            </TableCell>
                                        </TableRow>
                                    )) : (
                                        <TableRow><TableCell colSpan={8} align="center" sx={{ py: 4, color: '#9ca3af' }}>Tidak ada data</TableCell></TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    <Button variant="contained" onClick={() => setListDialog({ ...listDialog, open: false })} sx={{ bgcolor: COLORS.primary, borderRadius: 999 }}>Tutup</Button>
                </DialogActions>
            </Dialog>

            {/* ===== EDIT DIALOG ===== */}
            <Dialog open={editDialog.open} onClose={() => !editLoading && setEditDialog({ ...editDialog, open: false })} maxWidth="sm" fullWidth>
                <DialogTitle sx={{
                    bgcolor: editDialog.type === 'po' ? COLORS.warning : COLORS.error,
                    color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5
                }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Edit size={20} /> Edit {editDialog.type === 'po' ? 'Data PO' : 'Data Survei'}
                    </Box>
                    <IconButton size="small" onClick={() => setEditDialog({ ...editDialog, open: false })} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <DialogContent dividers>
                    {editNotification && <Alert severity={editNotification.type} sx={{ mb: 2 }}>{editNotification.message}</Alert>}

                    <Alert severity="info" sx={{ mb: 2, fontSize: '0.78rem' }}>
                        Ubah Nama Sekolah/Kantin agar sama dengan data di sisi lain. Setelah disimpan, matching otomatis terhitung ulang.
                    </Alert>

                    {/* Perbandingan Nama */}
                    {editDialog.data && (
                        <Box sx={{ mb: 2, p: 1.5, bgcolor: '#f9fafb', borderRadius: 2, border: '1px solid #e5e7eb' }}>
                            <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#374151', mb: 1, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <ArrowLeftRight size={14} /> Perbandingan Nama
                            </Typography>

                            {/* Nama Sekolah */}
                            <Typography sx={{ fontSize: '0.68rem', fontWeight: 600, color: '#6b7280', mb: 0.5 }}>NAMA SEKOLAH</Typography>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                                <Paper sx={{ p: 1, flex: 1, minWidth: 180, bgcolor: editDialog.type === 'po' ? '#fef3c7' : '#dbeafe', border: '1px solid', borderColor: editDialog.type === 'po' ? '#fde68a' : '#bfdbfe' }}>
                                    <Typography sx={{ fontSize: '0.62rem', color: '#6b7280', fontWeight: 600 }}>
                                        {editDialog.type === 'po' ? '?? PO (Saat Ini)' : '?? Survei (Saat Ini)'}
                                    </Typography>
                                    <Typography sx={{ fontSize: '0.8rem', fontWeight: 700, color: '#111827' }}>{editDialog.data.namaSekolah || '-'}</Typography>
                                </Paper>
                                <ArrowLeftRight size={14} color={COLORS.gray} />
                                <Paper sx={{ p: 1, flex: 1, minWidth: 180, bgcolor: editDialog.type === 'po' ? '#dbeafe' : '#fef3c7', border: '1px solid', borderColor: editDialog.type === 'po' ? '#bfdbfe' : '#fde68a' }}>
                                    <Typography sx={{ fontSize: '0.62rem', color: '#6b7280', fontWeight: 600 }}>
                                        {editDialog.type === 'po' ? '?? Survei Mirip' : '?? PO Mirip'}
                                    </Typography>
                                    <Typography sx={{ fontSize: '0.8rem', fontWeight: 700, color: '#111827' }}>
                                        {editDialog.type === 'po'
                                            ? (editDialog.data.similarSurvei?.[0]?.namaSekolah || '-')
                                            : (editDialog.data.similarPO?.[0]?.namaSekolah || '-')}
                                    </Typography>
                                </Paper>
                            </Box>

                            {/* Nama Kantin */}
                            <Typography sx={{ fontSize: '0.68rem', fontWeight: 600, color: '#6b7280', mb: 0.5 }}>NAMA KANTIN</Typography>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                <Paper sx={{ p: 1, flex: 1, minWidth: 180, bgcolor: editDialog.type === 'po' ? '#fef3c7' : '#dbeafe', border: '1px solid', borderColor: editDialog.type === 'po' ? '#fde68a' : '#bfdbfe' }}>
                                    <Typography sx={{ fontSize: '0.62rem', color: '#6b7280', fontWeight: 600 }}>
                                        {editDialog.type === 'po' ? '?? PO (Saat Ini)' : '?? Survei (Saat Ini)'}
                                    </Typography>
                                    <Typography sx={{ fontSize: '0.8rem', fontWeight: 700, color: '#111827' }}>{editDialog.data.kantinName || '-'}</Typography>
                                </Paper>
                                <ArrowLeftRight size={14} color={COLORS.gray} />
                                <Paper sx={{ p: 1, flex: 1, minWidth: 180, bgcolor: editDialog.type === 'po' ? '#dbeafe' : '#fef3c7', border: '1px solid', borderColor: editDialog.type === 'po' ? '#bfdbfe' : '#fde68a' }}>
                                    <Typography sx={{ fontSize: '0.62rem', color: '#6b7280', fontWeight: 600 }}>
                                        {editDialog.type === 'po' ? '?? Survei Mirip' : '?? PO Mirip'}
                                    </Typography>
                                    <Typography sx={{ fontSize: '0.8rem', fontWeight: 700, color: '#111827' }}>
                                        {editDialog.type === 'po'
                                            ? (editDialog.data.similarSurvei?.[0]?.kantinName || '-')
                                            : (editDialog.data.similarPO?.[0]?.namaKantin || '-')}
                                    </Typography>
                                </Paper>
                            </Box>

                            {/* Quick Match */}
                            {editDialog.type === 'po' && editDialog.data?.similarSurvei?.length > 0 && (
                                <Box sx={{ mt: 2, p: 1.5, bgcolor: '#fef3c7', borderRadius: 2, border: '1px solid #fde68a' }}>
                                    <Typography sx={{ fontSize: '0.72rem', fontWeight: 700, color: '#92400e', mb: 1, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                        <Zap size={14} /> Quick Match - Samakan dengan Survei:
                                    </Typography>
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                        {editDialog.data.similarSurvei.map((s, idx) => (
                                            <Button key={idx} size="small" variant="outlined" startIcon={<Copy size={14} />}
                                                onClick={() => handleQuickMatch(s, 'Survei')}
                                                sx={{ justifyContent: 'flex-start', borderRadius: 2, borderColor: '#f59e0b', color: '#92400e', '&:hover': { bgcolor: '#fde68a' } }}>
                                                <Box sx={{ textAlign: 'left' }}>
                                                    <Typography sx={{ fontSize: '0.72rem', fontWeight: 600 }}>{s.namaSekolah}</Typography>
                                                    <Typography sx={{ fontSize: '0.65rem' }}>{s.kantinName} - {s.area}</Typography>
                                                </Box>
                                            </Button>
                                        ))}
                                    </Box>
                                </Box>
                            )}

                            {editDialog.type === 'survei' && editDialog.data?.similarPO?.length > 0 && (
                                <Box sx={{ mt: 2, p: 1.5, bgcolor: '#fee2e2', borderRadius: 2, border: '1px solid #fecaca' }}>
                                    <Typography sx={{ fontSize: '0.72rem', fontWeight: 700, color: '#991b1b', mb: 1, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                        <Zap size={14} /> Quick Match - Samakan dengan PO:
                                    </Typography>
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                        {editDialog.data.similarPO.map((p, idx) => (
                                            <Button key={idx} size="small" variant="outlined" startIcon={<Copy size={14} />}
                                                onClick={() => handleQuickMatch(p, 'PO')}
                                                sx={{ justifyContent: 'flex-start', borderRadius: 2, borderColor: '#ef4444', color: '#991b1b', '&:hover': { bgcolor: '#fecaca' } }}>
                                                <Box sx={{ textAlign: 'left' }}>
                                                    <Typography sx={{ fontSize: '0.72rem', fontWeight: 600 }}>{p.namaSekolah}</Typography>
                                                    <Typography sx={{ fontSize: '0.65rem' }}>{p.namaKantin} - PO: {p.nomorPO}</Typography>
                                                </Box>
                                            </Button>
                                        ))}
                                    </Box>
                                </Box>
                            )}
                        </Box>
                    )}

                    {/* Form Edit */}
                    <Grid container spacing={2}>
                        <Grid size={12}>
                            <TextField fullWidth label="Nama Sekolah" value={editForm.namaSekolah}
                                onChange={(e) => setEditForm(prev => ({ ...prev, namaSekolah: e.target.value }))}
                                required sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                        </Grid>
                        <Grid size={12}>
                            <TextField fullWidth label="Nama Kantin" value={editForm.kantinName}
                                onChange={(e) => setEditForm(prev => ({ ...prev, kantinName: e.target.value }))}
                                required sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                        </Grid>
                    </Grid>
                </DialogContent>
                <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                    <Button onClick={() => setEditDialog({ ...editDialog, open: false })} disabled={editLoading} sx={{ borderRadius: 999, color: '#6b7280' }}>Batal</Button>
                    <Button variant="contained" onClick={handleSaveEdit}
                        disabled={editLoading || !editForm.namaSekolah || !editForm.kantinName}
                        startIcon={editLoading ? <CircularProgress size={16} /> : <Save size={16} />}
                        sx={{ bgcolor: editDialog.type === 'po' ? COLORS.warning : COLORS.error, '&:hover': { bgcolor: editDialog.type === 'po' ? '#d97706' : '#dc2626' }, borderRadius: 999, px: 2.5 }}>
                        {editLoading ? 'Menyimpan...' : 'Simpan Perubahan'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}