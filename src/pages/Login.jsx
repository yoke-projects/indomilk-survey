import React, { useState } from 'react';
import { Box, Typography, TextField, Button, Paper, Alert, CircularProgress } from '@mui/material';
import { Lock, User, LogIn, Eye, EyeOff } from 'lucide-react';
import { ref, onValue } from 'firebase/database';
import { db } from '../firebase';

export default function Login({ onLogin }) {
    const [userid, setUserid] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleLogin = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const usersRef = ref(db, 'web_users');
            const snapshot = await new Promise((resolve, reject) => {
                onValue(usersRef, (snap) => resolve(snap.val()), reject, { onlyOnce: true });
            });

            if (!snapshot) {
                setError('Tidak ada user terdaftar. Hubungi administrator.');
                setLoading(false);
                return;
            }

            const users = Object.values(snapshot);
            const found = users.find(u => u.userid === userid && u.password === password && u.isActive !== false);

            if (found) {
                const userData = { ...found, lastLogin: new Date().toISOString() };
                localStorage.setItem('indomilk_current_user', JSON.stringify(userData));
                onLogin(userData);
            } else {
                setError('User ID atau Password salah, atau akun tidak aktif.');
            }
        } catch (err) {
            setError('Gagal terhubung ke server. Periksa koneksi internet.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Box sx={{
            minHeight: '100vh',
            background: 'linear-gradient(135deg, #1e3a8a 0%, #1e40af 50%, #2563eb 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            p: 2,
        }}>
            {/* Decorative Circles */}
            <Box sx={{ position: 'absolute', top: -100, right: -100, width: 400, height: 400, borderRadius: '50%', bgcolor: 'rgba(255,255,255,0.05)' }} />
            <Box sx={{ position: 'absolute', bottom: -150, left: -150, width: 500, height: 500, borderRadius: '50%', bgcolor: 'rgba(255,255,255,0.03)' }} />

            <Paper elevation={24} sx={{
                maxWidth: 440, width: '100%', borderRadius: 3, overflow: 'hidden',
                position: 'relative', zIndex: 1,
            }}>
                {/* Header */}
                <Box sx={{
                    background: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)',
                    p: 4, textAlign: 'center', color: 'white',
                }}>
                    <Box sx={{
                        width: 70, height: 70, borderRadius: 3, bgcolor: 'white',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 900, fontSize: '1.8rem', color: '#1e3a8a', mx: 'auto', mb: 2,
                    }}>
                        IM
                    </Box>
                    <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>
                        Indomilk Survey
                    </Typography>
                    <Typography sx={{ fontSize: '0.85rem', opacity: 0.9 }}>
                        Management Platform
                    </Typography>
                </Box>

                {/* Form */}
                <Box sx={{ p: 4 }}>
                    <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5, color: '#111827' }}>
                        Selamat Datang 👋
                    </Typography>
                    <Typography sx={{ fontSize: '0.85rem', color: '#6b7280', mb: 3 }}>
                        Silakan login untuk melanjutkan
                    </Typography>

                    {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

                    <form onSubmit={handleLogin}>
                        <TextField
                            fullWidth label="User ID" value={userid} onChange={(e) => setUserid(e.target.value)}
                            required disabled={loading}
                            slotProps={{
                                input: {
                                    startAdornment: <User size={18} color="#9ca3af" style={{ marginRight: 8 }} />,
                                },
                            }}
                            sx={{ mb: 2, '& .MuiInputBase-root': { borderRadius: 2 } }}
                        />

                        <TextField
                            fullWidth label="Password" type={showPassword ? 'text' : 'password'}
                            value={password} onChange={(e) => setPassword(e.target.value)}
                            required disabled={loading}
                            slotProps={{
                                input: {
                                    startAdornment: <Lock size={18} color="#9ca3af" style={{ marginRight: 8 }} />,
                                    endAdornment: (
                                        <Box onClick={() => setShowPassword(!showPassword)} sx={{ cursor: 'pointer', pr: 1 }}>
                                            {showPassword ? <EyeOff size={18} color="#9ca3af" /> : <Eye size={18} color="#9ca3af" />}
                                        </Box>
                                    ),
                                },
                            }}
                            sx={{ mb: 3, '& .MuiInputBase-root': { borderRadius: 2 } }}
                        />

                        <Button
                            type="submit" fullWidth variant="contained" disabled={loading}
                            startIcon={loading ? <CircularProgress size={18} /> : <LogIn size={18} />}
                            sx={{
                                bgcolor: '#1e3a8a', py: 1.5, borderRadius: 2, fontWeight: 600,
                                '&:hover': { bgcolor: '#1e40af' },
                            }}
                        >
                            {loading ? 'Memproses...' : 'Masuk'}
                        </Button>
                    </form>

                    <Box sx={{ mt: 3, pt: 2, borderTop: '1px solid #e5e7eb', textAlign: 'center' }}>
                        <Typography sx={{ fontSize: '0.72rem', color: '#9ca3af' }}>
                            © 2026 Indomilk Survey Management. All rights reserved.
                        </Typography>
                    </Box>
                </Box>
            </Paper>
        </Box>
    );
}