import React from 'react';
import { Box, Typography, List, ListItemButton, ListItemIcon, ListItemText, Paper, Tooltip } from '@mui/material';
import { useNavigate, useLocation } from 'react-router-dom';
import {
    LayoutDashboard, ClipboardList, ShoppingCart, Target, Truck, Package,
    CalendarDays, Users, GitMerge, Settings, Shield, Award 
} from 'lucide-react';

const ALL_MENU = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'survei', label: 'Manage Survei', icon: ClipboardList },
    { key: 'po-management', label: 'PO Management', icon: ShoppingCart },
    //{ key: 'tertarik-po', label: 'Tertarik & PO', icon: Target },
    { key: 'po-kirim', label: 'PO Kirim', icon: Truck },
    //{ key: 'po-terkirim', label: 'PO Terkirim', icon: Truck },
    { key: 'posm', label: 'POSM', icon: Package },
    { key: 'reward-kantin', label: 'Reward Kantin', icon: Award },   // ← BARU    
    { key: 'absensi', label: 'Absensi', icon: CalendarDays },
    { key: 'personil', label: 'Manage Personil', icon: Users },
    //{ key: 'matching', label: 'Matching Detection', icon: GitMerge },
    //{ key: 'user-management', label: 'User Management', icon: Shield },
    //{ key: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ currentPage, allowedPages, role, isOpen }) {
    const navigate = useNavigate();
    const location = useLocation();

    const visibleMenu = role === 'Admin'
        ? ALL_MENU
        : ALL_MENU.filter(m => allowedPages.includes(m.key));

    const isActive = (key) => location.pathname === `/${key}`;

    return (
        <Paper sx={{
            width: isOpen ? 240 : 72,
            minHeight: '100vh',
            borderRadius: 0,
            border: 'none',
            borderRight: '1px solid #e5e7eb',
            bgcolor: 'white',
            transition: 'width 0.3s ease',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
        }}>
            <Box sx={{ py: 2, flex: 1 }}>
                <Typography
                    sx={{
                        px: isOpen ? 2 : 0,
                        textAlign: isOpen ? 'left' : 'center',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        color: '#9ca3af',
                        textTransform: 'uppercase',
                        letterSpacing: 1,
                        mb: 1,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                    }}
                >
                    {isOpen ? 'Menu Utama' : '•••'}
                </Typography>

                <List sx={{ py: 0 }}>
                    {visibleMenu.map(item => {
                        const Icon = item.icon;
                        const active = isActive(item.key);
                        return (
                            <Tooltip
                                key={item.key}
                                title={!isOpen ? item.label : ''}
                                placement="right"
                                arrow
                            >
                                <ListItemButton
                                    onClick={() => navigate(`/${item.key}`)}
                                    sx={{
                                        py: 1.25,
                                        mx: isOpen ? 1 : 0.5,
                                        borderRadius: 2,
                                        mb: 0.5,
                                        bgcolor: active ? '#eff6ff' : 'transparent',
                                        color: active ? '#1e3a8a' : '#374151',
                                        '&:hover': { bgcolor: active ? '#dbeafe' : '#f9fafb' },
                                        borderLeft: active ? '4px solid #1e3a8a' : '4px solid transparent',
                                        justifyContent: isOpen ? 'flex-start' : 'center',
                                        px: isOpen ? 1.5 : 0,
                                    }}
                                >
                                    <ListItemIcon sx={{ minWidth: 36, color: active ? '#1e3a8a' : '#6b7280', justifyContent: 'center' }}>
                                        <Icon size={18} />
                                    </ListItemIcon>
                                    {isOpen && (
                                        <ListItemText
                                            primary={item.label}
                                            primaryTypographyProps={{
                                                fontSize: '0.82rem',
                                                fontWeight: active ? 600 : 400,
                                                noWrap: true,
                                            }}
                                        />
                                    )}
                                </ListItemButton>
                            </Tooltip>
                        );
                    })}
                </List>
            </Box>

            {isOpen && (
                <Box sx={{ p: 2, borderTop: '1px solid #e5e7eb' }}>
                    <Typography sx={{ fontSize: '0.68rem', color: '#9ca3af', textAlign: 'center' }}>
                        Indomilk Survey v2.0
                    </Typography>
                </Box>
            )}
        </Paper>
    );
}
