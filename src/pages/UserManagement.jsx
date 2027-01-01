import React, { useState, useEffect } from 'react';
import {
    Box, Typography, Paper, Button, TextField, Dialog, DialogTitle, DialogContent,
    DialogActions, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
    Chip, IconButton, Alert, Switch, FormControlLabel, Checkbox, FormGroup, Grid,
    InputAdornment, Tooltip, CircularProgress
} from '@mui/material';
import { Plus, Edit, Trash2, Search, Shield, UserCheck, UserX, Eye, EyeOff, Save, X } from 'lucide-react';
import { ref, onValue, push, set, update, remove } from 'firebase/database';
import { db } from '../firebase';

// ===== DAFTAR SEMUA HALAMAN YANG BISA DIAKSES =====
const ALL_PAGES = [
    { key: 'dashboard', label: 'Dashboard', icon: '📊' },
    { key: 'survei', label: 'Manage Survei', icon: '📋' },
    { key: 'po-management', label: 'PO Management', icon: '🛒' },
    { key: 'tertarik-po', label: 'Tertarik & PO', icon: '🎯' },
    { key: 'po-kirim', label: 'PO Terkirim', icon: '🚚' },
    { key: 'posm', label: 'POSM', icon: '📦' },
    { key: 'reward-kantin', label: 'Reward Kantin', icon: '🏆' },  // ← BARU
    { key: 'absensi', label: 'Absensi', icon: '📅' },
    { key: 'personil', label: 'Manage Personil', icon: '👥' },
    { key: 'matching', label: 'Matching Detection', icon: '🔍' },
    { key: 'settings', label: 'Settings', icon: '⚙️' },
    { key: 'user-management', label: 'User Management', icon: '🔐' },
];

const INITIAL_FORM = {
    id: '', userid: '', nama: '', role: 'Viewer', password: '',
    isActive: true, allowedPages: ['dashboard'],
};

export default function UserManagement() {
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [openDialog, setOpenDialog] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [formData, setFormData] = useState(INITIAL_FORM);
    const [showPassword, setShowPassword] = useState(false);
    const [submitLoading, setSubmitLoading] = useState(false);
    const [error, setError] = useState('');
    const [notification, setNotification] = useState(null);

    useEffect(() => {
        const usersRef = ref(db, 'web_users');
        const unsub = onValue(usersRef, (snap) => {
            const data = snap.val();
            if (data) {
                const arr = Object.keys(data).map(k => ({ id: k, ...data[k] }));
                setUsers(arr);
            } else {
                setUsers([]);
            }
            setLoading(false);
        }, (err) => { console.error(err); setLoading(false); });
        return () => unsub();
    }, []);

    const handleOpenDialog = (user = null) => {
        if (user) {
            setIsEditMode(true);
            setFormData({
                id: user.id,
                userid: user.userid || '',
                nama: user.nama || '',
                role: user.role || 'Viewer',
                password: user.password || '',
                isActive: user.isActive !== false,
                allowedPages: user.allowedPages || ['dashboard'],
            });
        } else {
            setIsEditMode(false);
            setFormData(INITIAL_FORM);
        }
        setOpenDialog(true);
        setError('');
    };

    const handleCloseDialog = () => {
        setOpenDialog(false);
        setFormData(INITIAL_FORM);
        setIsEditMode(false);
    };

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handlePageToggle = (pageKey) => {
        setFormData(prev => {
            const current = prev.allowedPages || [];
            const updated = current.includes(pageKey)
                ? current.filter(p => p !== pageKey)
                : [...current, pageKey];
            return { ...prev, allowedPages: updated };
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitLoading(true);
        setError('');

        try {
            if (!formData.userid || !formData.nama || !formData.password) {
                throw new Error('User ID, Nama, dan Password wajib diisi!');
            }

            const payload = {
                userid: formData.userid,
                nama: formData.nama,
                role: formData.role,
                password: formData.password,
                isActive: formData.isActive,
                allowedPages: formData.allowedPages,
                updatedAt: new Date().toISOString(),
            };

            if (isEditMode) {
                await update(ref(db, `web_users/${formData.id}`), payload);
                setNotification({ type: 'success', message: `User ${formData.nama} berhasil diupdate!` });
            } else {
                payload.createdAt = new Date().toISOString();
                await set(push(ref(db, 'web_users')), payload);
                setNotification({ type: 'success', message: `User ${formData.nama} berhasil ditambahkan!` });
            }

            setTimeout(() => setNotification(null), 3000);
            handleCloseDialog();
        } catch (err) {
            setError(err.message);
        } finally {
            setSubmitLoading(false);
        }
    };

    const handleDelete = async (id, nama) => {
        if (window.confirm(`Yakin ingin menghapus user ${nama}?`)) {
            try {
                await remove(ref(db, `web_users/${id}`));
                setNotification({ type: 'success', message: `User ${nama} dihapus.` });
                setTimeout(() => setNotification(null), 3000);
            } catch (err) {
                alert('Gagal menghapus user.');
            }
        }
    };

    const handleToggleActive = async (user) => {
        try {
            await update(ref(db, `web_users/${user.id}`), { isActive: !user.isActive });
        } catch (err) {
            alert('Gagal mengubah status.');
        }
    };

    const filteredUsers = users.filter(u =>
        u.nama?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.userid?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const getRoleColor = (role) => {
        if (role === 'Admin') return 'error';
        if (role === 'Editor') return 'primary';
        return 'default';
    };

    return (
        <Box sx={{ width: '100%', maxWidth: '100%' }}>
            <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontSize: '0.78rem', color: '#6b7280' }}>
                    Home &gt; <span style={{ color: '#111827', fontWeight: 500 }}>User Management</span>
                </Typography>
            </Box>

            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2.5, flexWrap: 'wrap', gap: 1.5 }}>
                <Box>
                    <Typography variant="h4" sx={{ color: '#111827', display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Shield size={28} color="#1e3a8a" /> User Management
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#6b7280', mt: 0.5 }}>
                        Kelola user web dan kontrol akses halaman
                    </Typography>
                </Box>
            </Box>

            {notification && <Alert severity={notification.type} sx={{ mb: 2, borderRadius: 2 }}>{notification.message}</Alert>}

            <Paper sx={{ p: 3, mb: 2, bgcolor: 'white', borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
                    <TextField
                        placeholder="Cari user..."
                        size="small"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        sx={{ maxWidth: 300, '& .MuiInputBase-root': { borderRadius: 999, bgcolor: '#f9fafb' } }}
                        slotProps={{
                            input: {
                                startAdornment: <InputAdornment position="start"><Search size={16} color="#9ca3af" /></InputAdornment>,
                            },
                        }}
                    />
                    <Button variant="contained" size="small" startIcon={<Plus size={16} />} onClick={() => handleOpenDialog()}
                        sx={{ bgcolor: '#1e3a8a', '&:hover': { bgcolor: '#1e40af' }, borderRadius: 999, px: 2.5 }}>
                        Tambah User
                    </Button>
                </Box>

                {loading ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>
                ) : (
                    <TableContainer sx={{ maxHeight: '65vh' }}>
                        <Table stickyHeader size="small">
                            <TableHead>
                                <TableRow>
                                    {['User ID', 'Nama', 'Role', 'Status', 'Akses Halaman', 'Terakhir Login', 'Aksi'].map(h => (
                                        <TableCell key={h} sx={{ bgcolor: '#f9fafb', fontWeight: 600, fontSize: '0.78rem' }}>{h}</TableCell>
                                    ))}
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {filteredUsers.length > 0 ? filteredUsers.map(user => (
                                    <TableRow key={user.id} hover>
                                        <TableCell sx={{ fontWeight: 600, color: '#1e3a8a' }}>{user.userid}</TableCell>
                                        <TableCell>{user.nama}</TableCell>
                                        <TableCell><Chip label={user.role} size="small" color={getRoleColor(user.role)} sx={{ height: 22, borderRadius: 999 }} /></TableCell>
                                        <TableCell>
                                            <Switch size="small" checked={user.isActive !== false} onChange={() => handleToggleActive(user)}
                                                sx={{ '& .MuiSwitch-switchBase.Mui-checked': { color: '#10b981' }, '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': { bgcolor: '#10b981' } }} />
                                        </TableCell>
                                        <TableCell>
                                            <Tooltip title={(user.allowedPages || []).map(p => ALL_PAGES.find(ap => ap.key === p)?.label || p).join(', ')}>
                                                <Chip label={`${(user.allowedPages || []).length} halaman`} size="small" sx={{ height: 22, borderRadius: 999, bgcolor: '#eff6ff', color: '#1e3a8a' }} />
                                            </Tooltip>
                                        </TableCell>
                                        <TableCell sx={{ fontSize: '0.72rem', color: '#6b7280' }}>
                                            {user.lastLogin ? new Date(user.lastLogin).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-'}
                                        </TableCell>
                                        <TableCell>
                                            <Tooltip title="Edit"><IconButton size="small" onClick={() => handleOpenDialog(user)} sx={{ color: '#3b82f6' }}><Edit size={16} /></IconButton></Tooltip>
                                            <Tooltip title="Hapus"><IconButton size="small" onClick={() => handleDelete(user.id, user.nama)} sx={{ color: '#ef4444' }}><Trash2 size={16} /></IconButton></Tooltip>
                                        </TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow><TableCell colSpan={7} align="center" sx={{ py: 8, color: '#9ca3af' }}>Tidak ada user.</TableCell></TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </Paper>

            {/* Stats Cards */}
            <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid size={{ xs: 6, md: 3 }}>
                    <Paper sx={{ p: 2, border: '1px solid #e5e7eb', borderRadius: 2 }}>
                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Total User</Typography>
                        <Typography sx={{ fontSize: '1.75rem', fontWeight: 700, color: '#1e3a8a' }}>{users.length}</Typography>
                    </Paper>
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                    <Paper sx={{ p: 2, border: '1px solid #e5e7eb', borderRadius: 2 }}>
                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>User Aktif</Typography>
                        <Typography sx={{ fontSize: '1.75rem', fontWeight: 700, color: '#10b981' }}>
                            {users.filter(u => u.isActive !== false).length}
                        </Typography>
                    </Paper>
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                    <Paper sx={{ p: 2, border: '1px solid #e5e7eb', borderRadius: 2 }}>
                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Admin</Typography>
                        <Typography sx={{ fontSize: '1.75rem', fontWeight: 700, color: '#ef4444' }}>
                            {users.filter(u => u.role === 'Admin').length}
                        </Typography>
                    </Paper>
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                    <Paper sx={{ p: 2, border: '1px solid #e5e7eb', borderRadius: 2 }}>
                        <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>Viewer</Typography>
                        <Typography sx={{ fontSize: '1.75rem', fontWeight: 700, color: '#6b7280' }}>
                            {users.filter(u => u.role === 'Viewer').length}
                        </Typography>
                    </Paper>
                </Grid>
            </Grid>

            {/* Dialog Form */}
            <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="md" fullWidth>
                <DialogTitle sx={{ bgcolor: '#1e3a8a', color: 'white', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Shield size={20} /> {isEditMode ? 'Edit User' : 'Tambah User Baru'}
                    </Box>
                    <IconButton size="small" onClick={handleCloseDialog} sx={{ color: 'white' }}><X size={20} /></IconButton>
                </DialogTitle>
                <form onSubmit={handleSubmit}>
                    <DialogContent dividers>
                        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

                        <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', mb: 1.5, color: '#111827' }}>Informasi User</Typography>
                        <Grid container spacing={2} sx={{ mb: 3 }}>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <TextField fullWidth size="small" label="User ID" name="userid" value={formData.userid} onChange={handleInputChange} required disabled={isEditMode}
                                    sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <TextField fullWidth size="small" label="Nama Lengkap" name="nama" value={formData.nama} onChange={handleInputChange} required
                                    sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <TextField fullWidth size="small" label="Password" name="password" type={showPassword ? 'text' : 'password'} value={formData.password} onChange={handleInputChange} required={!isEditMode}
                                    slotProps={{
                                        input: {
                                            endAdornment: (
                                                <Box onClick={() => setShowPassword(!showPassword)} sx={{ cursor: 'pointer', pr: 1 }}>
                                                    {showPassword ? <EyeOff size={16} color="#9ca3af" /> : <Eye size={16} color="#9ca3af" />}
                                                </Box>
                                            ),
                                        },
                                    }}
                                    sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }} />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <TextField fullWidth size="small" label="Role" name="role" value={formData.role} onChange={handleInputChange} select
                                    sx={{ '& .MuiInputBase-root': { borderRadius: 2 } }}
                                    slotProps={{ select: { native: true } }}>
                                    <option value="Admin">Admin (Full Access)</option>
                                    <option value="Editor">Editor</option>
                                    <option value="Viewer">Viewer</option>
                                </TextField>
                            </Grid>
                            <Grid size={12}>
                                <FormControlLabel
                                    control={<Switch checked={formData.isActive} onChange={(e) => setFormData(prev => ({ ...prev, isActive: e.target.checked }))} />}
                                    label={<Typography sx={{ fontSize: '0.85rem' }}>Akun Aktif</Typography>}
                                />
                            </Grid>
                        </Grid>

                        <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', mb: 1.5, color: '#111827', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <Shield size={16} /> Kontrol Akses Halaman
                        </Typography>
                        <Paper sx={{ p: 2, bgcolor: '#f9fafb', borderRadius: 2, border: '1px solid #e5e7eb' }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                                <Typography sx={{ fontSize: '0.82rem', color: '#6b7280' }}>
                                    Pilih halaman yang bisa diakses user ini
                                </Typography>
                                <Box sx={{ display: 'flex', gap: 1 }}>
                                    <Button size="small" variant="text" onClick={() => setFormData(prev => ({ ...prev, allowedPages: ALL_PAGES.map(p => p.key) }))} sx={{ fontSize: '0.72rem' }}>Pilih Semua</Button>
                                    <Button size="small" variant="text" onClick={() => setFormData(prev => ({ ...prev, allowedPages: [] }))} sx={{ fontSize: '0.72rem', color: '#ef4444' }}>Hapus Semua</Button>
                                </Box>
                            </Box>
                            <Grid container spacing={1}>
                                {ALL_PAGES.map(page => {
                                    const isChecked = formData.allowedPages.includes(page.key);
                                    return (
                                        <Grid size={{ xs: 12, sm: 6, md: 4 }} key={page.key}>
                                            <Box onClick={() => handlePageToggle(page.key)} sx={{
                                                display: 'flex', alignItems: 'center', gap: 1, p: 1.25,
                                                borderRadius: 2, cursor: 'pointer', border: `1.5px solid ${isChecked ? '#1e3a8a' : '#e5e7eb'}`,
                                                bgcolor: isChecked ? '#eff6ff' : 'white',
                                                '&:hover': { bgcolor: isChecked ? '#dbeafe' : '#f9fafb' },
                                                transition: 'all 0.2s',
                                            }}>
                                                <Checkbox checked={isChecked} size="small" sx={{ color: isChecked ? '#1e3a8a' : '#9ca3af', '&.Mui-checked': { color: '#1e3a8a' } }} />
                                                <Typography sx={{ fontSize: '1.1rem' }}>{page.icon}</Typography>
                                                <Box sx={{ flex: 1, minWidth: 0 }}>
                                                    <Typography sx={{ fontSize: '0.82rem', fontWeight: isChecked ? 600 : 400, color: isChecked ? '#1e3a8a' : '#374151' }}>
                                                        {page.label}
                                                    </Typography>
                                                </Box>
                                            </Box>
                                        </Grid>
                                    );
                                })}
                            </Grid>
                        </Paper>
                    </DialogContent>
                    <DialogActions sx={{ p: 1.5, bgcolor: '#f9fafb' }}>
                        <Button onClick={handleCloseDialog} sx={{ borderRadius: 999, color: '#6b7280' }}>Batal</Button>
                        <Button type="submit" variant="contained" disabled={submitLoading} startIcon={submitLoading ? <CircularProgress size={16} /> : <Save size={16} />}
                            sx={{ bgcolor: '#1e3a8a', '&:hover': { bgcolor: '#1e40af' }, borderRadius: 999, px: 2.5 }}>
                            {submitLoading ? 'Menyimpan...' : 'Simpan User'}
                        </Button>
                    </DialogActions>
                </form>
            </Dialog>
        </Box>
    );
}
