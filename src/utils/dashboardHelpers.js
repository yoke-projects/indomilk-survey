// src/utils/dashboardHelpers.js
export const MONTHS = [
    'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
    'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'
];

export const PRODUCT_KEYS = {
    uht: ['uhtCokelat', 'uhtCokelatLess', 'uhtStroberi', 'uhtVanila', 'uhtFullCream'],
    botol: ['botolStroberi', 'botolCokelat', 'botolMelon'],
    yogurt: ['yogurtOriginal', 'yogurtBlueberry', 'yogurtStrawberry']
};

export const CARTON_SIZE = { uht: 40, botol: 24, yogurt: 24 };

export const COLORS = {
    primary: '#2563eb',
    success: '#10b981',
    warning: '#f59e0b',
    danger: '#ef4444',
    info: '#06b6d4',
    purple: '#8b5cf6',
    orange: '#f97316',
    teal: '#14b8a6',
    gray: '#94a3b8',
    headerMain: '#1e40af',
    headerPO: '#1e3a8a',
    headerTerkirim: '#0f766e',
    headerGap: '#92400e',
    bg: {
        primary: 'rgba(37, 99, 235, 0.1)',
        success: 'rgba(16, 185, 129, 0.1)',
        warning: 'rgba(245, 158, 11, 0.1)',
        danger: 'rgba(239, 68, 68, 0.1)',
    }
};

export const number = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
};

export const normalize = (value) => String(value ?? '').trim().toLowerCase();

export const outletKey = (row) =>
    `${normalize(row.namaSekolah)}::${normalize(row.kantinName || row.namaKantin)}`;

export const poKey = (row) => normalize(row.nomorPO);

export const getArea = (row) => String(row.area || 'AREA BELUM DIISI').trim().toUpperCase();

export const sumKeys = (row, keys) =>
    keys.reduce((sum, key) => sum + number(row?.[key]), 0);

export const getQty = (row) => ({
    uht: sumKeys(row, PRODUCT_KEYS.uht),
    botol: sumKeys(row, PRODUCT_KEYS.botol),
    yogurt: sumKeys(row, PRODUCT_KEYS.yogurt)
});

export const toCartons = (qty, type) => qty / (CARTON_SIZE[type] || 1);

export const toDate = (value) => {
    if (!value) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    const raw = String(value).trim();
    let match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (match) {
        const [, d, m, y] = match.map(Number);
        const date = new Date(y, m - 1, d);
        return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
    }
    match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (match) {
        const [, y, m, d] = match.map(Number);
        const date = new Date(y, m - 1, d);
        return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
    }
    const serial = Number(raw);
    if (/^\d{5}(\.\d+)?$/.test(raw) && serial >= 25569 && serial < 60000) {
        return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
    }
    return null;
};

export const getDateFor = (row, type) => {
    if (type === 'survey') return toDate(row.tanggal);
    if (type === 'po') return toDate(row.tanggalPembuatanPO || row.tanggal);
    return toDate(row.tanggalPODatang || row.tanggal || row.timestamp);
};

export const filterRows = (rows, type, filters) => rows.filter((row) => {
    if (filters.area && getArea(row) !== filters.area) return false;
    if (filters.kategori && row.kategori !== filters.kategori) return false;
    const date = getDateFor(row, type);
    if (filters.month || filters.year) {
        if (!date) return false;
        if (filters.month && date.getMonth() + 1 !== Number(filters.month)) return false;
        if (filters.year && date.getFullYear() !== Number(filters.year)) return false;
    }
    if (filters.from) {
        const from = new Date(`${filters.from}T00:00:00`);
        if (date && date < from) return false;
    }
    if (filters.to) {
        const to = new Date(`${filters.to}T23:59:59`);
        if (date && date > to) return false;
    }
    return true;
});

export const filterPOByDate = (rows, filters, kategoriOutletKeys) => rows.filter((row) => {
    if (filters.area && getArea(row) !== filters.area) return false;
    if (kategoriOutletKeys && !kategoriOutletKeys.has(outletKey(row))) return false;
    const date = toDate(row.tanggalPembuatanPO || row.tanggal);
    if (filters.month || filters.year) {
        if (!date) return false;
        if (filters.month && date.getMonth() + 1 !== Number(filters.month)) return false;
        if (filters.year && date.getFullYear() !== Number(filters.year)) return false;
    }
    if (filters.poFrom) {
        const from = new Date(`${filters.poFrom}T00:00:00`);
        if (date && date < from) return false;
    }
    if (filters.poTo) {
        const to = new Date(`${filters.poTo}T23:59:59`);
        if (date && date > to) return false;
    }
    return true;
});

export const filterDeliveryByDate = (rows, poMap, filters, kategoriOutletKeys) => rows.filter((row) => {
    const linkedPO = poMap.get(poKey(row));
    if (!linkedPO) return false;
    if (filters.area && getArea(linkedPO) !== filters.area) return false;
    if (kategoriOutletKeys && !kategoriOutletKeys.has(outletKey(linkedPO))) return false;
    const date = toDate(row.tanggalPODatang || row.tanggal);
    if (filters.month || filters.year) {
        if (!date) return false;
        if (filters.month && date.getMonth() + 1 !== Number(filters.month)) return false;
        if (filters.year && date.getFullYear() !== Number(filters.year)) return false;
    }
    if (filters.deliveryFrom) {
        const from = new Date(`${filters.deliveryFrom}T00:00:00`);
        if (date && date < from) return false;
    }
    if (filters.deliveryTo) {
        const to = new Date(`${filters.deliveryTo}T23:59:59`);
        if (date && date > to) return false;
    }
    return true;
});

export const formatNumber = (value, digits = 0) =>
    new Intl.NumberFormat('id-ID', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
    }).format(Number.isFinite(value) ? value : 0);

export const formatPcs = (value) => formatNumber(value, 0);
export const formatKarton = (value) => formatNumber(value, 2);

export const emptyArea = (area) => ({
    area,
    surveyOutlets: new Set(),
    poOutlets: new Set(),
    deliveredOutlets: new Set(),
    poPcs: 0,
    deliveredPcs: 0,
    poCartons: 0,
    deliveredCartons: 0
});

export const addQty = (target, row, kind) => {
    const qty = getQty(row);
    const pcs = qty.uht + qty.botol + qty.yogurt;
    const cartons = toCartons(qty.uht, 'uht') + toCartons(qty.botol, 'botol') + toCartons(qty.yogurt, 'yogurt');
    if (kind === 'po') {
        target.poPcs += pcs;
        target.poCartons += cartons;
    } else {
        target.deliveredPcs += pcs;
        target.deliveredCartons += cartons;
    }
};

export const buildOutletDetail = (filteredSurvey, filteredPO, filteredDelivery) => {
    const outletMap = new Map();

    filteredSurvey.forEach((row) => {
    const key = outletKey(row);
    if (key === '::') return;
    if (!outletMap.has(key)) {
        outletMap.set(key, {
            area: getArea(row),
            namaSekolah: row.namaSekolah || '-',
            namaKantin: row.kantinName || row.namaKantin || '-',
            kategori: row.kategori || '-',   // ← TAMBAH INI
            po: { uht: 0, botol: 0, yogurt: 0 },
            terkirim: { uht: 0, botol: 0, yogurt: 0 },
            hasPO: false,
            hasDelivery: false,
            poCount: 0,
        });
    }
});

    filteredPO.forEach((row) => {
    const key = outletKey(row);
    if (key === '::') return;
    if (!outletMap.has(key)) {
        outletMap.set(key, {
            area: getArea(row),
            namaSekolah: row.namaSekolah || '-',
            namaKantin: row.namaKantin || '-',
            kategori: row.kategori || '-',   // ← TAMBAH INI (fallback dari PO)
            po: { uht: 0, botol: 0, yogurt: 0 },
            terkirim: { uht: 0, botol: 0, yogurt: 0 },
            hasPO: false,
            hasDelivery: false,
            poCount: 0,
        });
    }
    const outlet = outletMap.get(key);
        const qty = getQty(row);
        outlet.po.uht += qty.uht;
        outlet.po.botol += qty.botol;
        outlet.po.yogurt += qty.yogurt;
        outlet.hasPO = true;
        outlet.poCount += 1;
    });

    const selectedPOByNumber = new Map(
        filteredPO.filter((row) => poKey(row)).map((row) => [poKey(row), row])
    );
    filteredDelivery.forEach((row) => {
        const linkedPO = selectedPOByNumber.get(poKey(row));
        if (!linkedPO) return;
        const key = outletKey(linkedPO);
        if (!outletMap.has(key)) return;
        const outlet = outletMap.get(key);
        const qty = getQty(row);
        outlet.terkirim.uht += qty.uht;
        outlet.terkirim.botol += qty.botol;
        outlet.terkirim.yogurt += qty.yogurt;
        outlet.hasDelivery = true;
    });

    const rows = [...outletMap.values()].map((o) => {
        const poTotal = o.po.uht + o.po.botol + o.po.yogurt;
        const terkirimTotal = o.terkirim.uht + o.terkirim.botol + o.terkirim.yogurt;
        const gapUht = o.po.uht - o.terkirim.uht;
        const gapBotol = o.po.botol - o.terkirim.botol;
        const gapYogurt = o.po.yogurt - o.terkirim.yogurt;
        const gapTotal = poTotal - terkirimTotal;

        let status = '';
        let ket = '';
        let ketColor = '';
        let rowBg = '';

        if (!o.hasPO) {
            status = 'belumPO';
            ket = 'Kantin belum PO';
            ketColor = '#991b1b';
            rowBg = '#fef2f2';
        } else if (gapTotal > 0 && o.hasDelivery) {
            status = 'belumLengkap';
            ket = `${formatPcs(gapTotal)} PCS belum terdistribusi`;
            ketColor = '#92400e';
            rowBg = '#fffbeb';
        } else if (o.hasPO && !o.hasDelivery) {
            status = 'belumKirim';
            ket = 'Kantin PO belum terdistribusi';
            ketColor = '#92400e';
            rowBg = '#fffbeb';
        } else if (gapTotal === 0 && poTotal > 0) {
            status = 'sudahKirim';
            ket = 'Kantin PO + terdistribusi';
            ketColor = '#065f46';
            rowBg = '#f0fdf4';
        } else if (gapTotal < 0) {
            status = 'overDelivery';
            ket = `Over delivery ${formatPcs(Math.abs(gapTotal))} PCS`;
            ketColor = '#1e40af';
            rowBg = '#eff6ff';
        } else {
            status = 'belumKirim';
            ket = 'Kantin PO belum terdistribusi';
            ketColor = '#92400e';
            rowBg = '#fffbeb';
        }

        return {
            ...o,
            poTotal,
            terkirimTotal,
            gapUht, gapBotol, gapYogurt, gapTotal,
            status, ket, ketColor, rowBg,
        };
    });

    rows.sort((a, b) => a.area.localeCompare(b.area, 'id') || a.namaSekolah.localeCompare(b.namaSekolah, 'id'));
    return rows;
};
