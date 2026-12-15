// ===== DEFINISI KOLOM POSM =====
export const POSM_COLUMNS = [
    { key: 'timestamp', label: 'Timestamp', excel: 'TIMESTAMP', type: 'datetime', width: 160 },
    { key: 'tanggal', label: 'Tanggal', excel: 'TANGGAL', type: 'date', width: 110 },
    { key: 'bulan', label: 'Bulan', excel: 'BULAN', type: 'text', width: 100 },
    { key: 'tahun', label: 'Tahun', excel: 'TAHUN', type: 'text', width: 80 },
    { key: 'userid', label: 'User ID', excel: 'USERID', type: 'text', width: 120 },
    { key: 'namaPersonil', label: 'Nama Personil', excel: 'NAMA PERSONIL', type: 'text', width: 150 },
    { key: 'role', label: 'Role', excel: 'ROLE', type: 'text', width: 120 },
    { key: 'area', label: 'Area', excel: 'AREA', type: 'text', width: 120 },
    { key: 'fotoAbsen', label: 'Foto Absen di Kantin', excel: 'FOTO ABSEN DIKANTIN', type: 'url', width: 80 },
    { key: 'kantinName', label: 'Kantin Name', excel: 'KANTIN NAME', type: 'text', width: 150 },
    { key: 'namaSekolah', label: 'Nama Sekolah', excel: 'NAMA SEKOLAH', type: 'text', width: 180 },
    { key: 'stikerChiller', label: 'Stiker Chiller', excel: 'STIKER CHILLER', type: 'text', width: 130 },
    { key: 'alasanStikerChiller', label: 'Alasan Stiker Tidak Terpasang', excel: 'KENAPA STIKER CHILLER TIDAK TERPASANG ?', type: 'text', width: 200 },
    { key: 'fotoStikerChiller', label: 'Foto After Stiker Chiller', excel: 'FOTO AFTER TERPASANG STIKER CHILLER', type: 'url', width: 80 },
    { key: 'bannerKantin', label: 'Banner Kantin', excel: 'BANNER KANTIN', type: 'text', width: 130 },
    { key: 'alasanBannerKantin', label: 'Alasan Banner Tidak Terpasang', excel: 'KENAPA BANNER KANTIN TIDAK TERPASANG ?', type: 'text', width: 200 },
    { key: 'fotoBannerKantin', label: 'Foto After Banner Kantin', excel: 'FOTO AFTER TERPASANG BANNER KANTIN', type: 'url', width: 80 },
    { key: 'taplakMeja', label: 'Taplak Meja', excel: 'TAPLAK MEJA', type: 'text', width: 130 },
    { key: 'jumlahTaplak', label: 'Jumlah Taplak Diperlukan', excel: 'BERAPA JUMLAH TAPLAK YANG DIPERLUKAN?', type: 'number', width: 110 },
    { key: 'alasanTaplakMeja', label: 'Alasan Taplak Tidak Terpasang', excel: 'KENAPA TAPLAK MEJA TIDAK TERPASANG ?', type: 'text', width: 200 },
    { key: 'fotoTaplakMeja', label: 'Foto After Taplak Meja', excel: 'FOTO AFTER TERPASANG TAPLAK MEJA', type: 'url', width: 80 },
    { key: 'floorMat', label: 'Floor Mat', excel: 'FLOOR MAT', type: 'text', width: 130 },
    { key: 'jumlahFloorMat', label: 'Jumlah Floor Mat Diperlukan', excel: 'BERAPA JUMLAH FLOOR MAT YANG DIPERLUKAN?', type: 'number', width: 110 },
    { key: 'alasanFloorMat', label: 'Alasan Floor Mat Tidak Terpasang', excel: 'KENAPA FLOOR MAT TIDAK TERPASANG ?', type: 'text', width: 200 },
    { key: 'fotoFloorMat', label: 'Foto After Floor Mat', excel: 'FOTO AFTER TERPASANG FLOOR MAT', type: 'url', width: 80 },
    // Tambahkan di POSM_COLUMNS (src/utils/posmColumns.js)
{ key: 'tray', excel: 'TRAY', label: 'Tray', type: 'text', width: 130 },
{ key: 'jumlahTray', excel: 'BERAPA JUMLAH TRAY YANG DIPERLUKAN?', label: 'Jumlah Tray Diperlukan', type: 'number', width: 110 },
{ key: 'alasanTray', excel: 'KENAPA TRAY TIDAK TERPASANG ?', label: 'Alasan Tray Tidak Terpasang', type: 'text', width: 200 },
{ key: 'fotoTray', excel: 'FOTO AFTER TERPASANG TRAY', label: 'Foto After Tray', type: 'url', width: 80 },
];

// ===== MAPPING HEADER EXCEL =====
export const buildPOSMMapping = () => {
    const map = {};
    POSM_COLUMNS.forEach(col => {
        map[normalizeHeader(col.excel)] = col.key;
    });
    return map;
};

export const normalizeHeader = (header) => {
    return String(header || '').toLowerCase().trim().replace(/\s+/g, ' ');
};

// ===== HELPER TANGGAL =====
export const parseTanggal = (str) => {
    if (!str) return null;
    if (str instanceof Date) return isNaN(str) ? null : str;
    const isSerial = (typeof str === 'number') ||
        (typeof str === 'string' && /^\d{5}(\.\d+)?$/.test(str.trim()));
    if (isSerial) {
        const serial = Number(str);
        if (!isNaN(serial) && serial >= 30000 && serial < 60000) {
            const ms = Math.round((serial - 25569) * 86400 * 1000);
            const d = new Date(ms);
            return isNaN(d) ? null : d;
        }
    }
    if (typeof str !== 'string') return null;
    if (str.includes('/')) {
        const parts = str.split('/');
        if (parts.length === 3) {
            const d = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10) - 1;
            const y = parseInt(parts[2], 10);
            if (!isNaN(d) && !isNaN(m) && !isNaN(y)) return new Date(y, m, d);
        }
    }
    if (str.includes('-')) {
        const parts = str.split('-');
        if (parts.length === 3) {
            const y = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10) - 1;
            const d = parseInt(parts[2], 10);
            if (!isNaN(y) && !isNaN(m) && !isNaN(d)) return new Date(y, m, d);
        }
    }
    const dt = new Date(str);
    return isNaN(dt) ? null : dt;
};

export const formatTanggal = (date) => {
    if (!date) return '-';
    if (date instanceof Date && !isNaN(date)) {
        const d = date.getDate().toString().padStart(2, '0');
        const m = (date.getMonth() + 1).toString().padStart(2, '0');
        const y = date.getFullYear();
        return `${d}/${m}/${y}`;
    }
    if (typeof date === 'string' && date.includes('/')) return date;
    const parsed = parseTanggal(date);
    if (parsed) return formatTanggal(parsed);
    return date;
};

export const formatTimestamp = (date) => {
    if (!date) return '-';
    if (date instanceof Date && !isNaN(date)) {
        const d = date.getDate().toString().padStart(2, '0');
        const m = (date.getMonth() + 1).toString().padStart(2, '0');
        const y = date.getFullYear();
        const h = date.getHours().toString().padStart(2, '0');
        const min = date.getMinutes().toString().padStart(2, '0');
        const s = date.getSeconds().toString().padStart(2, '0');
        return `${d}/${m}/${y} ${h}.${min}.${s}`;
    }
    return date;
};

export const getNamaBulan = (date) => {
    const bulan = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
        'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
    if (date instanceof Date && !isNaN(date)) return bulan[date.getMonth()];
    return '-';
};

// ===== HELPER STATUS POSM =====
export const getStatusColor = (status) => {
    if (!status) return 'default';
    const v = String(status).toLowerCase().trim();
    if (v.includes('terpasang')) return 'success';
    if (v.includes('tidak')) return 'error';
    return 'default';
};
