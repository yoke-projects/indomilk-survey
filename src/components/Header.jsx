import React, { useState } from 'react';
import { Box, Typography, IconButton, Avatar, Menu, MenuItem, TextField, InputAdornment, Badge } from '@mui/material';
import { Search, Bell, ChevronDown, LogOut, Settings, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Header({ user, onLogout, onToggleSidebar, isSidebarOpen }) {
    const [anchorEl, setAnchorEl] = useState(null);
    const [notifAnchor, setNotifAnchor] = useState(null);
    const navigate = useNavigate();

    return (
        <Box sx={{
            position: 'sticky', top: 0, zIndex: 1200,
            background: 'linear-gradient(135deg, #1e3a8a 0%, #1e40af 50%, #2563eb 100%)',
            boxShadow: '0 4px 20px rgba(30, 58, 138, 0.15)',
        }}>
            <Box sx={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                px: 3, py: 1.5,
            }}>
                {/* Left: Logo + Toggle */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <IconButton
                        onClick={onToggleSidebar}
                        sx={{
                            color: 'white',
                            bgcolor: 'rgba(255,255,255,0.1)',
                            '&:hover': { bgcolor: 'rgba(255,255,255,0.2)' },
                            width: 40, height: 40,
                        }}
                    >
                        <Box component="svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            {isSidebarOpen ? (
                                <>
                                    <line x1="3" y1="6" x2="21" y2="6" />
                                    <line x1="3" y1="12" x2="15" y2="12" />
                                    <line x1="3" y1="18" x2="18" y2="18" />
                                </>
                            ) : (
                                <>
                                    <line x1="3" y1="6" x2="21" y2="6" />
                                    <line x1="3" y1="12" x2="21" y2="12" />
                                    <line x1="3" y1="18" x2="21" y2="18" />
                                </>
                            )}
                        </Box>
                    </IconButton>

                    <Box sx={{
                        width: 40, height: 40, borderRadius: 2,
                        background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 900, fontSize: '1.1rem', color: '#1e3a8a',
                    }}>
                        IM
                    </Box>
                    <Box>
                        <Typography sx={{ color: 'white', fontWeight: 700, fontSize: '1.05rem', lineHeight: 1.2 }}>
                            Indomilk Survey Management
                        </Typography>
                        <Typography sx={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.72rem' }}>
                            Field Force Analytics Platform
                        </Typography>
                    </Box>
                </Box>

                {/* Center: Search */}
                

                {/* Right: Notif + Profile */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <IconButton onClick={(e) => setNotifAnchor(e.currentTarget)} sx={{ color: 'white' }}>
                        <Badge badgeContent={3} color="error">
                            <Bell size={20} />
                        </Badge>
                    </IconButton>

                    <Box
                        onClick={(e) => setAnchorEl(e.currentTarget)}
                        sx={{ display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer', ml: 1, px: 1.5, py: 0.75, borderRadius: 2, '&:hover': { bgcolor: 'rgba(255,255,255,0.1)' } }}
                    >
                        <Avatar sx={{ width: 36, height: 36, bgcolor: '#f59e0b', fontWeight: 700, fontSize: '0.9rem' }}>
                            {user?.nama?.charAt(0) || 'A'}
                        </Avatar>
                        <Box sx={{ textAlign: 'left' }}>
                            <Typography sx={{ color: 'white', fontSize: '0.82rem', fontWeight: 600, lineHeight: 1.2 }}>
                                {user?.nama || 'Administrator'}
                            </Typography>
                            <Typography sx={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.68rem' }}>
                                {user?.role || 'Admin'}
                            </Typography>
                        </Box>
                        <ChevronDown size={16} color="white" />
                    </Box>

                    <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={() => setAnchorEl(null)}
                        sx={{ '& .MuiPaper-root': { borderRadius: 2, minWidth: 200, boxShadow: '0 10px 40px rgba(0,0,0,0.15)' } }}>
                        <MenuItem onClick={() => { setAnchorEl(null); navigate('/settings'); }} sx={{ gap: 1 }}>
                            <Settings size={16} /> Settings
                        </MenuItem>
                        <MenuItem onClick={() => { setAnchorEl(null); navigate('/user-management'); }} sx={{ gap: 1 }}>
                            <User size={16} /> User Management
                        </MenuItem>
                        <MenuItem onClick={() => { setAnchorEl(null); onLogout(); }} sx={{ gap: 1, color: '#ef4444' }}>
                            <LogOut size={16} /> Logout
                        </MenuItem>
                    </Menu>

                    <Menu anchorEl={notifAnchor} open={Boolean(notifAnchor)} onClose={() => setNotifAnchor(null)}
                        sx={{ '& .MuiPaper-root': { borderRadius: 2, width: 320 } }}>
                        <MenuItem disabled sx={{ fontWeight: 700, color: '#1e3a8a' }}>Notifikasi (3)</MenuItem>
                        <MenuItem sx={{ whiteSpace: 'normal', py: 1.5 }}>
                            <Box>
                                <Typography sx={{ fontSize: '0.82rem', fontWeight: 600 }}>PO Baru Masuk</Typography>
                                <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>12 PO menunggu approval</Typography>
                            </Box>
                        </MenuItem>
                        <MenuItem sx={{ whiteSpace: 'normal', py: 1.5 }}>
                            <Box>
                                <Typography sx={{ fontSize: '0.82rem', fontWeight: 600 }}>Survei Hari Ini</Typography>
                                <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>48 survei belum diinput</Typography>
                            </Box>
                        </MenuItem>
                        <MenuItem sx={{ whiteSpace: 'normal', py: 1.5 }}>
                            <Box>
                                <Typography sx={{ fontSize: '0.82rem', fontWeight: 600 }}>Kompensasi Pending</Typography>
                                <Typography sx={{ fontSize: '0.72rem', color: '#6b7280' }}>5 kantin belum dikompensasi</Typography>
                            </Box>
                        </MenuItem>
                    </Menu>
                </Box>
            </Box>
        </Box>
    );
}