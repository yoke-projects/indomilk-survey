// src/components/DashboardCards.jsx
import React from 'react';
import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import { COLORS, formatNumber } from '../utils/dashboardHelpers';

export const SummaryCard = ({ icon: Icon, label, value, caption, color = COLORS.primary }) => (
    <Card
        variant="outlined"
        sx={{
            height: '100%',
            borderRadius: 3,
            border: 'none',
            background: `linear-gradient(135deg, ${color}08 0%, ${color}03 100%)`,
            boxShadow: '0 4px 20px rgba(0,0,0,0.04)',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            '&:hover': { transform: 'translateY(-4px)', boxShadow: `0 12px 32px ${color}20` },
        }}
    >
        <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
            <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1}>
                <Box sx={{ flex: 1 }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        {label}
                    </Typography>
                    <Typography variant="h4" fontWeight={800} sx={{ mt: 1, letterSpacing: '-0.04em', color: '#0f172a', lineHeight: 1.1, fontSize: { xs: '1.5rem', sm: '1.75rem' } }}>
                        {value}
                    </Typography>
                    {caption && (
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block', fontSize: '0.72rem', lineHeight: 1.4 }}>
                            {caption}
                        </Typography>
                    )}
                </Box>
                <Box
                    sx={{
                        width: 33, height: 33, borderRadius: 3,
                        background: `linear-gradient(135deg, ${color} 0%, ${color}cc 100%)`,
                        color: 'white', display: 'grid', placeItems: 'center',
                        boxShadow: `0 8px 16px ${color}30`, flexShrink: 0,
                    }}
                >
                    <Icon size={22} />
                </Box>
            </Stack>
        </CardContent>
    </Card>
);

export const ChartCard = ({ title, subtitle, icon: Icon, children }) => (
    <Card
        variant="outlined"
        sx={{
            borderRadius: 3, border: 'none', bgcolor: 'white',
            boxShadow: '0 4px 20px rgba(0,0,0,0.04)', height: '100%',
        }}
    >
        <CardContent sx={{ p: 2.5 }}>
            <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
                {Icon && (
                    <Box sx={{ width: 32, height: 32, borderRadius: 2, bgcolor: COLORS.bg.primary, color: COLORS.primary, display: 'grid', placeItems: 'center' }}>
                        <Icon size={16} />
                    </Box>
                )}
                <Typography fontWeight={700} color="#0f172a" sx={{ fontSize: '1rem' }}>{title}</Typography>
            </Stack>
            {subtitle && (
                <Typography variant="caption" color="text.secondary" sx={{ ml: 5.5, mb: 1.5, display: 'block' }}>{subtitle}</Typography>
            )}
            {children}
        </CardContent>
    </Card>
);

export const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
        return (
            <Card sx={{ p: 1.5, borderRadius: 2, border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
                <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#0f172a', mb: 0.5 }}>{label}</Typography>
                {payload.map((entry, index) => (
                    <Stack key={index} direction="row" alignItems="center" spacing={1} sx={{ fontSize: '0.72rem' }}>
                        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: entry.color || entry.payload?.fill }} />
                        <Typography color="text.secondary">{entry.name}:</Typography>
                        <Typography fontWeight={700}>{formatNumber(entry.value, entry.value % 1 !== 0 ? 2 : 0)}</Typography>
                    </Stack>
                ))}
            </Card>
        );
    }
    return null;
};

export const PillButton = ({ icon: Icon, label, badge, onClick, color = 'default', endIcon: EndIcon }) => {
    const colorMap = {
        default: { border: '#d1d5db', color: '#374151', bg: 'white', hover: '#f9fafb' },
        primary: { border: '#3b82f6', color: '#3b82f6', bg: 'rgba(59,130,246,0.04)', hover: 'rgba(59,130,246,0.08)' },
    };
    const c = colorMap[color];
    return (
        <Button onClick={onClick} variant="outlined" size="small"
            startIcon={Icon ? <Icon size={15} /> : null}
            endIcon={EndIcon ? <EndIcon size={14} /> : null}
            sx={{ borderRadius: 999, borderColor: c.border, color: c.color, bgcolor: c.bg, px: 1.5, py: 0.6, fontSize: '0.82rem', fontWeight: 500, '&:hover': { bgcolor: c.hover, borderColor: c.color } }}>
            {label}
            {badge !== undefined && badge > 0 && (
                <Box sx={{ ml: 0.5, minWidth: 18, height: 18, borderRadius: 999, bgcolor: '#3b82f6', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700, px: 0.5 }}>{badge}</Box>
            )}
        </Button>
    );
};