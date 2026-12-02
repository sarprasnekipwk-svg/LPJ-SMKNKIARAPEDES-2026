import type {
  AppCustomization,
  LoginPortalConfig,
  RabCategory,
  SchoolSettings,
  TransactionRecord,
} from '../types/lpj.ts';

export const DEFAULT_LOGIN_PORTAL: LoginPortalConfig = {
  themePreset: 'SLATE_TEAL',
  kickerText: 'Portal Keuangan & Pengadaan Resmi',
  headline: 'SIM-LPJ Revitalisasi SMK Negeri Kiarapedes',
  description:
    'Sistem pelaporan keuangan resmi SMK Negeri Kiarapedes: pembukuan BKU, perhitungan pajak otomatis (PPN, PPh 21, 22, 23), daftar honor tukang, form pemesanan, BAPB, BAST, invoice suplayer, serta kwitansi siap cetak TA 2026.',
  loginTitle: 'Masuk Akun Terdaftar',
  loginSubtitle:
    'Pilih peran pengelola Anda lalu masukkan username dan kata sandi resmi yang didaftarkan Admin.',
  footerText: 'SMK Negeri Kiarapedes · Kabupaten Purwakarta · Tahun Anggaran 2026',
  announcementTitle: '',
  announcementText: '',
  showSchoolLogo: true,
  showHighlights: true,
  showBackdropPhoto: true,
  heroImageDataUrl: '',
  highlights: [
    {
      id: 'hl-1',
      title: 'Pembukuan BKU & Pajak Terintegrasi',
      description:
        'Setiap penerimaan bank dan pengeluaran langsung tercatat ke Buku Kas Umum, laporan mingguan/bulanan, serta rekap PPN & PPh.',
    },
    {
      id: 'hl-2',
      title: 'Dokumen Pengadaan Lengkap Siap Cetak A4',
      description:
        'Surat Pemesanan, BAPB beserta foto dokumentasi, BAST, Invoice Suplayer, dan Kwitansi otomatis tersusun rapi dan berurutan.',
    },
    {
      id: 'hl-3',
      title: 'Akses Multi-Peran & Sinkron Real-Time',
      description:
        'Perubahan oleh Admin, Bendahara, Ketua PPK, dan Kepala Sekolah langsung tersinkron ke seluruh perangkat tim.',
    },
  ],
};

export const DEFAULT_APP_CUSTOMIZATION: AppCustomization = {
  appTitle: 'SIM-LPJ Revitalisasi SMKN Kiarapedes',
  appSubtitle:
    'Portal pelaporan keuangan, perhitungan pajak real-time (PPN, PPh 21, 22, 23), buku kas harian & bulanan, daftar honor tukang, surat penerimaan barang & dokumentasi, serta kwitansi dan nota siap cetak Tahun Anggaran 2026.',
  footerCatatanCetak: '',
  menuLabels: {},
  hiddenMenusForNonAdmin: [],
  extraSatuan: [],
  extraJabatanTukang: [],
  extraJenisTransaksi: [],
  customFields: [],
  loginPortal: DEFAULT_LOGIN_PORTAL,
};

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  namaSekolah: 'SMK NEGERI KIARAPEDES',
  npsn: '20229754',
  instansiInduk: 'PEMERINTAH DAERAH PROVINSI JAWA BARAT — DINAS PENDIDIKAN',
  kabupatenKota: 'Kabupaten Purwakarta',
  provinsi: 'Jawa Barat',
  alamatSekolah: 'Jl. Raya Kiarapedes Km. 05, Kec. Kiarapedes, Kab. Purwakarta 41175',
  teleponEmail: 'Telp. (0264) 8221045 · Email: smknkiarapedes@gmail.com',
  namaProgram: 'Bantuan Pemerintah Program Revitalisasi SMK Tahun 2026',
  sumberDana: 'APBN / Kemendikdasmen Tahun Anggaran 2026',
  tahunAnggaran: '2026',
  nomorRekeningSekolah: '0098-01-002341-30-8',
  namaBank: 'Bank BJB Cabang Purwakarta',
  kepalaSekolahNama: 'Drs. H. Ahmad Hidayat, M.Pd.',
  kepalaSekolahNip: '19690412 199512 1 003',
  bendaharaNama: 'Rina Marlina, S.E.',
  bendaharaNip: '19840718 201001 2 014',
  ppkNama: 'Dedi Kurniawan, S.T., M.T.',
  ppkNip: '19791103 200604 1 008',
  tempatTandaTangan: 'Kiarapedes',
  defaultPpnRate: 11,
  defaultPph21Rate: 5,
  defaultPph22NpwpRate: 1.5,
  defaultPph22NonNpwpRate: 3,
  defaultPph23NpwpRate: 2,
  defaultPph23NonNpwpRate: 4,
};

export const DEFAULT_RAB_CATEGORIES: RabCategory[] = [
  {
    id: 'rab-01',
    kode: 'A.1',
    nama: 'Renovasi RPS (Ruang Praktik Siswa)',
    paguAnggaran: 250_000_000,
    subPekerjaan: [
      { id: 'sub-01-1', kode: 'A.1.1', nama: 'Pekerjaan Persiapan, Pembongkaran & Pembersihan RPS', paguAnggaran: 25_000_000 },
      { id: 'sub-01-2', kode: 'A.1.2', nama: 'Pekerjaan Struktur, Dinding & Plesteran Ruang Praktik', paguAnggaran: 110_000_000 },
      { id: 'sub-01-3', kode: 'A.1.3', nama: 'Pemasangan Lantai Keramik / Epoxy & Kusen Pintu Jendela', paguAnggaran: 70_000_000 },
      { id: 'sub-01-4', kode: 'A.1.4', nama: 'Instalasi Kelistrikan Khusus & Penerangan Bengkel RPS', paguAnggaran: 45_000_000 },
    ],
  },
  {
    id: 'rab-02',
    kode: 'A.2',
    nama: 'Renovasi Ruang Kelas & Bengkel',
    paguAnggaran: 200_000_000,
    subPekerjaan: [
      { id: 'sub-02-1', kode: 'A.2.1', nama: 'Perbaikan Dinding, Partisi & Kusen Ruang Kelas', paguAnggaran: 90_000_000 },
      { id: 'sub-02-2', kode: 'A.2.2', nama: 'Penggantian Keramik Lantai & Plafon Ruang Belajar', paguAnggaran: 75_000_000 },
      { id: 'sub-02-3', kode: 'A.2.3', nama: 'Perbaikan Pintu, Jendela & Kaca Ruang Bengkel', paguAnggaran: 35_000_000 },
    ],
  },
  {
    id: 'rab-03',
    kode: 'A.3',
    nama: 'Pengecatan Gedung & Ruang Belajar',
    paguAnggaran: 85_000_000,
    subPekerjaan: [
      { id: 'sub-03-1', kode: 'A.3.1', nama: 'Pengecatan Dinding Interior Ruang Kelas & RPS', paguAnggaran: 35_000_000 },
      { id: 'sub-03-2', kode: 'A.3.2', nama: 'Pengecatan Dinding Eksterior / Fasad Gedung Sekolah', paguAnggaran: 30_000_000 },
      { id: 'sub-03-3', kode: 'A.3.3', nama: 'Pengecatan Kusen, Pintu, Plafon & Pagar Sekolah', paguAnggaran: 20_000_000 },
    ],
  },
  {
    id: 'rab-04',
    kode: 'A.4',
    nama: 'Pemeliharaan Lingkungan & Halaman Sekolah',
    paguAnggaran: 75_000_000,
    subPekerjaan: [
      { id: 'sub-04-1', kode: 'A.4.1', nama: 'Perbaikan Paving Block, Jalan & Selasar Halaman', paguAnggaran: 35_000_000 },
      { id: 'sub-04-2', kode: 'A.4.2', nama: 'Pembersihan & Normalisasi Saluran Air / Drainase', paguAnggaran: 20_000_000 },
      { id: 'sub-04-3', kode: 'A.4.3', nama: 'Penataan Taman, Penghijauan & Kebersihan Lingkungan', paguAnggaran: 20_000_000 },
    ],
  },
  {
    id: 'rab-05',
    kode: 'A.5',
    nama: 'Perbaikan Atap, Plafon & Lantai',
    paguAnggaran: 145_000_000,
    subPekerjaan: [
      { id: 'sub-05-1', kode: 'A.5.1', nama: 'Penggantian Rangka Baja Ringan & Penutup Atap', paguAnggaran: 80_000_000 },
      { id: 'sub-05-2', kode: 'A.5.2', nama: 'Pemasangan Rangka & Penutup Plafon Gypsum / PVC', paguAnggaran: 40_000_000 },
      { id: 'sub-05-3', kode: 'A.5.3', nama: 'Perbaikan Talang Air & Lisplang Atap', paguAnggaran: 25_000_000 },
    ],
  },
  {
    id: 'rab-06',
    kode: 'A.6',
    nama: 'Pekerjaan Mekanikal, Elektrikal & Sanitasi',
    paguAnggaran: 95_000_000,
    subPekerjaan: [
      { id: 'sub-06-1', kode: 'A.6.1', nama: 'Instalasi Listrik, Panel MCB & Titik Lampu LED', paguAnggaran: 40_000_000 },
      { id: 'sub-06-2', kode: 'A.6.2', nama: 'Perbaikan Jaringan Air Bersih, Pompa & Toren', paguAnggaran: 30_000_000 },
      { id: 'sub-06-3', kode: 'A.6.3', nama: 'Rehabilitasi Toilet / WC Siswa & Guru', paguAnggaran: 25_000_000 },
    ],
  },
  {
    id: 'rab-07',
    kode: 'B.1',
    nama: 'Upah Tenaga Kerja & Tukang Konstruksi',
    paguAnggaran: 120_000_000,
    subPekerjaan: [
      { id: 'sub-07-1', kode: 'B.1.1', nama: 'Upah Kepala Tukang & Tukang Bangunan / Batu', paguAnggaran: 65_000_000 },
      { id: 'sub-07-2', kode: 'B.1.2', nama: 'Upah Tukang Cat, Listrik, Baja Ringan & Plafon', paguAnggaran: 35_000_000 },
      { id: 'sub-07-3', kode: 'B.1.3', nama: 'Upah Pekerja / Laden & Pembersihan Proyek', paguAnggaran: 20_000_000 },
    ],
  },
  {
    id: 'rab-08',
    kode: 'B.2',
    nama: 'Sewa Peralatan Kerja & Jasa Teknis',
    paguAnggaran: 15_000_000,
    subPekerjaan: [
      { id: 'sub-08-1', kode: 'B.2.1', nama: 'Sewa Scaffolding / Perancah & Molen Beton', paguAnggaran: 10_000_000 },
      { id: 'sub-08-2', kode: 'B.2.2', nama: 'Jasa Perencanaan, Pengukuran & Pengawasan Teknis', paguAnggaran: 5_000_000 },
    ],
  },
  {
    id: 'rab-09',
    kode: 'C.1',
    nama: 'Administrasi, ATK & Pelaporan LPJ',
    paguAnggaran: 15_000_000,
    subPekerjaan: [
      { id: 'sub-09-1', kode: 'C.1.1', nama: 'Belanja ATK, Penggandaan Dokumen & Materai', paguAnggaran: 8_000_000 },
      { id: 'sub-09-2', kode: 'C.1.2', nama: 'Dokumentasi, Penjilidan & Penyusunan Berkas LPJ', paguAnggaran: 7_000_000 },
    ],
  },
];

export const INITIAL_TRANSACTIONS: TransactionRecord[] = [];
