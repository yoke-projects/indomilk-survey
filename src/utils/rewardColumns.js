// src/utils/rewardColumns.js

// ===== KONFIGURASI GRADE (sesuai gambar) =====
export const GRADE_CONFIG = [
    { grade: 'PLATINUM', minKarton: 13, voucher: 0,       emas: 1,   color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe', icon: '🏆' },
    { grade: 'GOLD',     minKarton: 10, voucher: 0,       emas: 0.5, color: '#d97706', bg: '#fffbeb', border: '#fde68a', icon: '🥇' },
    { grade: 'SILVER',   minKarton: 7,  voucher: 280000,  emas: 0,   color: '#64748b', bg: '#f8fafc', border: '#e2e8f0', icon: '🥈' },
    { grade: 'BRONZE',   minKarton: 5,  voucher: 125000,  emas: 0,   color: '#b45309', bg: '#fff7ed', border: '#fed7aa', icon: '🥉' },
    { grade: 'STARTER',  minKarton: 3,  voucher: 50000,   emas: 0,   color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', icon: '⭐' },
];

// Cari grade tertinggi yang minKarton-nya terpenuhi
export const getGradeByKarton = (karton) => {
    const k = Number(karton) || 0;
    return GRADE_CONFIG.find(g => k >= g.minKarton) || null;
};

// ===== KONVERSI PCS → KARTON =====
export const CARTON_SIZE = { uht: 40, botol: 24, yogurt: 24 };

// ===== DEFINISI KOLOM TABEL =====
export const REWARD_COLUMNS = [
    { key: 'batch',                label: 'Batch',                type: 'text',    width: 90 },
    { key: 'namaKantin',           label: 'Nama Kantin',          type: 'text',    width: 180 },
    { key: 'namaSekolah',          label: 'Nama Sekolah',         type: 'text',    width: 180 },
    { key: 'area',                 label: 'Area',                 type: 'text',    width: 110 },
    { key: 'mdTl',                 label: 'MD / TL',              type: 'text',    width: 150 },
    { key: 'totalKarton',          label: 'Total Karton',         type: 'number',  width: 100 },
    { key: 'grade',                label: 'Grade',                type: 'grade',   width: 110 },
    { key: 'voucher',              label: 'Voucher (Rp)',         type: 'currency',width: 120 },
    { key: 'emas',                 label: 'Emas (gram)',          type: 'number',  width: 90 },
    { key: 'tglAkhirPeriode',      label: 'Tgl Akhir Periode',    type: 'date',    width: 120 },
    { key: 'statusPeriode',        label: 'Status Periode',       type: 'status',  width: 110 },
    { key: 'namaLengkap',          label: 'Nama Pemilik',         type: 'text',    width: 160 },
    { key: 'namaPanggilan',        label: 'Panggilan',            type: 'text',    width: 110 },
    { key: 'noRekPegadaian',       label: 'No Rek Pegadaian',     type: 'text',    width: 150 },
    { key: 'noTlp',                label: 'No Tlp',               type: 'text',    width: 110 },
    { key: 'planVisit',            label: 'Plan Visit Simbolis',  type: 'date',    width: 130 },
];

// ===== TANGGAL HELPERS =====
const pad2 = (n) => String(n).padStart(2, '0');

export const parseTanggal = (value) => {
    if (!value) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    const str = String(value).trim();
    // dd/mm/yyyy
    let m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) { const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])); return isNaN(d) ? null : d; }
    // yyyy-mm-dd
    m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) { const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])); return isNaN(d) ? null : d; }
    // d-Mon-yy (4-Jan-27)
    const months = { jan:0, feb:1, mar:2, apr:3, mei:4, may:4, jun:5, jul:6, agu:7, aug:7, sep:8, okt:9, oct:9, nov:10, des:11, dec:11 };
    m = str.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/);
    if (m) {
        const mon = months[m[2].toLowerCase()];
        if (mon !== undefined) {
            let y = Number(m[3]); if (y < 100) y += 2000;
            const d = new Date(y, mon, Number(m[1])); return isNaN(d) ? null : d;
        }
    }
    // Excel serial
    const serial = Number(str);
    if (/^\d{5}(\.\d+)?$/.test(str) && serial >= 25569 && serial < 60000) {
        return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
    }
    return null;
};

export const formatTanggal = (d) => d ? `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}` : '-';

export const toISOInput = (value) => {
    const d = parseTanggal(value);
    if (!d) return '';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

// ===== FORMAT =====
export const formatRupiah = (v) => 'Rp ' + (Number(v) || 0).toLocaleString('id-ID');

export const normalizeHeader = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Mapping header Excel → key data (untuk import)
export const buildRewardMapping = () => {
    const map = {};
    REWARD_COLUMNS.forEach(c => { map[normalizeHeader(c.label)] = c.key; });
    // alias tambahan
    map['nokantin'] = 'namaKantin';
    map['nosexolah'] = 'namaSekolah';
    map['mdtl'] = 'mdTl';
    map['md/tl'] = 'mdTl';
    map['totalkarton'] = 'totalKarton';
    map['tglakhirperiode'] = 'tglAkhirPeriode';
    map['statusperiode'] = 'statusPeriode';
    map['namalengkappemilikpengeiolakantin'] = 'namaLengkap';
    map['namalengkappemilikpengeololakantin'] = 'namaLengkap';
    map['namapanggilan'] = 'namaPanggilan';
    map['norekpegadaian'] = 'noRekPegadaian';
    map['norekpegadaian'] = 'noRekPegadaian';
    map['notlp'] = 'noTlp';
    map['planvisitsimbolis'] = 'planVisit';
    map['voucher'] = 'voucher';
    map['voucherrp'] = 'voucher';
    map['emas'] = 'emas';
    map['emasgram'] = 'emas';
    map['grade'] = 'grade';
    return map;
};
