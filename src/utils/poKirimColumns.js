export const PO_KIRIM_COLUMNS = [
    { key: 'timestamp', label: 'Timestamp', excel: 'TIMESTAMP', type: 'datetime', width: 160 },
    { key: 'tanggal', label: 'Tanggal', excel: 'TANGGAL', type: 'date', width: 110 },
    { key: 'bulan', label: 'Bulan', excel: 'BULAN', type: 'text', width: 100 },
    { key: 'tahun', label: 'Tahun', excel: 'TAHUN', type: 'text', width: 80 },
    { key: 'userid', label: 'User ID', excel: 'USERID', type: 'text', width: 120 },
    { key: 'namaPersonil', label: 'Nama Personil', excel: 'NAMA PERSONIL', type: 'text', width: 150 },
    { key: 'role', label: 'Role', excel: 'ROLE', type: 'text', width: 120 },
    { key: 'area', label: 'Area', excel: 'AREA', type: 'text', width: 120 },
    { key: 'namaKantin', label: 'Nama Kantin', excel: 'NAMA KANTIN', type: 'text', width: 150 },
    { key: 'namaSekolah', label: 'Nama Sekolah', excel: 'NAMA SEKOLAH', type: 'text', width: 180 },
    { key: 'nomorPO', label: 'Nomor PO', excel: 'NOMOR PO', type: 'text', width: 130 },
    { key: 'tanggalPembuatanPO', label: 'Tgl Pembuatan PO', excel: 'TANGGAL PEMBUATAN PO', type: 'date', width: 130 },
    { key: 'uhtCokelat', label: 'UHT Cokelat', excel: 'Indomilk Kids UHT Cokelat', type: 'number', width: 90 },
    { key: 'uhtCokelatLess', label: 'UHT Cokelat Less Sugar', excel: 'Indomilk Kids UHT Cokelat Less Sugar', type: 'number', width: 90 },
    { key: 'uhtStroberi', label: 'UHT Stroberi', excel: 'Indomilk Kids UHT Stroberi', type: 'number', width: 90 },
    { key: 'uhtVanila', label: 'UHT Vanila', excel: 'Indomilk Kids UHT Vanila', type: 'number', width: 90 },
    { key: 'uhtFullCream', label: 'UHT Full Cream', excel: 'Indomilk Kids UHT Full Cream', type: 'number', width: 90 },
    { key: 'botolStroberi', label: 'Botol Stroberi', excel: 'Indomilk Kids Susu Botol Cair Stroberi', type: 'number', width: 90 },
    { key: 'botolCokelat', label: 'Botol Cokelat', excel: 'Indomilk Kids Susu Botol Cair Cokelat', type: 'number', width: 90 },
    { key: 'botolMelon', label: 'Botol Melon', excel: 'Indomilk Kids Susu Botol Cair Melon', type: 'number', width: 90 },
    { key: 'yogurtOriginal', label: 'Yogurt Original', excel: 'Indomilk Kids Yogurt Original', type: 'number', width: 90 },
    { key: 'yogurtBlueberry', label: 'Yogurt Blueberry', excel: 'Indomilk Kids Yogurt Blueberry', type: 'number', width: 90 },
    { key: 'yogurtStrawberry', label: 'Yogurt Strawberry', excel: 'Indomilk Kids Yogurt Strawberry', type: 'number', width: 90 },
    { key: 'tanggalPODatang', label: 'Tgl PO Datang', excel: 'TANGGAL PO DATANG', type: 'date', width: 130 },
    { key: 'tglFakturTerbit', label: 'Tgl Faktur', excel: 'TGL FAKTUR TERBIT', type: 'date', width: 130 },
    { key: 'fotoSuratJalan', label: 'Foto Surat Jalan', excel: 'FOTO SURAT JALAN', type: 'url', width: 80 },
    { key: 'fotoInvoice', label: 'Foto Invoice', excel: 'FOTO INVOICE', type: 'url', width: 80 },
    { key: 'nominalInvoice', label: 'Nominal Invoice', excel: 'NOMINAL INVOICE', type: 'currency', width: 130 },
    { key: 'fotoBuktiPembayaran', label: 'Foto Bukti Bayar', excel: 'FOTO BUKTI PEMBAYARAN', type: 'url', width: 80 },
    { key: 'fotoBarangPODiantar', label: 'Foto Barang Diantar', excel: 'FOTO BARANG PO DIANTAR', type: 'url', width: 80 },
    { key: 'totalUHT', label: 'Total UHT', excel: 'TOTAL Indomilk Kids UHT', type: 'number', width: 90 },
    { key: 'totalBotolCair', label: 'Total Botol', excel: 'TOTAL Indomilk Kids Botol Cair', type: 'number', width: 90 },
    { key: 'totalYogurt', label: 'Total Yogurt', excel: 'TOTAL Indomilk Kids Yogurt', type: 'number', width: 90 },
    { key: 'totalQty', label: 'Total Qty', excel: 'TOTAL QTY', type: 'number', width: 90 },
    // Tambahkan di dalam array PO_KIRIM_COLUMNS
    { key: 'totalQtyKirimKompensasi', label: 'Total Kirim+Kompensasi', type: 'number', width: 110 },
    { key: 'imgFotoSuratPO', label: 'Img Surat PO', excel: 'IMG FOTO SURAT PO', type: 'url', width: 80 },
    { key: 'imgFotoInvoice', label: 'Img Invoice', excel: 'IMG FOTO INVOICE', type: 'url', width: 80 },
    { key: 'imgFotoBuktiPembayaran', label: 'Img Bukti Bayar', excel: 'IMG FOTO BUKTI PEMBAYARAN', type: 'url', width: 80 },
    { key: 'imgFotoBarangPODiantar', label: 'Img Barang Diantar', excel: 'IMG FOTO BARANG PO DIANTAR', type: 'url', width: 80 },
    // ===== KOMPENSASI (5 field) =====
    { key: 'kompensasiDiberikan', label: 'Kompensasi', excel: 'KOMPENSASI DIBERIKAN', type: 'status', width: 110 },
    { key: 'jenisKompensasi', label: 'Jenis Kompensasi', excel: 'JENIS KOMPENSASI', type: 'text', width: 140 },
    { key: 'jumlahKompensasi', label: 'Jumlah', excel: 'JUMLAH KOMPENSASI', type: 'number', width: 80 },
    { key: 'fotoKompensasi', label: 'Foto Kompensasi', excel: 'FOTO KOMPENSASI', type: 'url', width: 80 },
    { key: 'catatanKompensasi', label: 'Catatan', excel: 'CATATAN KOMPENSASI', type: 'text', width: 180 },
];

// ===== EDIT FIELD GROUPS =====
export const EDIT_KIRIM_FIELDS = [
    { key: 'tanggalPODatang', label: 'Tgl PO Datang', type: 'date', group: 'pengiriman' },
    { key: 'tglFakturTerbit', label: 'Tgl Faktur Terbit', type: 'date', group: 'pengiriman' },
    { key: 'uhtCokelat', label: 'UHT Cokelat', type: 'number', group: 'qty' },
    { key: 'uhtCokelatLess', label: 'UHT Cokelat Less Sugar', type: 'number', group: 'qty' },
    { key: 'uhtStroberi', label: 'UHT Stroberi', type: 'number', group: 'qty' },
    { key: 'uhtVanila', label: 'UHT Vanila', type: 'number', group: 'qty' },
    { key: 'uhtFullCream', label: 'UHT Full Cream', type: 'number', group: 'qty' },
    { key: 'botolStroberi', label: 'Botol Stroberi', type: 'number', group: 'qty' },
    { key: 'botolCokelat', label: 'Botol Cokelat', type: 'number', group: 'qty' },
    { key: 'botolMelon', label: 'Botol Melon', type: 'number', group: 'qty' },
    { key: 'yogurtOriginal', label: 'Yogurt Original', type: 'number', group: 'qty' },
    { key: 'yogurtBlueberry', label: 'Yogurt Blueberry', type: 'number', group: 'qty' },
    { key: 'yogurtStrawberry', label: 'Yogurt Strawberry', type: 'number', group: 'qty' },
    { key: 'nominalInvoice', label: 'Nominal Invoice', type: 'number', group: 'keuangan' },
    { key: 'fotoSuratJalan', label: 'Foto Surat Jalan', type: 'text', group: 'foto' },
    { key: 'fotoInvoice', label: 'Foto Invoice', type: 'text', group: 'foto' },
    { key: 'fotoBuktiPembayaran', label: 'Foto Bukti Pembayaran', type: 'text', group: 'foto' },
    { key: 'fotoBarangPODiantar', label: 'Foto Barang Diantar', type: 'text', group: 'foto' },
];

export const EDIT_KOMPENSASI_FIELDS = [
    { key: 'jenisKompensasi', label: 'Jenis Kompensasi', type: 'select', options: ['', 'Stiker Chiller', 'Banner Kantin', 'Taplak Meja', 'Floor Mat', 'Rak Display', 'Uang Tunai', 'Produk Gratis', 'Lainnya'], group: 'kompensasi' },
    { key: 'jumlahKompensasi', label: 'Jumlah', type: 'number', group: 'kompensasi' },
    { key: 'fotoKompensasi', label: 'Foto Dokumentasi', type: 'text', group: 'kompensasi' },
    { key: 'catatanKompensasi', label: 'Catatan', type: 'text', group: 'kompensasi' },
];

export const JENIS_KOMPENSASI = ['Stiker Chiller', 'Banner Kantin', 'Taplak Meja', 'Floor Mat', 'Rak Display', 'Uang Tunai', 'Produk Gratis', 'Lainnya'];

// ===== HELPER =====
export const calculateAllTotalsKirim = (row) => {
    const uhtKeys = ['uhtCokelat', 'uhtCokelatLess', 'uhtStroberi', 'uhtVanila', 'uhtFullCream'];
    const botolKeys = ['botolStroberi', 'botolCokelat', 'botolMelon'];
    const yogurtKeys = ['yogurtOriginal', 'yogurtBlueberry', 'yogurtStrawberry'];
    const totalUHT = uhtKeys.reduce((sum, k) => sum + (Number(row[k]) || 0), 0);
    const totalBotol = botolKeys.reduce((sum, k) => sum + (Number(row[k]) || 0), 0);
    const totalYogurt = yogurtKeys.reduce((sum, k) => sum + (Number(row[k]) || 0), 0);
    return { totalUHT, totalBotolCair: totalBotol, totalYogurt, totalQty: totalUHT + totalBotol + totalYogurt };
};

export const buildPOKirimMapping = () => {
    const map = {};
    PO_KIRIM_COLUMNS.forEach(col => { map[normalizeHeader(col.excel)] = col.key; });
    return map;
};

export const normalizeHeader = (header) => String(header || '').toLowerCase().trim().replace(/\s+/g, ' ');

export const parseTanggal = (str) => {
    if (!str) return null;
    if (str instanceof Date) return isNaN(str) ? null : str;
    const isSerial = (typeof str === 'number') || (typeof str === 'string' && /^\d{5}(\.\d+)?$/.test(str.trim()));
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

export const getNamaBulan = (date) => {
    const bulan = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
    if (date instanceof Date && !isNaN(date)) return bulan[date.getMonth()];
    return '-';
};

export const formatCurrency = (val) => 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');

export const hitungServiceLevel = (qtyOrder, qtyTerkirim) => {
    if (!qtyOrder || qtyOrder === 0) return 0;
    return Math.round((qtyTerkirim / qtyOrder) * 100);
};

export const getStatusTerkirim = (sl) => {
    if (sl >= 95) return { label: 'Excellent', color: '#10b981', bg: '#f0fdf4' };
    if (sl >= 80) return { label: 'Good', color: '#3b82f6', bg: '#eff6ff' };
    if (sl >= 60) return { label: 'Warning', color: '#f59e0b', bg: '#fef3c7' };
    return { label: 'Critical', color: '#ef4444', bg: '#fef2f2' };
};
