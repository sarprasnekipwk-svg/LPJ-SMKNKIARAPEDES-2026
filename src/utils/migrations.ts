import type {
  AppCustomization,
  BastInfo,
  DanaMasukInfo,
  GoodsOrderInfo,
  GoodsReceiptInfo,
  GoodsReceiptPhoto,
  LoginPortalConfig,
  LoginPortalTheme,
  RabCategory,
  SchoolSettings,
  SupplierInvoiceInfo,
  TransactionRecord,
} from '../types/lpj.ts';
import {
  DEFAULT_APP_CUSTOMIZATION,
  DEFAULT_LOGIN_PORTAL,
  DEFAULT_RAB_CATEGORIES,
  DEFAULT_SCHOOL_SETTINGS,
  INITIAL_TRANSACTIONS,
} from '../config/defaults.ts';
import {
  extractSeqNumber,
  formatOfficialDocNumber,
} from './numbering.ts';

export const CURRENT_SCHEMA_VERSION = 3;

export function normalizeSchoolSettings(raw?: Partial<SchoolSettings> | null): SchoolSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SCHOOL_SETTINGS };
  }
  return {
    ...DEFAULT_SCHOOL_SETTINGS,
    ...raw,
  };
}

const VALID_PORTAL_THEMES: LoginPortalTheme[] = [
  'SLATE_TEAL',
  'NAVY_GOLD',
  'FOREST_BRONZE',
  'CHARCOAL_INDIGO',
];

export function normalizeLoginPortal(raw?: Partial<LoginPortalConfig> | null): LoginPortalConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_LOGIN_PORTAL,
      highlights: DEFAULT_LOGIN_PORTAL.highlights.map((h) => ({ ...h })),
    };
  }
  const themePreset: LoginPortalTheme =
    raw.themePreset && VALID_PORTAL_THEMES.includes(raw.themePreset)
      ? raw.themePreset
      : DEFAULT_LOGIN_PORTAL.themePreset;

  const highlights = Array.isArray(raw.highlights)
    ? raw.highlights
        .filter((h) => h && typeof h === 'object' && typeof h.title === 'string')
        .slice(0, 5)
        .map((h, idx) => ({
          id: typeof h.id === 'string' && h.id ? h.id : `hl-${idx + 1}`,
          title: String(h.title || '').trim(),
          description: String(h.description || '').trim(),
        }))
        .filter((h) => h.title.length > 0)
    : DEFAULT_LOGIN_PORTAL.highlights.map((h) => ({ ...h }));

  return {
    themePreset,
    kickerText:
      typeof raw.kickerText === 'string' && raw.kickerText.trim().length > 0
        ? raw.kickerText
        : DEFAULT_LOGIN_PORTAL.kickerText,
    headline:
      typeof raw.headline === 'string' && raw.headline.trim().length > 0
        ? raw.headline
        : DEFAULT_LOGIN_PORTAL.headline,
    description:
      typeof raw.description === 'string'
        ? raw.description
        : DEFAULT_LOGIN_PORTAL.description,
    loginTitle:
      typeof raw.loginTitle === 'string' && raw.loginTitle.trim().length > 0
        ? raw.loginTitle
        : DEFAULT_LOGIN_PORTAL.loginTitle,
    loginSubtitle:
      typeof raw.loginSubtitle === 'string'
        ? raw.loginSubtitle
        : DEFAULT_LOGIN_PORTAL.loginSubtitle,
    footerText:
      typeof raw.footerText === 'string'
        ? raw.footerText
        : DEFAULT_LOGIN_PORTAL.footerText,
    announcementTitle: typeof raw.announcementTitle === 'string' ? raw.announcementTitle : '',
    announcementText: typeof raw.announcementText === 'string' ? raw.announcementText : '',
    showSchoolLogo: typeof raw.showSchoolLogo === 'boolean' ? raw.showSchoolLogo : true,
    showHighlights: typeof raw.showHighlights === 'boolean' ? raw.showHighlights : true,
    showBackdropPhoto: typeof raw.showBackdropPhoto === 'boolean' ? raw.showBackdropPhoto : true,
    heroImageDataUrl: typeof raw.heroImageDataUrl === 'string' ? raw.heroImageDataUrl : '',
    highlights:
      highlights.length > 0
        ? highlights
        : DEFAULT_LOGIN_PORTAL.highlights.map((h) => ({ ...h })),
  };
}

export function normalizeAppCustomization(raw?: Partial<AppCustomization> | null): AppCustomization {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_APP_CUSTOMIZATION,
      menuLabels: { ...DEFAULT_APP_CUSTOMIZATION.menuLabels },
      hiddenMenusForNonAdmin: [...DEFAULT_APP_CUSTOMIZATION.hiddenMenusForNonAdmin],
      extraSatuan: [...DEFAULT_APP_CUSTOMIZATION.extraSatuan],
      extraJabatanTukang: [...DEFAULT_APP_CUSTOMIZATION.extraJabatanTukang],
      extraJenisTransaksi: [...(DEFAULT_APP_CUSTOMIZATION.extraJenisTransaksi || [])],
      customFields: [...DEFAULT_APP_CUSTOMIZATION.customFields],
      loginPortal: normalizeLoginPortal(null),
    };
  }

  const mergedMenuLabels: AppCustomization['menuLabels'] = {
    ...DEFAULT_APP_CUSTOMIZATION.menuLabels,
    ...(raw.menuLabels && typeof raw.menuLabels === 'object' ? raw.menuLabels : {}),
  };
  // Upgrade old default label for surat-penerimaan if user had not renamed it to something custom
  if (mergedMenuLabels['surat-penerimaan'] === 'Surat Penerimaan Barang') {
    mergedMenuLabels['surat-penerimaan'] = DEFAULT_APP_CUSTOMIZATION.menuLabels['surat-penerimaan'];
  }

  return {
    appTitle:
      typeof raw.appTitle === 'string' && raw.appTitle.trim().length > 0
        ? raw.appTitle
        : DEFAULT_APP_CUSTOMIZATION.appTitle,
    appSubtitle:
      typeof raw.appSubtitle === 'string'
        ? raw.appSubtitle
        : DEFAULT_APP_CUSTOMIZATION.appSubtitle,
    footerCatatanCetak:
      typeof raw.footerCatatanCetak === 'string'
        ? raw.footerCatatanCetak
        : DEFAULT_APP_CUSTOMIZATION.footerCatatanCetak,
    menuLabels: mergedMenuLabels,
    hiddenMenusForNonAdmin: Array.isArray(raw.hiddenMenusForNonAdmin)
      ? raw.hiddenMenusForNonAdmin
      : [...DEFAULT_APP_CUSTOMIZATION.hiddenMenusForNonAdmin],
    extraSatuan: Array.isArray(raw.extraSatuan)
      ? raw.extraSatuan
      : [...DEFAULT_APP_CUSTOMIZATION.extraSatuan],
    extraJabatanTukang: Array.isArray(raw.extraJabatanTukang)
      ? raw.extraJabatanTukang
      : [...DEFAULT_APP_CUSTOMIZATION.extraJabatanTukang],
    extraJenisTransaksi: Array.isArray(raw.extraJenisTransaksi)
      ? raw.extraJenisTransaksi.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [...(DEFAULT_APP_CUSTOMIZATION.extraJenisTransaksi || [])],
    customFields: Array.isArray(raw.customFields)
      ? raw.customFields
      : [...DEFAULT_APP_CUSTOMIZATION.customFields],
    loginPortal: normalizeLoginPortal(raw.loginPortal),
  };
}

export function normalizeRabCategories(raw?: RabCategory[] | null): RabCategory[] {
  const list = Array.isArray(raw)
    ? raw
    : DEFAULT_RAB_CATEGORIES;
  return list.map((cat) => ({
    ...cat,
    subPekerjaan: Array.isArray(cat.subPekerjaan)
      ? cat.subPekerjaan.map((sub) => ({ ...sub }))
      : [],
  }));
}

export function normalizeTransactionRecord(
  tx: TransactionRecord,
  settings: SchoolSettings
): TransactionRecord {
  // Synchronize primary nota photo (lampiranNotaDataUrl) and multi-photo array (lampiranNotaList)
  let notaList: GoodsReceiptPhoto[] | undefined =
    Array.isArray(tx.lampiranNotaList) && tx.lampiranNotaList.length > 0
      ? tx.lampiranNotaList
      : undefined;
  let notaPrimary: string | undefined = tx.lampiranNotaDataUrl || undefined;

  if (notaList && !notaPrimary) {
    notaPrimary = notaList[0]?.dataUrl;
  } else if (!notaList && notaPrimary) {
    notaList = [
      {
        id: `nota-primary-${tx.id}`,
        dataUrl: notaPrimary,
        caption: `Nota / Faktur ${tx.noNotaToko || tx.noKwitansi} (${tx.rekananNama})`,
        takenAt: tx.tanggal,
      },
    ];
  }

  const isProcurement = tx.direction === 'PENGELUARAN' && tx.jenisBelanja !== 'UPAH';
  const tahun = settings.tahunAnggaran || '2026';
  const fallbackSeq =
    extractSeqNumber(tx.noKwitansi, tahun) ||
    extractSeqNumber(tx.noBukti, tahun) ||
    1;

  let pemesanan = tx.pemesanan;
  let suratPenerimaan = tx.suratPenerimaan;
  let bast = tx.bast;
  let invoiceToko = tx.invoiceToko;
  let danaMasukInfo = tx.danaMasukInfo;

  if (tx.direction === 'PENERIMAAN') {
    const dm: DanaMasukInfo = danaMasukInfo ? { ...danaMasukInfo } : {};
    const inferredJenis =
      dm.jenisDanaMasuk ||
      (tx.metodeBayar === 'TUNAI' ? 'PENGAMBILAN_BANK' : 'PENCAIRAN_TERMIN');
    danaMasukInfo = {
      jenisDanaMasuk: inferredJenis,
      namaBank: dm.namaBank?.trim() || settings.namaBank,
      nomorRekening: dm.nomorRekening?.trim() || settings.nomorRekeningSekolah,
      nomorSlipCek: dm.nomorSlipCek?.trim() || tx.noNotaToko || '',
      namaPengambil: dm.namaPengambil?.trim() || settings.bendaharaNama,
      nipPengambil: dm.nipPengambil?.trim() || settings.bendaharaNip,
      sumberDana: dm.sumberDana?.trim() || settings.sumberDana,
      keteranganBank: dm.keteranganBank || '',
    };
  }

  if (isProcurement) {
    const pm: GoodsOrderInfo = pemesanan ? { ...pemesanan } : {};
    const spTanggal = pm.tanggalPesanan || tx.tanggal;
    const defaultNomorSp = formatOfficialDocNumber(fallbackSeq, 'SP', settings, spTanggal);
    pemesanan = {
      nomorPesanan: pm.nomorPesanan?.trim() || defaultNomorSp,
      tanggalPesanan: spTanggal,
      batasWaktuKirim: pm.batasWaktuKirim || tx.tanggal,
      lokasiPengiriman:
        pm.lokasiPengiriman?.trim() || `${settings.namaSekolah}, ${settings.alamatSekolah}`,
      syaratPembayaran:
        pm.syaratPembayaran?.trim() ||
        'Pembayaran dilakukan setelah barang/jasa diterima lengkap 100% dan dinyatakan baik dalam BAPB/BAST.',
      namaPemesan: pm.namaPemesan?.trim() || settings.ppkNama,
      nipPemesan: pm.nipPemesan?.trim() || settings.ppkNip,
      jabatanPemesan: pm.jabatanPemesan?.trim() || 'Ketua Pelaksana / PPK Revitalisasi',
      catatanPesanan: pm.catatanPesanan || '',
    };

    const sp: GoodsReceiptInfo = suratPenerimaan ? { ...suratPenerimaan } : {};
    const bapbTanggal = sp.tanggalTerima || tx.tanggal;
    suratPenerimaan = {
      nomorSurat:
        sp.nomorSurat?.trim() ||
        formatOfficialDocNumber(fallbackSeq, 'BAPB', settings, bapbTanggal),
      tanggalTerima: bapbTanggal,
      lokasiPenyerahan:
        sp.lokasiPenyerahan?.trim() || `Gudang Material / Lokasi Proyek ${settings.namaSekolah}`,
      namaPenerima: sp.namaPenerima?.trim() || settings.ppkNama,
      nipPenerima: sp.nipPenerima?.trim() || settings.ppkNip,
      jabatanPenerima: sp.jabatanPenerima?.trim() || 'Tim Pemeriksa & Penerima Barang',
      namaPengirimToko: sp.namaPengirimToko?.trim() || `Perwakilan ${tx.rekananNama}`,
      kondisiBarang: sp.kondisiBarang || 'BAIK_LENGKAP',
      catatanPenerimaan: sp.catatanPenerimaan || '',
      fotoDokumentasi: Array.isArray(sp.fotoDokumentasi) ? sp.fotoDokumentasi : [],
    };

    const bs: BastInfo = bast ? { ...bast } : {};
    const bastTanggal = bs.tanggalBast || suratPenerimaan.tanggalTerima || tx.tanggal;
    bast = {
      nomorBast:
        bs.nomorBast?.trim() ||
        formatOfficialDocNumber(fallbackSeq, 'BAST', settings, bastTanggal),
      tanggalBast: bastTanggal,
      dasarKontrak:
        bs.dasarKontrak?.trim() ||
        `Surat Pesanan Nomor ${pemesanan.nomorPesanan} tanggal ${pemesanan.tanggalPesanan}`,
      persentaseSelesai:
        typeof bs.persentaseSelesai === 'number' && Number.isFinite(bs.persentaseSelesai)
          ? Math.min(100, Math.max(0, bs.persentaseSelesai))
          : 100,
      lokasiSerahTerima:
        bs.lokasiSerahTerima?.trim() || `${settings.namaSekolah}, ${settings.kabupatenKota}`,
      namaPihakPertama: bs.namaPihakPertama?.trim() || `Perwakilan ${tx.rekananNama}`,
      jabatanPihakPertama:
        bs.jabatanPihakPertama?.trim() || 'Pimpinan / Perwakilan Penyedia Barang & Jasa',
      namaPihakKedua: bs.namaPihakKedua?.trim() || settings.ppkNama,
      nipPihakKedua: bs.nipPihakKedua?.trim() || settings.ppkNip,
      jabatanPihakKedua:
        bs.jabatanPihakKedua?.trim() || 'Ketua Pelaksana / Pejabat Pembuat Komitmen (PPK)',
      catatanBast: bs.catatanBast || '',
    };

    const inv: SupplierInvoiceInfo = invoiceToko ? { ...invoiceToko } : {};
    const invTanggal = inv.tanggalInvoice || tx.tanggal;
    const invYear = /^\d{4}/.test(invTanggal) ? invTanggal.slice(0, 4) : tahun;
    invoiceToko = {
      nomorInvoice:
        inv.nomorInvoice?.trim() ||
        tx.noNotaToko?.trim() ||
        `INV/${invYear}/${String(fallbackSeq).padStart(3, '0')}`,
      tanggalInvoice: invTanggal,
      jatuhTempo: inv.jatuhTempo || invTanggal,
      namaToko: inv.namaToko?.trim() || tx.rekananNama,
      alamatToko: inv.alamatToko?.trim() || tx.rekananAlamat || '-',
      teleponToko: inv.teleponToko?.trim() || tx.rekananTelepon || '',
      npwpToko:
        inv.npwpToko?.trim() ||
        (tx.rekananHasNpwp ? tx.rekananNpwp || '' : 'Non-PKP / Non-NPWP'),
      logoTokoDataUrl: inv.logoTokoDataUrl || undefined,
      namaPemilikSales:
        inv.namaPemilikSales?.trim() ||
        bast.namaPihakPertama?.trim() ||
        suratPenerimaan.namaPengirimToko?.trim() ||
        `Perwakilan ${tx.rekananNama}`,
      jabatanSales: inv.jabatanSales?.trim() || 'Pemilik / Bagian Penjualan',
      rekeningToko: inv.rekeningToko?.trim() || '',
      statusPembayaran: inv.statusPembayaran || 'LUNAS',
      ongkosKirim:
        typeof inv.ongkosKirim === 'number' && Number.isFinite(inv.ongkosKirim) && inv.ongkosKirim >= 0
          ? inv.ongkosKirim
          : 0,
      diskon:
        typeof inv.diskon === 'number' && Number.isFinite(inv.diskon) && inv.diskon >= 0
          ? inv.diskon
          : 0,
      catatanInvoice: inv.catatanInvoice || '',
    };
  }

  return {
    ...tx,
    jenisTransaksiLabel: tx.jenisTransaksiLabel?.trim() || undefined,
    lampiranNotaDataUrl: notaPrimary,
    lampiranNotaList: notaList,
    danaMasukInfo,
    pemesanan,
    suratPenerimaan,
    bast,
    invoiceToko,
  };
}

export function migrateLpjState(input: {
  settings?: Partial<SchoolSettings> | null;
  appCustomization?: Partial<AppCustomization> | null;
  rabCategories?: RabCategory[] | null;
  transactions?: TransactionRecord[] | null;
}): {
  settings: SchoolSettings;
  appCustomization: AppCustomization;
  rabCategories: RabCategory[];
  transactions: TransactionRecord[];
} {
  const settings = normalizeSchoolSettings(input.settings);
  const appCustomization = normalizeAppCustomization(input.appCustomization);
  const rabCategories = normalizeRabCategories(input.rabCategories);
  const rawTx = Array.isArray(input.transactions)
    ? input.transactions
    : INITIAL_TRANSACTIONS;
  const transactions = rawTx.map((tx) => normalizeTransactionRecord(tx, settings));

  return {
    settings,
    appCustomization,
    rabCategories,
    transactions,
  };
}
