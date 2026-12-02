export type TransactionDirection = 'PENERIMAAN' | 'PENGELUARAN';

export type TransactionCategoryType =
  | 'MATERIAL'
  | 'UPAH'
  | 'JASA_SEWA'
  | 'OPERASIONAL'
  | 'PENCAIRAN_DANA';

export type PaymentMethod = 'TUNAI' | 'TRANSFER_BANK';

export type TaxPriceMode = 'EXCLUDING_PPN' | 'INCLUDING_PPN';

export interface MaterialItem {
  id: string;
  namaBarang: string;
  spesifikasi: string;
  volume: number;
  satuan: string;
  hargaSatuan: number;
}

export interface UpahRecipient {
  id: string;
  nama: string;
  jabatan: string;
  jumlahHari: number;
  upahHarian: number;
  keterangan?: string;
}

export interface TaxConfig {
  priceMode: TaxPriceMode;
  ppnEnabled: boolean;
  ppnRate: number; // e.g. 11 or 12
  pph21Enabled: boolean;
  pph21Rate: number; // e.g. 2.5, 5, or 6
  pph22Enabled: boolean;
  pph22Rate: number; // e.g. 1.5 (NPWP) or 3 (Non-NPWP)
  pph23Enabled: boolean;
  pph23Rate: number; // e.g. 2 (NPWP) or 4 (Non-NPWP)
  statusSetor: 'BELUM_SETOR' | 'SUDAH_SETOR' | 'TIDAK_KENA_PAJAK';
  tanggalSetor?: string;
  ntpn?: string; // Nomor Transaksi Penerimaan Negara
}

export interface TaxBreakdown {
  subtotalItems: number;
  dpp: number;
  bruto: number;
  ppnAmount: number;
  pph21Amount: number;
  pph22Amount: number;
  pph23Amount: number;
  totalPajak: number;
  nettoDibayar: number;
}

export type UserRole = 'ADMIN' | 'BENDAHARA' | 'KEPALA_SEKOLAH' | 'KETUA';

export interface AuthUser {
  id: string;
  username: string;
  namaLengkap: string;
  nip: string;
  role: UserRole;
  isActive: boolean;
  workspaceId?: string;
  isOpenAccess?: boolean;
  createdAt?: string;
}

export type ApprovalStatus = 'MENUNGGU' | 'DISETUJUI' | 'REVISI';

export interface ApprovalRecord {
  status: ApprovalStatus;
  oleh?: string;
  nip?: string;
  tanggal?: string;
  catatan?: string;
}

export interface CustomFieldDef {
  id: string;
  key: string;
  label: string;
  type: 'text' | 'number' | 'date';
  placeholder?: string;
  required?: boolean;
  showInReceipt?: boolean;
}

export type LoginPortalTheme =
  | 'SLATE_TEAL'
  | 'NAVY_GOLD'
  | 'FOREST_BRONZE'
  | 'CHARCOAL_INDIGO';

export interface LoginPortalHighlight {
  id: string;
  title: string;
  description: string;
}

export interface LoginPortalConfig {
  themePreset: LoginPortalTheme;
  kickerText: string;
  headline: string;
  description: string;
  loginTitle: string;
  loginSubtitle: string;
  footerText: string;
  announcementTitle?: string;
  announcementText?: string;
  showSchoolLogo: boolean;
  showHighlights: boolean;
  showBackdropPhoto: boolean;
  heroImageDataUrl?: string;
  highlights: LoginPortalHighlight[];
}

export interface AppCustomization {
  appTitle: string;
  appSubtitle: string;
  footerCatatanCetak: string;
  menuLabels: Partial<Record<ActiveTab, string>>;
  hiddenMenusForNonAdmin: ActiveTab[];
  extraSatuan: string[];
  extraJabatanTukang: string[];
  extraJenisTransaksi?: string[];
  customFields: CustomFieldDef[];
  loginPortal?: LoginPortalConfig;
}

export interface GoodsReceiptPhoto {
  id: string;
  dataUrl: string;
  caption: string;
  takenAt?: string;
}

export type KondisiBarangStatus = 'BAIK_LENGKAP' | 'BAIK_CATATAN' | 'SEBAGIAN';

export interface GoodsOrderInfo {
  nomorPesanan?: string;
  tanggalPesanan?: string;
  batasWaktuKirim?: string;
  lokasiPengiriman?: string;
  syaratPembayaran?: string;
  namaPemesan?: string;
  nipPemesan?: string;
  jabatanPemesan?: string;
  catatanPesanan?: string;
}

export interface BastInfo {
  nomorBast?: string;
  tanggalBast?: string;
  dasarKontrak?: string;
  persentaseSelesai?: number;
  lokasiSerahTerima?: string;
  namaPihakPertama?: string;
  jabatanPihakPertama?: string;
  namaPihakKedua?: string;
  nipPihakKedua?: string;
  jabatanPihakKedua?: string;
  catatanBast?: string;
}

export interface GoodsReceiptInfo {
  nomorSurat?: string;
  tanggalTerima?: string;
  namaPenerima?: string;
  nipPenerima?: string;
  jabatanPenerima?: string;
  namaPengirimToko?: string;
  kondisiBarang?: KondisiBarangStatus;
  lokasiPenyerahan?: string;
  catatanPenerimaan?: string;
  fotoDokumentasi?: GoodsReceiptPhoto[];
}

export type DanaMasukType = 'PENGAMBILAN_BANK' | 'PENCAIRAN_TERMIN' | 'LAINNYA';

export interface DanaMasukInfo {
  jenisDanaMasuk?: DanaMasukType;
  namaBank?: string;
  nomorRekening?: string;
  nomorSlipCek?: string;
  namaPengambil?: string;
  nipPengambil?: string;
  sumberDana?: string;
  keteranganBank?: string;
}

export type InvoicePaymentStatus = 'LUNAS' | 'BELUM_LUNAS' | 'TERMIN';

export interface SupplierInvoiceInfo {
  nomorInvoice?: string;
  tanggalInvoice?: string;
  jatuhTempo?: string;
  namaToko?: string;
  alamatToko?: string;
  teleponToko?: string;
  npwpToko?: string;
  logoTokoDataUrl?: string;
  namaPemilikSales?: string;
  jabatanSales?: string;
  rekeningToko?: string;
  statusPembayaran?: InvoicePaymentStatus;
  ongkosKirim?: number;
  diskon?: number;
  catatanInvoice?: string;
}

export interface TransactionRecord {
  id: string;
  tanggal: string; // YYYY-MM-DD
  noBukti: string; // e.g. BKU-2026-01-001
  noKwitansi: string; // e.g. KWT/REVIT-SMKNK/2026/001
  direction: TransactionDirection;
  jenisBelanja: TransactionCategoryType;
  jenisTransaksiLabel?: string;
  rabCategoryId: string;
  rabSubItemId?: string;
  uraian: string;
  rekananNama: string;
  rekananAlamat: string;
  rekananTelepon?: string;
  rekananHasNpwp: boolean;
  rekananNpwp?: string;
  metodeBayar: PaymentMethod;
  noNotaToko?: string;
  lampiranNotaDataUrl?: string;
  lampiranNotaList?: GoodsReceiptPhoto[];
  danaMasukInfo?: DanaMasukInfo;
  pemesanan?: GoodsOrderInfo;
  suratPenerimaan?: GoodsReceiptInfo;
  bast?: BastInfo;
  invoiceToko?: SupplierInvoiceInfo;
  items: MaterialItem[];
  upahRecipients?: UpahRecipient[];
  taxConfig: TaxConfig;
  catatan?: string;
  customValues?: Record<string, string>;
  approvalKetua?: ApprovalRecord;
  approvalKepalaSekolah?: ApprovalRecord;
  createdAt: string;
}

export interface RabSubItem {
  id: string;
  kode: string;
  nama: string;
  paguAnggaran: number;
}

export interface RabCategory {
  id: string;
  kode: string;
  nama: string;
  paguAnggaran: number;
  subPekerjaan?: RabSubItem[];
}

export interface SchoolSettings {
  namaSekolah: string;
  npsn: string;
  instansiInduk: string;
  kabupatenKota: string;
  provinsi: string;
  alamatSekolah: string;
  teleponEmail: string;
  namaProgram: string;
  sumberDana: string;
  tahunAnggaran: string;
  nomorRekeningSekolah: string;
  namaBank: string;
  kepalaSekolahNama: string;
  kepalaSekolahNip: string;
  bendaharaNama: string;
  bendaharaNip: string;
  ppkNama: string;
  ppkNip: string;
  tempatTandaTangan: string;
  logoDinasDataUrl?: string;
  logoSekolahDataUrl?: string;
  defaultPpnRate: number;
  defaultPph21Rate: number;
  defaultPph22NpwpRate: number;
  defaultPph22NonNpwpRate: number;
  defaultPph23NpwpRate: number;
  defaultPph23NonNpwpRate: number;
}

export type ActiveTab =
  | 'dashboard'
  | 'transaksi'
  | 'bku'
  | 'laporan-harian'
  | 'laporan-mingguan'
  | 'laporan-bulanan'
  | 'kwitansi'
  | 'surat-penerimaan'
  | 'honor-tukang'
  | 'laporan-nota'
  | 'manajemen-akun'
  | 'editor-aplikasi'
  | 'pengaturan';
