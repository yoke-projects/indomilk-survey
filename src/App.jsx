// src/App.jsx
import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Box } from '@mui/material';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import SurveiManagement from './pages/SurveyManagement';
import POManagement from './pages/POManagement';
import TertarikPO from './pages/TertarikPO';
import POTerkirim from './pages/POTerkirim';
import POSM from './pages/POSM';
import Absensi from './pages/Absensi';
import PersonnelManagement from './pages/PersonnelManagement';
import MatchingDetection from './pages/MatchingDetection';
import Settings from './pages/Settings';
import UserManagement from './pages/UserManagement';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import POKirim from './pages/POKirim';
import RewardKantin from './pages/RewardKantin';

// ===== PROTECTED ROUTE =====
function ProtectedRoute({ children, user, allowedPages, currentPage }) {
    if (!user) return <Navigate to="/login" replace />;
    if (user.role !== 'Admin' && !allowedPages.includes(currentPage)) {
        return (
            <Box sx={{ p: 4, textAlign: 'center' }}>
                <h2>⛔ Akses Ditolak</h2>
                <p>Anda tidak memiliki izin untuk mengakses halaman ini.</p>
                <p>Hubungi administrator untuk meminta akses.</p>
            </Box>
        );
    }
    return children;
}

// ===== MAIN LAYOUT =====
function MainLayout({ user, onLogout, children, currentPage }) {
    const location = useLocation();
    const isLoginPage = location.pathname === '/login';
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const handleToggleSidebar = () => setIsSidebarOpen(prev => !prev);

    if (isLoginPage) return children;

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', bgcolor: '#f3f4f6' }}>
            <Header
                user={user}
                onLogout={onLogout}
                currentPage={currentPage}
                isSidebarOpen={isSidebarOpen}
                onToggleSidebar={handleToggleSidebar}
            />
            <Box sx={{ display: 'flex', flex: 1 }}>
                <Sidebar
                    currentPage={currentPage}
                    allowedPages={user?.allowedPages || []}
                    role={user?.role}
                    isOpen={isSidebarOpen}
                />
                <Box sx={{ flex: 1, p: 3, overflow: 'auto', transition: 'all 0.3s ease' }}>
                    {children}
                </Box>
            </Box>
        </Box>
    );
}

// ===== APP =====
export default function App() {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const location = useLocation();
    const currentPage = location.pathname.replace('/', '') || 'dashboard';

    useEffect(() => {
        const saved = localStorage.getItem('indomilk_current_user');
        if (saved) {
            try { setUser(JSON.parse(saved)); } catch { localStorage.removeItem('indomilk_current_user'); }
        }
        setLoading(false);
    }, []);

    const handleLogin = (userData) => setUser(userData);
    const handleLogout = () => {
        localStorage.removeItem('indomilk_current_user');
        setUser(null);
    };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', bgcolor: '#1e3a8a' }}>
                <Box sx={{ textAlign: 'center', color: 'white' }}>
                    <Box sx={{ width: 60, height: 60, borderRadius: 3, bgcolor: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '1.5rem', color: '#1e3a8a', mx: 'auto', mb: 2 }}>IM</Box>
                    <p>Memuat...</p>
                </Box>
            </Box>
        );
    }

    return (
        <Routes>
            {/* LOGIN */}
            <Route path="/login" element={!user ? <Login onLogin={handleLogin} /> : <Navigate to="/dashboard" replace />} />

            {/* PROTECTED PAGES */}
            <Route path="/*" element={
                user ? (
                    <MainLayout user={user} onLogout={handleLogout} currentPage={currentPage}>
                        <Routes>
                            <Route path="/dashboard" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="dashboard"><Dashboard /></ProtectedRoute>} />
                            <Route path="/survei" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="survei"><SurveiManagement /></ProtectedRoute>} />
                            <Route path="/po-management" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="po-management"><POManagement /></ProtectedRoute>} />
                            <Route path="/tertarik-po" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="tertarik-po"><TertarikPO /></ProtectedRoute>} />
                            <Route path="/po-kirim" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="po-kirim"><POKirim /></ProtectedRoute>} />
                            <Route path="/po-terkirim" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="po-terkirim"><POTerkirim /></ProtectedRoute>} />
                            <Route path="/posm" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="posm"><POSM /></ProtectedRoute>} />
                            <Route path="/absensi" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="absensi"><Absensi /></ProtectedRoute>} />
                            <Route path="/personil" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="personil"><PersonnelManagement /></ProtectedRoute>} />
                            <Route path="/matching" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="matching"><MatchingDetection /></ProtectedRoute>} />
                            <Route path="/settings" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="settings"><Settings /></ProtectedRoute>} />
                            <Route path="/user-management" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="user-management"><UserManagement /></ProtectedRoute>} />

                            {/* ===== FIX: Reward Kantin dibungkus ProtectedRoute ===== */}
                            <Route path="/reward-kantin" element={<ProtectedRoute user={user} allowedPages={user.allowedPages || []} currentPage="reward-kantin"> <RewardKantin /></ProtectedRoute>} />

                            <Route path="*" element={<Navigate to="/dashboard" replace />} />
                        </Routes>
                    </MainLayout>
                ) : <Navigate to="/login" replace />
            } />
        </Routes>
    );
}
