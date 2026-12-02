import React, { useState, useMemo, useRef } from 'react';
import { Plus, Trash2, X, Calculator, CheckCircle2, AlertCircle, Upload, Users, Camera, PackageCheck, ClipboardList, FileSignature, FileImage, Landmark, RefreshCw, Edit3, Building2 } from 'lucide-react';
import {
  AppCustomization,
  BastInfo,
  DanaMasukInfo,
  DanaMasukType,
  GoodsOrderInfo,
  GoodsReceiptPhoto,
  InvoicePaymentStatus,
  KondisiBarangStatus,
  MaterialItem,
  PaymentMethod,
  RabCategory,
  SchoolSettings,
  SupplierInvoiceInfo,
  TaxConfig,
  TaxPriceMode,
  TransactionCategoryType,
  TransactionDirection,
  TransactionRecord,
  UpahRecipient,
} from '../types/lpj';
import { compressImageToDataUrl, computeTransactionTax, formatRupiah, getTransactionNotaPhotos } from '../utils/formatters';
import { generateNextDocumentNumbers } from '../utils/numbering';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (tx: TransactionRecord) => void;
  editingTx: TransactionRecord | null;
  defaultJenisBelanja?: TransactionCategoryType;
  rabCategories: RabCategory[];
  settings: SchoolSettings;
  appCustomization?: AppCustomization;
  existingTransactions: TransactionRecord[];
}

const SATUAN_OPTIONS = [
  'Sak',
  'Batang',
  'm³',
  'm²',
  'm¹',
  'Kg',
  'Dus',
  'Unit',
  'Set',
  'Buah',
  'Lembar',
  'Kaleng',
  'Liter',
  'Roll',
  'HOK',
  'Hari',
  'Rim',
  'Bungkus',
  'Paket',
  'Termin',
];

const DEFAULT_JABATAN_TUKANG = [
  'Kepala Tukang',
  'Tukang Batu',
  'Tukang Besi',
  'Tukang Kayu',
  'Tukang Baja Ringan',
  'Tukang Listrik / ME',
  'Tukang Cat',
  'Pekerja / Laden',
];

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  onClose,
  onSave,
  editingTx,
  defaultJenisBelanja = 'MATERIAL',
  rabCategories,
  settings,
  appCustomization,
  existingTransactions,
}) => {
  const satuanOptions = useMemo(
    () => Array.from(new Set([...SATUAN_OPTIONS, ...(appCustomization?.extraSatuan || [])])),
    [appCustomization]
  );
  const jabatanOptions = useMemo(
    () =>
      Array.from(
        new Set([...DEFAULT_JABATAN_TUKANG, ...(appCustomization?.extraJabatanTukang || [])])
      ),
    [appCustomization]
  );
  const customJenisSuggestions = useMemo(() => {
    const fromCustom = appCustomization?.extraJenisTransaksi || [];
    const fromExisting = existingTransactions
      .map((t) => t.jenisTransaksiLabel?.trim() || '')
      .filter(Boolean);
    return Array.from(new Set([...fromCustom, ...fromExisting]));
  }, [appCustomization, existingTransactions]);
  const customFields = appCustomization?.customFields || [];
  const todayStr = new Date().toISOString().slice(0, 10);

  const initialJenis = editingTx?.jenisBelanja || defaultJenisBelanja;
  const initialDirection: TransactionDirection =
    editingTx?.direction || (initialJenis === 'PENCAIRAN_DANA' ? 'PENERIMAAN' : 'PENGELUARAN');
  const initialTanggal = editingTx?.tanggal || todayStr;
  const initialDocNums = generateNextDocumentNumbers(
    existingTransactions,
    settings,
    initialTanggal,
    initialDirection,
    initialJenis,
    editingTx?.id
  );
  const numbersEditedManuallyRef = useRef<boolean>(Boolean(editingTx));

  const [direction, setDirection] = useState<TransactionDirection>(initialDirection);
  const [tanggal, setTanggal] = useState(initialTanggal);
  const [noBukti, setNoBukti] = useState(editingTx?.noBukti || initialDocNums.noBukti);
  const [noKwitansi, setNoKwitansi] = useState(
    editingTx?.noKwitansi || initialDocNums.noKwitansi
  );
  const [jenisBelanja, setJenisBelanja] = useState<TransactionCategoryType>(initialJenis);
  const [isCustomJenis, setIsCustomJenis] = useState<boolean>(
    Boolean(editingTx?.jenisTransaksiLabel?.trim())
  );
  const [customJenisLabel, setCustomJenisLabel] = useState<string>(
    editingTx?.jenisTransaksiLabel || ''
  );
  const [rabCategoryId, setRabCategoryId] = useState(
    editingTx?.rabCategoryId ||
      (initialJenis === 'UPAH'
        ? rabCategories.find((c) => c.kode.startsWith('B.1'))?.id || rabCategories[0]?.id || 'rab-01'
        : rabCategories[0]?.id || 'rab-01')
  );
  const [rabSubItemId, setRabSubItemId] = useState(editingTx?.rabSubItemId || '');
  const selectedRabCategory = useMemo(
    () => rabCategories.find((c) => c.id === rabCategoryId),
    [rabCategories, rabCategoryId]
  );
  const availableSubPekerjaan = selectedRabCategory?.subPekerjaan || [];
  const [uraian, setUraian] = useState(
    editingTx?.uraian ||
      (initialJenis === 'PENCAIRAN_DANA'
        ? `Pengambilan dana tunai di ${settings.namaBank}`
        : '')
  );
  const [rekananNama, setRekananNama] = useState(
    editingTx?.rekananNama ||
      (initialJenis === 'PENCAIRAN_DANA' ? settings.namaBank : '')
  );
  const [rekananAlamat, setRekananAlamat] = useState(editingTx?.rekananAlamat || '');
  const [rekananTelepon, setRekananTelepon] = useState(editingTx?.rekananTelepon || '');
  const [rekananHasNpwp, setRekananHasNpwp] = useState<boolean>(
    editingTx?.rekananHasNpwp ?? true
  );
  const [rekananNpwp, setRekananNpwp] = useState(editingTx?.rekananNpwp || '');
  const [metodeBayar, setMetodeBayar] = useState<PaymentMethod>(
    editingTx?.metodeBayar ||
      (initialJenis === 'PENCAIRAN_DANA' ? 'TUNAI' : 'TRANSFER_BANK')
  );
  const [noNotaToko, setNoNotaToko] = useState(editingTx?.noNotaToko || '');
  const [notaFotos, setNotaFotos] = useState<GoodsReceiptPhoto[]>(() =>
    editingTx ? getTransactionNotaPhotos(editingTx) : []
  );
  const [catatan, setCatatan] = useState(editingTx?.catatan || '');
  const [customValues, setCustomValues] = useState<Record<string, string>>(
    editingTx?.customValues || {}
  );

  // Detail Dana Masuk / Pengambilan Bank (khusus PENERIMAAN)
  const initDm = editingTx?.danaMasukInfo;
  const [dmJenis, setDmJenis] = useState<DanaMasukType>(
    initDm?.jenisDanaMasuk ||
      (editingTx?.metodeBayar === 'TRANSFER_BANK' ? 'PENCAIRAN_TERMIN' : 'PENGAMBILAN_BANK')
  );
  const [dmNamaBank, setDmNamaBank] = useState(initDm?.namaBank || settings.namaBank);
  const [dmNomorRekening, setDmNomorRekening] = useState(
    initDm?.nomorRekening || settings.nomorRekeningSekolah
  );
  const [dmNomorSlip, setDmNomorSlip] = useState(
    initDm?.nomorSlipCek || editingTx?.noNotaToko || ''
  );
  const [dmNamaPengambil, setDmNamaPengambil] = useState(
    initDm?.namaPengambil || settings.bendaharaNama
  );
  const [dmNipPengambil, setDmNipPengambil] = useState(
    initDm?.nipPengambil || settings.bendaharaNip
  );
  const [dmSumberDana, setDmSumberDana] = useState(
    initDm?.sumberDana || settings.sumberDana
  );
  const [dmKeteranganBank, setDmKeteranganBank] = useState(
    initDm?.keteranganBank || ''
  );
  const [showMultiRowDanaMasuk, setShowMultiRowDanaMasuk] = useState(
    Boolean(editingTx?.direction === 'PENERIMAAN' && editingTx.items.length > 1)
  );

  // Dokumen Pengadaan Tab inside Modal (Pemesanan SP, BAPB & Foto, BAST, Invoice Suplayer, Foto Nota)
  const [docFormTab, setDocFormTab] = useState<'PESANAN' | 'BAPB' | 'BAST' | 'INVOICE' | 'NOTA'>('PESANAN');

  // Form Pemesanan Barang / Jasa (SP / PO)
  const initOrder = editingTx?.pemesanan;
  const [spNomor, setSpNomor] = useState(
    initOrder?.nomorPesanan || initialDocNums.spNomor
  );
  const [spTanggal, setSpTanggal] = useState(
    initOrder?.tanggalPesanan || editingTx?.tanggal || todayStr
  );
  const [spBatasKirim, setSpBatasKirim] = useState(
    initOrder?.batasWaktuKirim || editingTx?.tanggal || todayStr
  );
  const [spLokasi, setSpLokasi] = useState(
    initOrder?.lokasiPengiriman || `${settings.namaSekolah}, ${settings.alamatSekolah}`
  );
  const [spSyaratBayar, setSpSyaratBayar] = useState(
    initOrder?.syaratPembayaran ||
      'Pembayaran dilakukan setelah barang/jasa diterima lengkap 100% dan dinyatakan baik dalam BAPB/BAST.'
  );
  const [spPemesanNama, setSpPemesanNama] = useState(
    initOrder?.namaPemesan || settings.ppkNama
  );
  const [spPemesanNip, setSpPemesanNip] = useState(
    initOrder?.nipPemesan || settings.ppkNip
  );
  const [spPemesanJabatan, setSpPemesanJabatan] = useState(
    initOrder?.jabatanPemesan || 'Ketua Pelaksana / PPK Revitalisasi'
  );
  const [spCatatan, setSpCatatan] = useState(initOrder?.catatanPesanan || '');

  // Surat Penerimaan Barang (BAPB) & Foto Dokumentasi
  const initSp = editingTx?.suratPenerimaan;
  const [bapbNomor, setBapbNomor] = useState(
    initSp?.nomorSurat || initialDocNums.bapbNomor
  );
  const [bapbTanggal, setBapbTanggal] = useState(
    initSp?.tanggalTerima || editingTx?.tanggal || todayStr
  );
  const [bapbLokasi, setBapbLokasi] = useState(
    initSp?.lokasiPenyerahan || `Gudang Material / Lokasi Proyek ${settings.namaSekolah}`
  );
  const [bapbPenerimaNama, setBapbPenerimaNama] = useState(
    initSp?.namaPenerima || settings.ppkNama
  );
  const [bapbPenerimaNip, setBapbPenerimaNip] = useState(
    initSp?.nipPenerima || settings.ppkNip
  );
  const [bapbPenerimaJabatan, setBapbPenerimaJabatan] = useState(
    initSp?.jabatanPenerima || 'Tim Pemeriksa & Penerima Barang'
  );
  const [bapbPengirim, setBapbPengirim] = useState(initSp?.namaPengirimToko || '');
  const [bapbKondisi, setBapbKondisi] = useState<KondisiBarangStatus>(
    initSp?.kondisiBarang || 'BAIK_LENGKAP'
  );
  const [bapbCatatan, setBapbCatatan] = useState(initSp?.catatanPenerimaan || '');
  const [fotoDokumentasi, setFotoDokumentasi] = useState<GoodsReceiptPhoto[]>(
    initSp?.fotoDokumentasi || []
  );

  // Berita Acara Serah Terima (BAST)
  const initBast = editingTx?.bast;
  const [bastNomor, setBastNomor] = useState(
    initBast?.nomorBast || initialDocNums.bastNomor
  );
  const [bastTanggal, setBastTanggal] = useState(
    initBast?.tanggalBast || editingTx?.tanggal || todayStr
  );
  const [bastDasarKontrak, setBastDasarKontrak] = useState(
    initBast?.dasarKontrak || ''
  );
  const [bastPersentase, setBastPersentase] = useState<number>(
    initBast?.persentaseSelesai ?? 100
  );
  const [bastLokasi, setBastLokasi] = useState(
    initBast?.lokasiSerahTerima || `${settings.namaSekolah}, ${settings.kabupatenKota}`
  );
  const [bastPihak1Nama, setBastPihak1Nama] = useState(
    initBast?.namaPihakPertama || ''
  );
  const [bastPihak1Jabatan, setBastPihak1Jabatan] = useState(
    initBast?.jabatanPihakPertama || 'Pimpinan / Perwakilan Penyedia Barang & Jasa'
  );
  const [bastPihak2Nama, setBastPihak2Nama] = useState(
    initBast?.namaPihakKedua || settings.ppkNama
  );
  const [bastPihak2Nip, setBastPihak2Nip] = useState(
    initBast?.nipPihakKedua || settings.ppkNip
  );
  const [bastPihak2Jabatan, setBastPihak2Jabatan] = useState(
    initBast?.jabatanPihakKedua || 'Ketua Pelaksana / Pejabat Pembuat Komitmen (PPK)'
  );
  const [bastCatatan, setBastCatatan] = useState(initBast?.catatanBast || '');

  // Invoice Suplayer / Toko Bangunan
  const initInv = editingTx?.invoiceToko;
  const [invNomor, setInvNomor] = useState(
    initInv?.nomorInvoice || editingTx?.noNotaToko || ''
  );
  const [invTanggal, setInvTanggal] = useState(
    initInv?.tanggalInvoice || editingTx?.tanggal || todayStr
  );
  const [invJatuhTempo, setInvJatuhTempo] = useState(
    initInv?.jatuhTempo || editingTx?.tanggal || todayStr
  );
  const [invNamaToko, setInvNamaToko] = useState(
    initInv?.namaToko || editingTx?.rekananNama || ''
  );
  const [invAlamatToko, setInvAlamatToko] = useState(
    initInv?.alamatToko || editingTx?.rekananAlamat || ''
  );
  const [invTeleponToko, setInvTeleponToko] = useState(
    initInv?.teleponToko || editingTx?.rekananTelepon || ''
  );
  const [invNpwpToko, setInvNpwpToko] = useState(
    initInv?.npwpToko || editingTx?.rekananNpwp || ''
  );
  const [invNamaSales, setInvNamaSales] = useState(
    initInv?.namaPemilikSales || ''
  );
  const [invJabatanSales, setInvJabatanSales] = useState(
    initInv?.jabatanSales || 'Pemilik / Bagian Penjualan'
  );
  const [invRekeningToko, setInvRekeningToko] = useState(
    initInv?.rekeningToko || ''
  );
  const [invStatusBayar, setInvStatusBayar] = useState<InvoicePaymentStatus>(
    initInv?.statusPembayaran || 'LUNAS'
  );
  const [invDiskon, setInvDiskon] = useState<number>(initInv?.diskon ?? 0);
  const [invOngkir, setInvOngkir] = useState<number>(initInv?.ongkosKirim ?? 0);
  const [invCatatan, setInvCatatan] = useState(initInv?.catatanInvoice || '');
  const [invLogoTokoDataUrl, setInvLogoTokoDataUrl] = useState(initInv?.logoTokoDataUrl || '');

  const [items, setItems] = useState<MaterialItem[]>(
    editingTx?.items && editingTx.items.length > 0
      ? editingTx.items
      : [
          {
            id: `item-${Date.now()}`,
            namaBarang:
              initialJenis === 'PENCAIRAN_DANA'
                ? `Pengambilan Dana di ${settings.namaBank}`
                : '',
            spesifikasi:
              initialJenis === 'PENCAIRAN_DANA' ? `Rek. ${settings.nomorRekeningSekolah}` : '',
            volume: 1,
            satuan: initialJenis === 'PENCAIRAN_DANA' ? 'Termin' : 'Sak',
            hargaSatuan: 0,
          },
        ]
  );

  const [upahRecipients, setUpahRecipients] = useState<UpahRecipient[]>(
    editingTx?.upahRecipients && editingTx.upahRecipients.length > 0
      ? editingTx.upahRecipients
      : [
          {
            id: `w-${Date.now()}`,
            nama: '',
            jabatan: 'Tukang Batu',
            jumlahHari: 6,
            upahHarian: 145_000,
            keterangan: '',
          },
        ]
  );

  const [taxConfig, setTaxConfig] = useState<TaxConfig>(
    editingTx?.taxConfig || {
      priceMode: initialJenis === 'UPAH' ? 'EXCLUDING_PPN' : 'INCLUDING_PPN',
      ppnEnabled: initialJenis === 'MATERIAL' || initialJenis === 'JASA_SEWA',
      ppnRate: settings.defaultPpnRate,
      pph21Enabled: initialJenis === 'UPAH',
      pph21Rate: settings.defaultPph21Rate,
      pph22Enabled: initialJenis === 'MATERIAL',
      pph22Rate: settings.defaultPph22NpwpRate,
      pph23Enabled: initialJenis === 'JASA_SEWA',
      pph23Rate: settings.defaultPph23NpwpRate,
      statusSetor: 'BELUM_SETOR',
      tanggalSetor: '',
      ntpn: '',
    }
  );

  const [formError, setFormError] = useState('');

  const breakdown = useMemo(
    () => computeTransactionTax(items, taxConfig, direction === 'PENERIMAAN'),
    [items, taxConfig, direction]
  );

  if (!isOpen) return null;

  const applyAutoNumbers = (
    targetTanggal: string,
    targetDir: TransactionDirection,
    targetJenis: TransactionCategoryType,
    force = false
  ) => {
    if (!force && numbersEditedManuallyRef.current) return;
    const nums = generateNextDocumentNumbers(
      existingTransactions,
      settings,
      targetTanggal,
      targetDir,
      targetJenis,
      editingTx?.id
    );
    setNoBukti(nums.noBukti);
    setNoKwitansi(nums.noKwitansi);
    setSpNomor(nums.spNomor);
    setBapbNomor(nums.bapbNomor);
    setBastNomor(nums.bastNomor);
    if (force) {
      numbersEditedManuallyRef.current = false;
    }
  };

  const handleTanggalChange = (nextDate: string) => {
    setTanggal(nextDate);
    applyAutoNumbers(nextDate, direction, jenisBelanja);
  };

  const handleJenisChange = (newJenis: TransactionCategoryType) => {
    setJenisBelanja(newJenis);
    const nextDir: TransactionDirection =
      newJenis === 'PENCAIRAN_DANA' ? 'PENERIMAAN' : 'PENGELUARAN';
    applyAutoNumbers(tanggal, nextDir, newJenis);
    if (newJenis === 'PENCAIRAN_DANA') {
      setDirection('PENERIMAAN');
      if (dmJenis === 'PENGAMBILAN_BANK') {
        setMetodeBayar('TUNAI');
        if (!rekananNama.trim()) setRekananNama(dmNamaBank || settings.namaBank);
        if (!uraian.trim()) setUraian(`Pengambilan dana tunai di ${dmNamaBank || settings.namaBank}`);
      } else {
        setMetodeBayar('TRANSFER_BANK');
        if (!rekananNama.trim()) setRekananNama(dmSumberDana || settings.sumberDana);
      }
      setItems((prev) =>
        prev.length === 1 && !prev[0].namaBarang.trim()
          ? [
              {
                ...prev[0],
                namaBarang:
                  dmJenis === 'PENGAMBILAN_BANK'
                    ? `Pengambilan Dana Tunai di ${dmNamaBank || settings.namaBank}`
                    : 'Pencairan Dana Bantuan Revitalisasi SMK 2026',
                spesifikasi: `Rek. ${dmNomorRekening || settings.nomorRekeningSekolah}`,
                volume: 1,
                satuan: 'Termin',
              },
            ]
          : prev
      );
      setTaxConfig((prev) => ({
        ...prev,
        ppnEnabled: false,
        pph21Enabled: false,
        pph22Enabled: false,
        pph23Enabled: false,
        statusSetor: 'TIDAK_KENA_PAJAK',
      }));
      return;
    }

    setDirection('PENGELUARAN');
    if (newJenis === 'MATERIAL') {
      setTaxConfig((prev) => ({
        ...prev,
        ppnEnabled: true,
        pph21Enabled: false,
        pph22Enabled: true,
        pph22Rate: rekananHasNpwp ? settings.defaultPph22NpwpRate : settings.defaultPph22NonNpwpRate,
        pph23Enabled: false,
        statusSetor: 'BELUM_SETOR',
      }));
    } else if (newJenis === 'UPAH') {
      setTaxConfig((prev) => ({
        ...prev,
        priceMode: 'EXCLUDING_PPN',
        ppnEnabled: false,
        pph21Enabled: true,
        pph21Rate: settings.defaultPph21Rate,
        pph22Enabled: false,
        pph23Enabled: false,
        statusSetor: 'BELUM_SETOR',
      }));
    } else if (newJenis === 'JASA_SEWA') {
      setTaxConfig((prev) => ({
        ...prev,
        ppnEnabled: true,
        pph21Enabled: false,
        pph22Enabled: false,
        pph23Enabled: true,
        pph23Rate: rekananHasNpwp ? settings.defaultPph23NpwpRate : settings.defaultPph23NonNpwpRate,
        statusSetor: 'BELUM_SETOR',
      }));
    } else {
      setTaxConfig((prev) => ({
        ...prev,
        ppnEnabled: false,
        pph21Enabled: false,
        pph22Enabled: false,
        pph23Enabled: false,
        statusSetor: 'TIDAK_KENA_PAJAK',
      }));
    }
  };

  const handleNpwpToggle = (hasNpwp: boolean) => {
    setRekananHasNpwp(hasNpwp);
    setTaxConfig((prev) => ({
      ...prev,
      pph22Rate: hasNpwp ? settings.defaultPph22NpwpRate : settings.defaultPph22NonNpwpRate,
      pph23Rate: hasNpwp ? settings.defaultPph23NpwpRate : settings.defaultPph23NonNpwpRate,
    }));
  };

  const addItemRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        namaBarang: '',
        spesifikasi: '',
        volume: 1,
        satuan: jenisBelanja === 'UPAH' ? 'HOK' : 'Sak',
        hargaSatuan: 0,
      },
    ]);
  };

  const updateItem = (id: string, field: keyof MaterialItem, value: string | number) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, [field]: value } : it))
    );
  };

  const removeItemRow = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const addWorkerRow = () => {
    setUpahRecipients((prev) => [
      ...prev,
      {
        id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        nama: '',
        jabatan: 'Tukang Batu',
        jumlahHari: 6,
        upahHarian: 145_000,
        keterangan: '',
      },
    ]);
  };

  const updateWorker = (id: string, field: keyof UpahRecipient, value: string | number) => {
    setUpahRecipients((prev) =>
      prev.map((w) => (w.id === id ? { ...w, [field]: value } : w))
    );
  };

  const removeWorkerRow = (id: string) => {
    if (upahRecipients.length <= 1) return;
    setUpahRecipients((prev) => prev.filter((w) => w.id !== id));
  };

  const syncWorkersToItems = () => {
    const validWorkers = upahRecipients.filter((w) => w.nama.trim() !== '' && w.jumlahHari > 0);
    if (validWorkers.length === 0) return;
    const grouped: Record<string, { jabatan: string; upahHarian: number; totalHok: number; count: number }> = {};
    validWorkers.forEach((w) => {
      const key = `${w.jabatan}__${w.upahHarian}`;
      if (!grouped[key]) {
        grouped[key] = { jabatan: w.jabatan, upahHarian: w.upahHarian, totalHok: 0, count: 0 };
      }
      grouped[key].totalHok += Number(w.jumlahHari) || 0;
      grouped[key].count += 1;
    });
    const newItems: MaterialItem[] = Object.values(grouped).map((g, i) => ({
      id: `item-sync-${Date.now()}-${i}`,
      namaBarang: `Upah ${g.jabatan}`,
      spesifikasi: `${g.count} orang (${g.totalHok} HOK)`,
      volume: g.totalHok,
      satuan: 'HOK',
      hargaSatuan: g.upahHarian,
    }));
    setItems(newItems);
  };

  const handleNotaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remainingSlots = 6 - notaFotos.length;
    if (remainingSlots <= 0) {
      setFormError('Maksimal 6 lampiran foto nota per transaksi.');
      return;
    }
    const picked = files.slice(0, remainingSlots);
    try {
      const uploaded: GoodsReceiptPhoto[] = [];
      for (let i = 0; i < picked.length; i++) {
        const file = picked[i];
        const dataUrl = await compressImageToDataUrl(file, 1000, false);
        const pageNum = notaFotos.length + i + 1;
        uploaded.push({
          id: `nota-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          dataUrl,
          caption: `Nota / Faktur ${noNotaToko || noKwitansi} — Hal. ${pageNum} (${rekananNama || 'Toko'})`,
          takenAt: tanggal,
        });
      }
      setNotaFotos((prev) => [...prev, ...uploaded]);
      setFormError('');
    } catch {
      setFormError('Gagal membaca berkas gambar nota. Gunakan format JPG/PNG/WebP.');
    }
    e.target.value = '';
  };

  const updateNotaCaption = (id: string, caption: string) => {
    setNotaFotos((prev) => prev.map((ph) => (ph.id === id ? { ...ph, caption } : ph)));
  };

  const removeNotaPhoto = (id: string) => {
    setNotaFotos((prev) => prev.filter((ph) => ph.id !== id));
  };

  const handleDocPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remainingSlots = 8 - fotoDokumentasi.length;
    if (remainingSlots <= 0) {
      setFormError('Maksimal 8 foto dokumentasi per transaksi.');
      return;
    }
    const picked = files.slice(0, remainingSlots);
    try {
      const uploaded: GoodsReceiptPhoto[] = [];
      for (const file of picked) {
        const dataUrl = await compressImageToDataUrl(file, 900, false);
        uploaded.push({
          id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          dataUrl,
          caption: `Dokumentasi penerimaan barang (${rekananNama || 'Toko'})`,
          takenAt: bapbTanggal || tanggal,
        });
      }
      setFotoDokumentasi((prev) => [...prev, ...uploaded]);
    } catch {
      setFormError('Gagal memproses foto dokumentasi. Gunakan format JPG, PNG, atau WebP.');
    }
    e.target.value = '';
  };

  const updateDocPhotoCaption = (id: string, caption: string) => {
    setFotoDokumentasi((prev) => prev.map((ph) => (ph.id === id ? { ...ph, caption } : ph)));
  };

  const removeDocPhoto = (id: string) => {
    setFotoDokumentasi((prev) => prev.filter((ph) => ph.id !== id));
  };

  const handleInvoiceLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 360, true);
      setInvLogoTokoDataUrl(dataUrl);
      setFormError('');
    } catch {
      setFormError('Gagal memproses logo toko. Gunakan format PNG, JPG, atau WebP.');
    }
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isCustomJenis && !customJenisLabel.trim()) {
      setFormError('Nama Jenis Transaksi (isi sendiri) wajib diisi.');
      return;
    }
    if (!uraian.trim()) {
      setFormError('Uraian transaksi wajib diisi.');
      return;
    }
    if (!rekananNama.trim()) {
      setFormError('Nama toko / rekanan / penerima wajib diisi.');
      return;
    }
    const validItems = items.filter((it) => it.namaBarang.trim() !== '' && it.volume > 0);
    if (validItems.length === 0) {
      setFormError('Minimal harus ada 1 rincian barang/material atau pekerjaan.');
      return;
    }

    for (const cf of customFields) {
      if (cf.required && !(customValues[cf.key] || '').trim()) {
        setFormError(`Kolom tambahan "${cf.label}" wajib diisi.`);
        return;
      }
    }

    const noTaxApplied =
      direction === 'PENERIMAAN' ||
      (!taxConfig.ppnEnabled &&
        !taxConfig.pph21Enabled &&
        !taxConfig.pph22Enabled &&
        !taxConfig.pph23Enabled);

    const validWorkers =
      jenisBelanja === 'UPAH'
        ? upahRecipients.filter((w) => w.nama.trim() !== '' && w.jumlahHari > 0)
        : undefined;

    const cleanCustomValues: Record<string, string> = {};
    for (const cf of customFields) {
      const v = (customValues[cf.key] || '').trim();
      if (v) cleanCustomValues[cf.key] = v;
    }

    const effectiveRekananNama =
      rekananNama.trim() ||
      (direction === 'PENERIMAAN' ? dmNamaBank.trim() || settings.namaBank : '');

    const record: TransactionRecord = {
      id: editingTx?.id || `tx-${Date.now()}`,
      tanggal,
      noBukti: noBukti.trim(),
      noKwitansi: noKwitansi.trim(),
      direction,
      jenisBelanja,
      jenisTransaksiLabel: isCustomJenis ? customJenisLabel.trim() : undefined,
      rabCategoryId,
      rabSubItemId:
        direction === 'PENGELUARAN' &&
        rabSubItemId &&
        availableSubPekerjaan.some((s) => s.id === rabSubItemId)
          ? rabSubItemId
          : undefined,
      uraian: uraian.trim(),
      rekananNama: effectiveRekananNama,
      rekananAlamat: rekananAlamat.trim() || '-',
      rekananTelepon: rekananTelepon.trim(),
      rekananHasNpwp: direction === 'PENERIMAAN' ? false : rekananHasNpwp,
      rekananNpwp: direction === 'PENERIMAAN' ? '' : rekananHasNpwp ? rekananNpwp.trim() : '',
      metodeBayar,
      noNotaToko: (
        noNotaToko.trim() ||
        invNomor.trim() ||
        (direction === 'PENERIMAAN' ? dmNomorSlip.trim() : '')
      ),
      lampiranNotaDataUrl: notaFotos[0]?.dataUrl || undefined,
      lampiranNotaList: notaFotos.length > 0 ? notaFotos : undefined,
      danaMasukInfo:
        direction === 'PENERIMAAN'
          ? ({
              jenisDanaMasuk: dmJenis,
              namaBank: dmNamaBank.trim() || settings.namaBank,
              nomorRekening: dmNomorRekening.trim() || settings.nomorRekeningSekolah,
              nomorSlipCek: dmNomorSlip.trim() || noNotaToko.trim(),
              namaPengambil: dmNamaPengambil.trim() || settings.bendaharaNama,
              nipPengambil: dmNipPengambil.trim() || settings.bendaharaNip,
              sumberDana: dmSumberDana.trim() || settings.sumberDana,
              keteranganBank: dmKeteranganBank.trim(),
            } satisfies DanaMasukInfo)
          : undefined,
      pemesanan:
        direction === 'PENGELUARAN' && jenisBelanja !== 'UPAH'
          ? ({
              nomorPesanan: spNomor.trim(),
              tanggalPesanan: spTanggal || tanggal,
              batasWaktuKirim: spBatasKirim || tanggal,
              lokasiPengiriman: spLokasi.trim(),
              syaratPembayaran: spSyaratBayar.trim(),
              namaPemesan: spPemesanNama.trim() || settings.ppkNama,
              nipPemesan: spPemesanNip.trim() || settings.ppkNip,
              jabatanPemesan: spPemesanJabatan.trim() || 'Ketua Pelaksana / PPK Revitalisasi',
              catatanPesanan: spCatatan.trim(),
            } satisfies GoodsOrderInfo)
          : undefined,
      suratPenerimaan:
        direction === 'PENGELUARAN' && jenisBelanja !== 'UPAH'
          ? {
              nomorSurat: bapbNomor.trim(),
              tanggalTerima: bapbTanggal || tanggal,
              lokasiPenyerahan: bapbLokasi.trim(),
              namaPenerima: bapbPenerimaNama.trim() || settings.ppkNama,
              nipPenerima: bapbPenerimaNip.trim() || settings.ppkNip,
              jabatanPenerima: bapbPenerimaJabatan.trim() || 'Tim Pemeriksa & Penerima Barang',
              namaPengirimToko: bapbPengirim.trim(),
              kondisiBarang: bapbKondisi,
              catatanPenerimaan: bapbCatatan.trim(),
              fotoDokumentasi,
            }
          : undefined,
      bast:
        direction === 'PENGELUARAN' && jenisBelanja !== 'UPAH'
          ? ({
              nomorBast: bastNomor.trim(),
              tanggalBast: bastTanggal || bapbTanggal || tanggal,
              dasarKontrak:
                bastDasarKontrak.trim() ||
                `Surat Pesanan Nomor ${spNomor.trim()} tanggal ${spTanggal || tanggal}`,
              persentaseSelesai: Math.min(100, Math.max(0, Number(bastPersentase) || 100)),
              lokasiSerahTerima: bastLokasi.trim(),
              namaPihakPertama: bastPihak1Nama.trim(),
              jabatanPihakPertama:
                bastPihak1Jabatan.trim() || 'Pimpinan / Perwakilan Penyedia Barang & Jasa',
              namaPihakKedua: bastPihak2Nama.trim() || settings.ppkNama,
              nipPihakKedua: bastPihak2Nip.trim() || settings.ppkNip,
              jabatanPihakKedua:
                bastPihak2Jabatan.trim() || 'Ketua Pelaksana / PPK Revitalisasi',
              catatanBast: bastCatatan.trim(),
            } satisfies BastInfo)
          : undefined,
      invoiceToko:
        direction === 'PENGELUARAN' && jenisBelanja !== 'UPAH'
          ? ({
              nomorInvoice: invNomor.trim() || noNotaToko.trim(),
              tanggalInvoice: invTanggal || tanggal,
              jatuhTempo: invJatuhTempo || invTanggal || tanggal,
              namaToko: invNamaToko.trim() || effectiveRekananNama,
              alamatToko: invAlamatToko.trim() || rekananAlamat.trim() || '-',
              teleponToko: invTeleponToko.trim() || rekananTelepon.trim(),
              npwpToko:
                invNpwpToko.trim() ||
                (rekananHasNpwp ? rekananNpwp.trim() : 'Non-PKP / Non-NPWP'),
              logoTokoDataUrl: invLogoTokoDataUrl || undefined,
              namaPemilikSales:
                invNamaSales.trim() ||
                bastPihak1Nama.trim() ||
                `Perwakilan ${invNamaToko.trim() || effectiveRekananNama}`,
              jabatanSales: invJabatanSales.trim() || 'Pemilik / Bagian Penjualan',
              rekeningToko: invRekeningToko.trim(),
              statusPembayaran: invStatusBayar,
              ongkosKirim: Math.max(0, Number(invOngkir) || 0),
              diskon: Math.max(0, Number(invDiskon) || 0),
              catatanInvoice: invCatatan.trim(),
            } satisfies SupplierInvoiceInfo)
          : undefined,
      items: validItems,
      upahRecipients: validWorkers && validWorkers.length > 0 ? validWorkers : undefined,
      taxConfig: {
        ...taxConfig,
        statusSetor: noTaxApplied ? 'TIDAK_KENA_PAJAK' : taxConfig.statusSetor === 'TIDAK_KENA_PAJAK' ? 'BELUM_SETOR' : taxConfig.statusSetor,
      },
      catatan: catatan.trim(),
      customValues: Object.keys(cleanCustomValues).length > 0 ? cleanCustomValues : undefined,
      approvalKetua: editingTx?.approvalKetua,
      approvalKepalaSekolah: editingTx?.approvalKepalaSekolah,
      createdAt: editingTx?.createdAt || new Date().toISOString(),
    };

    onSave(record);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto no-print">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900">
              {editingTx
                ? direction === 'PENERIMAAN'
                  ? 'Edit Dana Masuk / Pengambilan Bank'
                  : 'Edit Transaksi & Perhitungan Pajak'
                : direction === 'PENERIMAAN'
                  ? 'Catat Dana Masuk / Pengambilan di Bank (Masuk BKU)'
                  : 'Catat Transaksi Pembelian / Pengeluaran Baru'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {direction === 'PENERIMAAN'
                ? 'Setiap dana masuk dari pengambilan di bank atau pencairan rekening otomatis tercatat di Debet Buku Kas Umum (BKU).'
                : 'Perhitungan PPN, PPh Pasal 21, Pasal 22, dan Pasal 23 dihitung otomatis secara real-time.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70 transition-colors"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Section 1: Jenis & Identitas Transaksi */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Jenis Transaksi
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsCustomJenis((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:text-teal-900"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{isCustomJenis ? 'Pilih Bawaan' : 'Isi Sendiri'}</span>
                    </button>
                  </div>
                  {isCustomJenis ? (
                    <select
                      value={jenisBelanja}
                      onChange={(e) => handleJenisChange(e.target.value as TransactionCategoryType)}
                      className="w-full px-3 py-2 text-sm border border-teal-400 rounded-lg bg-teal-50/40 focus:outline-none focus:ring-2 focus:ring-teal-600"
                      title="Kelompok aturan pajak & laporan"
                    >
                      <option value="MATERIAL">Aturan: Belanja Barang / Material</option>
                      <option value="UPAH">Aturan: Honor / Upah Tukang</option>
                      <option value="JASA_SEWA">Aturan: Jasa / Sewa Alat</option>
                      <option value="OPERASIONAL">Aturan: Operasional / Lain-Lain</option>
                      <option value="PENCAIRAN_DANA">Aturan: Dana Masuk (Bank / Kas)</option>
                    </select>
                  ) : (
                    <select
                      value={jenisBelanja}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setIsCustomJenis(true);
                          return;
                        }
                        handleJenisChange(val as TransactionCategoryType);
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="MATERIAL">Pembelian Material Bangunan</option>
                      <option value="UPAH">Upah Tukang / Tenaga Kerja</option>
                      <option value="JASA_SEWA">Sewa Alat / Jasa Konstruksi</option>
                      <option value="OPERASIONAL">Belanja Operasional / ATK</option>
                      <option value="PENCAIRAN_DANA">Pencairan / Penerimaan Dana</option>
                      <option value="__CUSTOM__">✎ Isi Jenis Transaksi Sendiri...</option>
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tanggal Transaksi
                  </label>
                  <input
                    type="date"
                    value={tanggal}
                    onChange={(e) => handleTanggalChange(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {direction === 'PENERIMAAN' ? 'Masuk ke Kas / Metode' : 'Metode Pembayaran'}
                  </label>
                  <select
                    value={metodeBayar}
                    onChange={(e) => setMetodeBayar(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="TRANSFER_BANK">
                      {direction === 'PENERIMAAN' ? 'Rekening Bank Sekolah' : 'Transfer Bank (Non-Tunai)'}
                    </option>
                    <option value="TUNAI">
                      {direction === 'PENERIMAAN' ? 'Tunai (Kas Bendahara dari Bank)' : 'Tunai (Kas Bendahara)'}
                    </option>
                  </select>
                </div>
              </div>

              {isCustomJenis && (
                <div className="p-3.5 rounded-lg border border-teal-200 bg-teal-50/40 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-teal-950">
                      Nama Jenis Transaksi (Isi Sendiri)
                    </label>
                    <span className="text-[11px] text-teal-800">
                      Tampil pada BKU, Kwitansi, Laporan Mingguan & Tabel Transaksi
                    </span>
                  </div>
                  <input
                    type="text"
                    list="custom-jenis-suggestions"
                    value={customJenisLabel}
                    onChange={(e) => setCustomJenisLabel(e.target.value)}
                    placeholder="Contoh: Belanja Konsumsi Tukang, Ongkos Angkut Material, Pengadaan Alat Praktik, dll."
                    required
                    className="w-full px-3 py-2 text-sm bg-white border border-teal-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <datalist id="custom-jenis-suggestions">
                    {customJenisSuggestions.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                  {customJenisSuggestions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[11px] text-slate-500">Pernah dipakai:</span>
                      {customJenisSuggestions.slice(0, 6).map((label) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setCustomJenisLabel(label)}
                          className="px-2 py-0.5 text-[11px] font-medium bg-white border border-teal-200 hover:bg-teal-100 text-teal-900 rounded"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-500">
                    Penomoran surat & kas otomatis mengikuti urutan kronologis (format resmi {settings.tahunAnggaran}).
                  </span>
                  <button
                    type="button"
                    onClick={() => applyAutoNumbers(tanggal, direction, jenisBelanja, true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md"
                    title="Buat ulang nomor bukti BKU, kwitansi, SP, BAPB, dan BAST secara urut dan rapi"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Urutkan Nomor Otomatis</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nomor Bukti BKU
                    </label>
                    <input
                      type="text"
                      value={noBukti}
                      onChange={(e) => {
                        numbersEditedManuallyRef.current = true;
                        setNoBukti(e.target.value);
                      }}
                      required
                      className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {direction === 'PENERIMAAN' ? 'No. Bukti Kas Masuk (BKM)' : 'Nomor Kwitansi Resmi'}
                    </label>
                    <input
                      type="text"
                      value={noKwitansi}
                      onChange={(e) => {
                        numbersEditedManuallyRef.current = true;
                        setNoKwitansi(e.target.value);
                      }}
                      required
                      className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {direction === 'PENERIMAAN' ? 'No. Slip Penarikan / Cek / SP2D' : 'No. Nota / Faktur Toko'}
                    </label>
                    <input
                      type="text"
                      value={direction === 'PENERIMAAN' ? dmNomorSlip : noNotaToko}
                      onChange={(e) => {
                        if (direction === 'PENERIMAAN') {
                          setDmNomorSlip(e.target.value);
                          setNoNotaToko(e.target.value);
                        } else {
                          setNoNotaToko(e.target.value);
                        }
                      }}
                      placeholder={direction === 'PENERIMAAN' ? 'Contoh: SLIP-BJB/2026/001' : 'Contoh: INV/2026/001'}
                      className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>
              </div>

              {direction === 'PENGELUARAN' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Pos Anggaran / Kategori RAB Revitalisasi
                    </label>
                    <select
                      value={rabCategoryId}
                      onChange={(e) => {
                        setRabCategoryId(e.target.value);
                        setRabSubItemId('');
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      {rabCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.kode} — {cat.nama}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Sub-Pekerjaan Menu RAB (Terperinci)
                    </label>
                    {availableSubPekerjaan.length > 0 ? (
                      <select
                        value={rabSubItemId}
                        onChange={(e) => setRabSubItemId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                      >
                        <option value="">— Umum / Seluruh Pos {selectedRabCategory?.kode} —</option>
                        {availableSubPekerjaan.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.kode} — {sub.nama} ({formatRupiah(sub.paguAnggaran)})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="px-3 py-2 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg">
                        Menu RAB ini belum memiliki sub-pekerjaan. Dapat ditambahkan di Pengaturan RAB.
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {direction === 'PENERIMAAN'
                    ? 'Uraian Dana Masuk / Keperluan Pengambilan di Bank (untuk BKU)'
                    : 'Uraian Singkat Pembayaran (untuk BKU & Kwitansi)'}
                </label>
                <input
                  type="text"
                  value={uraian}
                  onChange={(e) => setUraian(e.target.value)}
                  placeholder={
                    direction === 'PENERIMAAN'
                      ? 'Contoh: Pengambilan dana tunai di Bank BJB Tahap I untuk belanja material & upah tukang'
                      : 'Contoh: Pembelian semen & besi beton untuk pondasi'
                  }
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              {direction === 'PENERIMAAN' ? (
                <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50/50 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                      <Landmark className="w-4 h-4 text-emerald-700" />
                      <span>Detail Pengambilan di Bank / Sumber Dana Masuk</span>
                    </div>
                    <select
                      value={dmJenis}
                      onChange={(e) => {
                        const nextKind = e.target.value as DanaMasukType;
                        setDmJenis(nextKind);
                        if (nextKind === 'PENGAMBILAN_BANK') {
                          setMetodeBayar('TUNAI');
                          setRekananNama(dmNamaBank || settings.namaBank);
                          if (!uraian.trim() || uraian.includes('Pencairan Dana')) {
                            setUraian(`Pengambilan dana tunai di ${dmNamaBank || settings.namaBank}`);
                          }
                        } else if (nextKind === 'PENCAIRAN_TERMIN') {
                          setMetodeBayar('TRANSFER_BANK');
                          setRekananNama(dmSumberDana || settings.sumberDana);
                          if (!uraian.trim() || uraian.includes('Pengambilan dana tunai')) {
                            setUraian(`Pencairan dana bantuan masuk rekening ${dmNamaBank || settings.namaBank}`);
                          }
                        }
                      }}
                      className="px-2.5 py-1 text-xs font-semibold text-emerald-950 bg-white border border-emerald-300 rounded-lg"
                    >
                      <option value="PENGAMBILAN_BANK">Pengambilan / Penarikan di Bank (Masuk Kas)</option>
                      <option value="PENCAIRAN_TERMIN">Pencairan Dana Bantuan Masuk Rekening Bank</option>
                      <option value="LAINNYA">Penerimaan Kas Lainnya</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Nama Bank Penyalur / Pengambilan
                      </label>
                      <input
                        type="text"
                        value={dmNamaBank}
                        onChange={(e) => {
                          setDmNamaBank(e.target.value);
                          if (dmJenis === 'PENGAMBILAN_BANK') {
                            setRekananNama(e.target.value);
                          }
                        }}
                        placeholder={settings.namaBank}
                        required
                        className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Nomor Rekening Sekolah
                      </label>
                      <input
                        type="text"
                        value={dmNomorRekening}
                        onChange={(e) => setDmNomorRekening(e.target.value)}
                        placeholder={settings.nomorRekeningSekolah}
                        className="w-full px-3 py-1.5 text-sm font-mono-num bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Sumber / Penyetor (Tercatat di BKU)
                      </label>
                      <input
                        type="text"
                        value={rekananNama}
                        onChange={(e) => setRekananNama(e.target.value)}
                        placeholder={settings.namaBank}
                        required
                        className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Nama Pengambil / Penanggung Jawab di Bank
                      </label>
                      <input
                        type="text"
                        value={dmNamaPengambil}
                        onChange={(e) => setDmNamaPengambil(e.target.value)}
                        placeholder={settings.bendaharaNama}
                        className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        NIP Pengambil / Bendahara
                      </label>
                      <input
                        type="text"
                        value={dmNipPengambil}
                        onChange={(e) => setDmNipPengambil(e.target.value)}
                        placeholder={settings.bendaharaNip}
                        className="w-full px-3 py-1.5 text-sm font-mono-num bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Sumber Anggaran / Keterangan Bank
                      </label>
                      <input
                        type="text"
                        value={dmKeteranganBank}
                        onChange={(e) => setDmKeteranganBank(e.target.value)}
                        placeholder="Contoh: Tarik tunai cek BJB Termin 1"
                        className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                /* Info Rekanan */
                <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Identitas Toko / Rekanan / Penerima Pembayaran
                    </span>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rekananHasNpwp}
                        onChange={(e) => handleNpwpToggle(e.target.checked)}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                      />
                      <span>Rekanan Memiliki NPWP (Tarif Pajak Normal)</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Nama Toko / CV / Mandor
                      </label>
                      <input
                        type="text"
                        value={rekananNama}
                        onChange={(e) => setRekananNama(e.target.value)}
                        placeholder="TB. Berkah Jaya"
                        required
                        className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Alamat Rekanan
                      </label>
                      <input
                        type="text"
                        value={rekananAlamat}
                        onChange={(e) => setRekananAlamat(e.target.value)}
                        placeholder="Jl. Raya Kiarapedes..."
                        className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Nomor NPWP {rekananHasNpwp ? '(Wajib jika ada)' : '(Non-NPWP)'}
                      </label>
                      <input
                        type="text"
                        value={rekananNpwp}
                        onChange={(e) => setRekananNpwp(e.target.value)}
                        disabled={!rekananHasNpwp}
                        placeholder={rekananHasNpwp ? '81.452.901.3-409.000' : 'Tidak ada NPWP'}
                        className="w-full px-3 py-1.5 text-sm font-mono-num bg-white disabled:bg-slate-100 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Section 2: Real-Time Tax Engine Panel or Ringkasan Kas Masuk */}
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    {direction === 'PENERIMAAN' ? (
                      <Landmark className="w-4 h-4 text-emerald-700" />
                    ) : (
                      <Calculator className="w-4 h-4 text-teal-700" />
                    )}
                    <h3 className="text-sm font-display font-bold text-slate-900">
                      {direction === 'PENERIMAAN'
                        ? 'Pencatatan Debet Kas (BKU)'
                        : 'Kalkulator Pajak Real-Time'}
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono-num text-slate-500">
                    {direction === 'PENERIMAAN' ? 'Kas Masuk' : 'Belanja'}
                  </span>
                </div>

                {direction === 'PENGELUARAN' ? (
                  <div className="mt-3 space-y-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Basis Harga Item Nota
                      </label>
                      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-lg">
                        <button
                          type="button"
                          onClick={() =>
                            setTaxConfig((p) => ({ ...p, priceMode: 'INCLUDING_PPN' as TaxPriceMode }))
                          }
                          className={`px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                            taxConfig.priceMode === 'INCLUDING_PPN'
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Sudah Termasuk PPN
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTaxConfig((p) => ({ ...p, priceMode: 'EXCLUDING_PPN' as TaxPriceMode }))
                          }
                          className={`px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                            taxConfig.priceMode === 'EXCLUDING_PPN'
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Belum Termasuk PPN
                        </button>
                      </div>
                    </div>

                    {/* PPN */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={taxConfig.ppnEnabled}
                          onChange={(e) =>
                            setTaxConfig((p) => ({ ...p, ppnEnabled: e.target.checked }))
                          }
                          className="rounded border-slate-300 text-teal-700"
                        />
                        <span>PPN (%)</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="20"
                          disabled={!taxConfig.ppnEnabled}
                          value={taxConfig.ppnRate}
                          onChange={(e) =>
                            setTaxConfig((p) => ({ ...p, ppnRate: parseFloat(e.target.value) || 0 }))
                          }
                          className="w-16 px-2 py-1 text-right text-xs font-mono-num bg-white disabled:bg-slate-100 border border-slate-300 rounded"
                        />
                        <span className="w-24 text-right font-mono-num font-semibold text-slate-900">
                          {formatRupiah(breakdown.ppnAmount)}
                        </span>
                      </div>
                    </div>

                    {/* PPh 21 */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={taxConfig.pph21Enabled}
                          onChange={(e) =>
                            setTaxConfig((p) => ({ ...p, pph21Enabled: e.target.checked }))
                          }
                          className="rounded border-slate-300 text-teal-700"
                        />
                        <span>PPh Pasal 21 (%)</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="30"
                          disabled={!taxConfig.pph21Enabled}
                          value={taxConfig.pph21Rate}
                          onChange={(e) =>
                            setTaxConfig((p) => ({
                              ...p,
                              pph21Rate: parseFloat(e.target.value) || 0,
                            }))
                          }
                          className="w-16 px-2 py-1 text-right text-xs font-mono-num bg-white disabled:bg-slate-100 border border-slate-300 rounded"
                        />
                        <span className="w-24 text-right font-mono-num font-semibold text-slate-900">
                          {formatRupiah(breakdown.pph21Amount)}
                        </span>
                      </div>
                    </div>

                    {/* PPh 22 */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={taxConfig.pph22Enabled}
                          onChange={(e) =>
                            setTaxConfig((p) => ({ ...p, pph22Enabled: e.target.checked }))
                          }
                          className="rounded border-slate-300 text-teal-700"
                        />
                        <span>PPh Pasal 22 (%)</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="15"
                          disabled={!taxConfig.pph22Enabled}
                          value={taxConfig.pph22Rate}
                          onChange={(e) =>
                            setTaxConfig((p) => ({
                              ...p,
                              pph22Rate: parseFloat(e.target.value) || 0,
                            }))
                          }
                          className="w-16 px-2 py-1 text-right text-xs font-mono-num bg-white disabled:bg-slate-100 border border-slate-300 rounded"
                        />
                        <span className="w-24 text-right font-mono-num font-semibold text-slate-900">
                          {formatRupiah(breakdown.pph22Amount)}
                        </span>
                      </div>
                    </div>

                    {/* PPh 23 */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={taxConfig.pph23Enabled}
                          onChange={(e) =>
                            setTaxConfig((p) => ({ ...p, pph23Enabled: e.target.checked }))
                          }
                          className="rounded border-slate-300 text-teal-700"
                        />
                        <span>PPh Pasal 23 (%)</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="15"
                          disabled={!taxConfig.pph23Enabled}
                          value={taxConfig.pph23Rate}
                          onChange={(e) =>
                            setTaxConfig((p) => ({
                              ...p,
                              pph23Rate: parseFloat(e.target.value) || 0,
                            }))
                          }
                          className="w-16 px-2 py-1 text-right text-xs font-mono-num bg-white disabled:bg-slate-100 border border-slate-300 rounded"
                        />
                        <span className="w-24 text-right font-mono-num font-semibold text-slate-900">
                          {formatRupiah(breakdown.pph23Amount)}
                        </span>
                      </div>
                    </div>

                    {/* Status Setor Pajak */}
                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <label className="block text-[11px] font-semibold text-slate-700">
                        Status Penyetoran Pajak (Billing / NTPN)
                      </label>
                      <select
                        value={taxConfig.statusSetor}
                        onChange={(e) =>
                          setTaxConfig((p) => ({
                            ...p,
                            statusSetor: e.target.value as TaxConfig['statusSetor'],
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                      >
                        <option value="BELUM_SETOR">Belum Disetor ke Kas Negara</option>
                        <option value="SUDAH_SETOR">Sudah Disetor (Ada NTPN)</option>
                        <option value="TIDAK_KENA_PAJAK">Tidak Kena Pajak / Bebas</option>
                      </select>

                      {taxConfig.statusSetor === 'SUDAH_SETOR' && (
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="date"
                            value={taxConfig.tanggalSetor || ''}
                            onChange={(e) =>
                              setTaxConfig((p) => ({ ...p, tanggalSetor: e.target.value }))
                            }
                            className="px-2 py-1 text-xs font-mono-num bg-white border border-slate-300 rounded"
                          />
                          <input
                            type="text"
                            value={taxConfig.ntpn || ''}
                            onChange={(e) =>
                              setTaxConfig((p) => ({ ...p, ntpn: e.target.value }))
                            }
                            placeholder="Kode NTPN"
                            className="px-2 py-1 text-xs font-mono-num bg-white border border-slate-300 rounded"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2.5 text-xs text-slate-700">
                    <p>
                      Dana masuk dari pengambilan di bank atau pencairan termin dicatat sebagai{' '}
                      <strong className="text-emerald-800">Debet (Uang Masuk)</strong> pada Buku Kas Umum (BKU) & Laporan Harian tanpa potongan pajak.
                    </p>
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1">
                      <div className="flex justify-between">
                        <span className="text-emerald-900">Jenis Masuk:</span>
                        <span className="font-semibold text-emerald-950">
                          {dmJenis === 'PENGAMBILAN_BANK'
                            ? 'Pengambilan Bank'
                            : dmJenis === 'PENCAIRAN_TERMIN'
                              ? 'Pencairan Termin'
                              : 'Lainnya'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-emerald-900">Posisi Kas:</span>
                        <span className="font-semibold text-emerald-950">
                          {metodeBayar === 'TUNAI' ? 'Kas Tunai Bendahara' : 'Rekening Bank'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-emerald-900">Status Pajak:</span>
                        <span className="font-semibold text-emerald-950">Bebas Pajak</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Real-Time Summary Output */}
              {direction === 'PENERIMAAN' ? (
                <div className="pt-3 border-t border-slate-300 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Bank / Sumber</span>
                    <span className="font-medium text-slate-900 truncate max-w-[160px]">
                      {dmNamaBank || settings.namaBank}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>No. Slip / Cek</span>
                    <span className="font-mono-num text-slate-900">{dmNomorSlip || '-'}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-emerald-800">
                    <span>Total Dana Masuk (Debet)</span>
                    <span className="font-mono-num">{formatRupiah(breakdown.bruto)}</span>
                  </div>
                </div>
              ) : (
                <div className="pt-3 border-t border-slate-300 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>DPP (Dasar Pengenaan Pajak)</span>
                    <span className="font-mono-num font-medium text-slate-900">
                      {formatRupiah(breakdown.dpp)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Nilai Bruto (Kwitansi)</span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      {formatRupiah(breakdown.bruto)}
                    </span>
                  </div>
                  <div className="flex justify-between text-amber-700">
                    <span>Total Potongan Pajak</span>
                    <span className="font-mono-num font-semibold">
                      {formatRupiah(breakdown.totalPajak)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-teal-800">
                    <span>Netto Dibayar ke Rekanan</span>
                    <span className="font-mono-num">{formatRupiah(breakdown.nettoDibayar)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Nominal Dana Masuk / Rincian Pembelian Material */}
          {direction === 'PENERIMAAN' && !showMultiRowDanaMasuk ? (
            <div className="border border-emerald-200 rounded-xl p-4 bg-emerald-50/30 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-display font-bold text-slate-900">
                    Nominal Dana Masuk saat Pengambilan di Bank / Pencairan
                  </h3>
                  <p className="text-xs text-slate-500">
                    Masukkan jumlah uang yang diambil dari bank atau masuk ke kas sekolah.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMultiRowDanaMasuk(true)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Atau Isi Rincian Multi-Baris
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Keterangan Baris Penerimaan di Buku Kas Umum
                  </label>
                  <input
                    type="text"
                    value={items[0]?.namaBarang || ''}
                    onChange={(e) =>
                      setItems((prev) => [
                        {
                          ...(prev[0] || {
                            id: `item-${Date.now()}`,
                            spesifikasi: '',
                            volume: 1,
                            satuan: 'Termin',
                            hargaSatuan: 0,
                          }),
                          namaBarang: e.target.value,
                        },
                      ])
                    }
                    placeholder={`Pengambilan Dana Tunai di ${dmNamaBank || settings.namaBank}`}
                    required
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nominal Dana Masuk (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={
                      items[0]
                        ? Math.round((Number(items[0].volume) || 1) * (Number(items[0].hargaSatuan) || 0))
                        : 0
                    }
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setItems((prev) => [
                        {
                          id: prev[0]?.id || `item-${Date.now()}`,
                          namaBarang:
                            prev[0]?.namaBarang ||
                            uraian ||
                            `Pengambilan Dana di ${dmNamaBank || settings.namaBank}`,
                          spesifikasi: `Rek. ${dmNomorRekening || settings.nomorRekeningSekolah}`,
                          volume: 1,
                          satuan: 'Termin',
                          hargaSatuan: val,
                        },
                      ]);
                    }}
                    required
                    className="w-full px-3 py-2 text-base font-bold text-right font-mono-num text-emerald-900 bg-white border border-emerald-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-display font-bold text-slate-900">
                    {direction === 'PENERIMAAN'
                      ? 'Rincian Penarikan / Penerimaan Dana Masuk'
                      : 'Rincian Pembelian Material / Item Pekerjaan'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Setiap baris akan tercetak terperinci pada lampiran kwitansi dan buku laporan harian.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {direction === 'PENERIMAAN' && items.length <= 1 && (
                    <button
                      type="button"
                      onClick={() => setShowMultiRowDanaMasuk(false)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                    >
                      Mode Input Cepat
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Baris Item</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 w-10 text-center">No</th>
                      <th className="px-3 py-2.5 min-w-[200px]">Nama Material / Uraian Item</th>
                      <th className="px-3 py-2.5 min-w-[150px]">Spesifikasi / Merk</th>
                      <th className="px-3 py-2.5 w-24 text-right">Volume</th>
                      <th className="px-3 py-2.5 w-28">Satuan</th>
                      <th className="px-3 py-2.5 w-36 text-right">Harga Satuan (Rp)</th>
                      <th className="px-3 py-2.5 w-40 text-right">Jumlah Harga</th>
                      <th className="px-3 py-2.5 w-12 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {items.map((item, idx) => {
                      const rowTotal = Math.round((Number(item.volume) || 0) * (Number(item.hargaSatuan) || 0));
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 text-center font-mono-num text-xs text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="text"
                              value={item.namaBarang}
                              onChange={(e) => updateItem(item.id, 'namaBarang', e.target.value)}
                              placeholder="Nama barang / material"
                              required
                              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="text"
                              value={item.spesifikasi}
                              onChange={(e) => updateItem(item.id, 'spesifikasi', e.target.value)}
                              placeholder="SNI / Ukuran"
                              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.volume}
                              onChange={(e) =>
                                updateItem(item.id, 'volume', parseFloat(e.target.value) || 0)
                              }
                              className="w-full px-2.5 py-1.5 text-sm text-right font-mono-num border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <select
                              value={item.satuan}
                              onChange={(e) => updateItem(item.id, 'satuan', e.target.value)}
                              className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded bg-white focus:outline-none focus:ring-1 focus:ring-teal-600"
                            >
                              {satuanOptions.map((sat) => (
                                <option key={sat} value={sat}>
                                  {sat}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min="0"
                              step="100"
                              value={item.hargaSatuan}
                              onChange={(e) =>
                                updateItem(item.id, 'hargaSatuan', parseFloat(e.target.value) || 0)
                              }
                              className="w-full px-2.5 py-1.5 text-sm text-right font-mono-num border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-mono-num font-semibold text-slate-900">
                            {formatRupiah(rowTotal)}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeItemRow(item.id)}
                              disabled={items.length <= 1}
                              className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded transition-colors"
                              aria-label="Hapus baris"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t border-slate-200 font-semibold text-sm">
                    <tr>
                      <td colSpan={6} className="px-3 py-2.5 text-right text-slate-700">
                        Subtotal Rincian ({items.length} baris)
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-slate-950">
                        {formatRupiah(breakdown.subtotalItems)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* Section 3B: Daftar Penerima Honor / Upah Tukang (Khusus jenis UPAH) */}
          {jenisBelanja === 'UPAH' && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-teal-700" />
                  <div>
                    <h3 className="text-sm font-display font-bold text-slate-900">
                      Daftar Nama Penerima Honor / Upah Tukang (Siap Cetak)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Nama tukang & pekerja ini dicetak pada Daftar Penerimaan Upah beserta kolom tanda tangan.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={syncWorkersToItems}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap"
                  >
                    Sinkronkan ke Rincian Item
                  </button>
                  <button
                    type="button"
                    onClick={addWorkerRow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Tukang</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 w-10 text-center">No</th>
                      <th className="px-3 py-2 min-w-[180px]">Nama Tukang / Pekerja</th>
                      <th className="px-3 py-2 min-w-[140px]">Jabatan / Keahlian</th>
                      <th className="px-3 py-2 w-24 text-right">Hari (HOK)</th>
                      <th className="px-3 py-2 w-32 text-right">Upah / Hari (Rp)</th>
                      <th className="px-3 py-2 w-32 text-right">Jumlah Bruto</th>
                      <th className="px-3 py-2 min-w-[130px]">Keterangan</th>
                      <th className="px-3 py-2 w-10 text-center">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {upahRecipients.map((w, idx) => {
                      const totalWorker = Math.round((Number(w.jumlahHari) || 0) * (Number(w.upahHarian) || 0));
                      return (
                        <tr key={w.id}>
                          <td className="px-3 py-2 text-center font-mono-num text-slate-500">{idx + 1}</td>
                          <td className="px-2 py-2">
                            <input
                              type="text"
                              value={w.nama}
                              onChange={(e) => updateWorker(w.id, 'nama', e.target.value)}
                              placeholder="Nama lengkap tukang"
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <select
                              value={w.jabatan}
                              onChange={(e) => updateWorker(w.id, 'jabatan', e.target.value)}
                              className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                            >
                              {jabatanOptions.map((jab) => (
                                <option key={jab} value={jab}>
                                  {jab}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              value={w.jumlahHari}
                              onChange={(e) => updateWorker(w.id, 'jumlahHari', parseFloat(e.target.value) || 0)}
                              className="w-full px-2 py-1.5 text-right font-mono-num border border-slate-300 rounded"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min="0"
                              step="5000"
                              value={w.upahHarian}
                              onChange={(e) => updateWorker(w.id, 'upahHarian', parseFloat(e.target.value) || 0)}
                              className="w-full px-2 py-1.5 text-right font-mono-num border border-slate-300 rounded"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-mono-num font-semibold text-slate-900">
                            {formatRupiah(totalWorker)}
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="text"
                              value={w.keterangan || ''}
                              onChange={(e) => updateWorker(w.id, 'keterangan', e.target.value)}
                              placeholder="Opsional"
                              className="w-full px-2 py-1.5 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeWorkerRow(w.id)}
                              disabled={upahRecipients.length <= 1}
                              className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Section 3C: Kolom Tambahan dari Editor Admin */}
          {customFields.length > 0 && (
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="text-xs font-bold text-slate-900">
                Kolom Isian Tambahan (Konfigurasi Admin)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {customFields.map((cf) => (
                  <div key={cf.id}>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {cf.label}
                      {cf.required && <span className="text-red-600 ml-0.5">*</span>}
                    </label>
                    <input
                      type={cf.type}
                      value={customValues[cf.key] || ''}
                      onChange={(e) =>
                        setCustomValues((prev) => ({ ...prev, [cf.key]: e.target.value }))
                      }
                      placeholder={cf.placeholder || ''}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 3D: Dokumen Pengadaan Siap Cetak (Form Pemesanan, BAPB & Foto, BAST) */}
          {direction === 'PENGELUARAN' && jenisBelanja !== 'UPAH' && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-teal-700" />
                  <div>
                    <h3 className="text-sm font-display font-bold text-slate-900">
                      Dokumen Pengadaan Barang & Jasa: Pemesanan, BAPB, BAST &amp; Invoice Suplayer
                    </h3>
                    <p className="text-xs text-slate-500">
                      Lengkapi data Surat Pemesanan (SP), BAPB + foto, BAST, dan Invoice Suplayer / Toko Bangunan siap edit &amp; cetak.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setDocFormTab('PESANAN')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      docFormTab === 'PESANAN'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span>1. Form Pemesanan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocFormTab('BAPB')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      docFormTab === 'BAPB'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    <span>2. BAPB & Foto ({fotoDokumentasi.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocFormTab('BAST')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      docFormTab === 'BAST'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileSignature className="w-3.5 h-3.5" />
                    <span>3. Data BAST</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocFormTab('INVOICE')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      docFormTab === 'INVOICE'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>4. Invoice Suplayer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocFormTab('NOTA')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      docFormTab === 'NOTA'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileImage className="w-3.5 h-3.5" />
                    <span>5. Foto Nota ({notaFotos.length})</span>
                  </button>
                </div>
              </div>

              {docFormTab === 'PESANAN' && (
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nomor Surat Pemesanan (SP)
                    </label>
                    <input
                      type="text"
                      value={spNomor}
                      onChange={(e) => setSpNomor(e.target.value)}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tanggal Pemesanan
                    </label>
                    <input
                      type="date"
                      value={spTanggal}
                      onChange={(e) => setSpTanggal(e.target.value)}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Batas Waktu Kirim / Selesai
                    </label>
                    <input
                      type="date"
                      value={spBatasKirim}
                      onChange={(e) => setSpBatasKirim(e.target.value)}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Pejabat Pemesan (Nama)
                    </label>
                    <input
                      type="text"
                      value={spPemesanNama}
                      onChange={(e) => setSpPemesanNama(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      NIP Pemesan
                    </label>
                    <input
                      type="text"
                      value={spPemesanNip}
                      onChange={(e) => setSpPemesanNip(e.target.value)}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jabatan Pemesan
                    </label>
                    <input
                      type="text"
                      value={spPemesanJabatan}
                      onChange={(e) => setSpPemesanJabatan(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Alamat / Lokasi Pengiriman Barang & Jasa
                    </label>
                    <input
                      type="text"
                      value={spLokasi}
                      onChange={(e) => setSpLokasi(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Syarat & Ketentuan Pembayaran
                    </label>
                    <input
                      type="text"
                      value={spSyaratBayar}
                      onChange={(e) => setSpSyaratBayar(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Catatan / Instruksi Pesanan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={spCatatan}
                      onChange={(e) => setSpCatatan(e.target.value)}
                      placeholder="Contoh: Barang dikirim dalam kondisi baru & disertai faktur asli."
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {docFormTab === 'BAPB' && (
                <div className="p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <span className="text-xs font-medium text-slate-600">
                      Berita Acara Pemeriksaan & Penerimaan Barang (BAPB) beserta foto bukti kedatangan
                    </span>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer whitespace-nowrap">
                      <Camera className="w-3.5 h-3.5" />
                      <span>Unggah Foto Dokumentasi ({fotoDokumentasi.length}/8)</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        onChange={handleDocPhotoUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Nomor Surat Penerimaan (BAPB)
                      </label>
                      <input
                        type="text"
                        value={bapbNomor}
                        onChange={(e) => setBapbNomor(e.target.value)}
                        className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Tanggal Barang Diterima
                      </label>
                      <input
                        type="date"
                        value={bapbTanggal}
                        onChange={(e) => setBapbTanggal(e.target.value)}
                        className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Pengirim / Kurir dari Toko
                      </label>
                      <input
                        type="text"
                        value={bapbPengirim}
                        onChange={(e) => setBapbPengirim(e.target.value)}
                        placeholder="Nama sopir / sales toko"
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Hasil Pemeriksaan Fisik
                      </label>
                      <select
                        value={bapbKondisi}
                        onChange={(e) => setBapbKondisi(e.target.value as KondisiBarangStatus)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="BAIK_LENGKAP">Baik, Lengkap & Sesuai Nota</option>
                        <option value="BAIK_CATATAN">Diterima Dengan Catatan</option>
                        <option value="SEBAGIAN">Diterima Sebagian (Susulan)</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Lokasi Penyerahan Barang
                      </label>
                      <input
                        type="text"
                        value={bapbLokasi}
                        onChange={(e) => setBapbLokasi(e.target.value)}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Nama Pemeriksa / Penerima Barang
                      </label>
                      <input
                        type="text"
                        value={bapbPenerimaNama}
                        onChange={(e) => setBapbPenerimaNama(e.target.value)}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        NIP Penerima
                      </label>
                      <input
                        type="text"
                        value={bapbPenerimaNip}
                        onChange={(e) => setBapbPenerimaNip(e.target.value)}
                        placeholder="NIP Penerima"
                        className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Jabatan Penerima Barang
                      </label>
                      <input
                        type="text"
                        value={bapbPenerimaJabatan}
                        onChange={(e) => setBapbPenerimaJabatan(e.target.value)}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Catatan Penerimaan Barang (Opsional)
                      </label>
                      <input
                        type="text"
                        value={bapbCatatan}
                        onChange={(e) => setBapbCatatan(e.target.value)}
                        placeholder="Contoh: Seluruh material diturunkan di gudang bengkel TKR."
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Foto Dokumentasi Grid */}
                  {fotoDokumentasi.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                      {fotoDokumentasi.map((ph, idx) => (
                        <div
                          key={ph.id}
                          className="border border-slate-200 rounded-lg p-2 bg-slate-50 space-y-2"
                        >
                          <div className="relative h-28 bg-white border border-slate-200 rounded overflow-hidden flex items-center justify-center">
                            <img
                              src={ph.dataUrl}
                              alt={ph.caption || `Foto ${idx + 1}`}
                              className="max-h-full max-w-full object-contain"
                            />
                            <button
                              type="button"
                              onClick={() => removeDocPhoto(ph.id)}
                              className="absolute top-1 right-1 p-1 bg-white/90 text-red-600 hover:bg-red-50 rounded border border-slate-200"
                              title="Hapus foto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={ph.caption}
                            onChange={(e) => updateDocPhotoCaption(ph.id, e.target.value)}
                            placeholder={`Keterangan Foto ${idx + 1}`}
                            className="w-full px-2 py-1 text-[11px] bg-white border border-slate-300 rounded"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 border border-dashed border-slate-300 rounded-lg p-4 text-center">
                      Belum ada foto dokumentasi penerimaan barang. Klik "Unggah Foto Dokumentasi" untuk menambahkan hingga 8 foto (JPG/PNG).
                    </div>
                  )}
                </div>
              )}

              {docFormTab === 'BAST' && (
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nomor BAST
                    </label>
                    <input
                      type="text"
                      value={bastNomor}
                      onChange={(e) => setBastNomor(e.target.value)}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tanggal BAST
                    </label>
                    <input
                      type="date"
                      value={bastTanggal}
                      onChange={(e) => setBastTanggal(e.target.value)}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Progres Penyelesaian (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={bastPersentase}
                      onChange={(e) =>
                        setBastPersentase(Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)))
                      }
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Lokasi Serah Terima
                    </label>
                    <input
                      type="text"
                      value={bastLokasi}
                      onChange={(e) => setBastLokasi(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Dasar Surat Pesanan / SPK / Kontrak
                    </label>
                    <input
                      type="text"
                      value={bastDasarKontrak}
                      onChange={(e) => setBastDasarKontrak(e.target.value)}
                      placeholder={`Otomatis: Surat Pesanan ${spNomor}`}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Pihak Pertama (Penyedia)
                    </label>
                    <input
                      type="text"
                      value={bastPihak1Nama}
                      onChange={(e) => setBastPihak1Nama(e.target.value)}
                      placeholder={`Perwakilan ${rekananNama || 'Toko/CV'}`}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jabatan Pihak Pertama
                    </label>
                    <input
                      type="text"
                      value={bastPihak1Jabatan}
                      onChange={(e) => setBastPihak1Jabatan(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Pihak Kedua (Sekolah/PPK)
                    </label>
                    <input
                      type="text"
                      value={bastPihak2Nama}
                      onChange={(e) => setBastPihak2Nama(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      NIP Pihak Kedua
                    </label>
                    <input
                      type="text"
                      value={bastPihak2Nip}
                      onChange={(e) => setBastPihak2Nip(e.target.value)}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jabatan Pihak Kedua
                    </label>
                    <input
                      type="text"
                      value={bastPihak2Jabatan}
                      onChange={(e) => setBastPihak2Jabatan(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Catatan Serah Terima / BAST (Opsional)
                    </label>
                    <input
                      type="text"
                      value={bastCatatan}
                      onChange={(e) => setBastCatatan(e.target.value)}
                      placeholder="Contoh: Seluruh barang/jasa telah diuji fungsi dan siap dimanfaatkan untuk revitalisasi sekolah."
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {docFormTab === 'INVOICE' && (
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nomor Invoice / Faktur Toko
                    </label>
                    <input
                      type="text"
                      value={invNomor}
                      onChange={(e) => setInvNomor(e.target.value)}
                      placeholder={noNotaToko || 'INV/2026/001'}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tanggal Invoice
                    </label>
                    <input
                      type="date"
                      value={invTanggal}
                      onChange={(e) => setInvTanggal(e.target.value)}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tanggal Jatuh Tempo
                    </label>
                    <input
                      type="date"
                      value={invJatuhTempo}
                      onChange={(e) => setInvJatuhTempo(e.target.value)}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Status Pembayaran
                    </label>
                    <select
                      value={invStatusBayar}
                      onChange={(e) => setInvStatusBayar(e.target.value as InvoicePaymentStatus)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="LUNAS">LUNAS</option>
                      <option value="TERMIN">PEMBAYARAN TERMIN</option>
                      <option value="BELUM_LUNAS">BELUM LUNAS</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Suplayer / Toko Bangunan (Kop Invoice)
                    </label>
                    <input
                      type="text"
                      value={invNamaToko}
                      onChange={(e) => setInvNamaToko(e.target.value)}
                      placeholder={rekananNama || 'TB. Sumber Jaya Material'}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Alamat Toko / Suplayer
                    </label>
                    <input
                      type="text"
                      value={invAlamatToko}
                      onChange={(e) => setInvAlamatToko(e.target.value)}
                      placeholder={rekananAlamat || 'Alamat toko bangunan'}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Telepon / WA Toko
                    </label>
                    <input
                      type="text"
                      value={invTeleponToko}
                      onChange={(e) => setInvTeleponToko(e.target.value)}
                      placeholder={rekananTelepon || '0812xxxx'}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      NPWP / Status PKP Toko
                    </label>
                    <input
                      type="text"
                      value={invNpwpToko}
                      onChange={(e) => setInvNpwpToko(e.target.value)}
                      placeholder={rekananNpwp || 'Non-PKP / NPWP Toko'}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Pemilik / Kasir / Sales Toko
                    </label>
                    <input
                      type="text"
                      value={invNamaSales}
                      onChange={(e) => setInvNamaSales(e.target.value)}
                      placeholder={`Perwakilan ${rekananNama || 'Toko'}`}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jabatan Penandatangan Toko
                    </label>
                    <input
                      type="text"
                      value={invJabatanSales}
                      onChange={(e) => setInvJabatanSales(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Rekening Pembayaran Toko (Opsional)
                    </label>
                    <input
                      type="text"
                      value={invRekeningToko}
                      onChange={(e) => setInvRekeningToko(e.target.value)}
                      placeholder="Contoh: Bank BRI 0123-01-004567-50-1 a.n. TB Sumber Jaya"
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Diskon / Potongan (Rp)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={invDiskon}
                      onChange={(e) => setInvDiskon(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Ongkos Kirim (Rp)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={invOngkir}
                      onChange={(e) => setInvOngkir(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="w-full px-3 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Catatan / Syarat Invoice Toko (Opsional)
                    </label>
                    <input
                      type="text"
                      value={invCatatan}
                      onChange={(e) => setInvCatatan(e.target.value)}
                      placeholder="Contoh: Barang dikirim dalam kondisi baik dan sesuai pesanan sekolah."
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>

                  {/* Logo Toko / Suplayer pada Kop Invoice */}
                  <div className="sm:col-span-4 p-3 rounded-lg border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {invLogoTokoDataUrl ? (
                        <img
                          src={invLogoTokoDataUrl}
                          alt="Logo Toko"
                          className="w-12 h-12 object-contain border border-slate-300 rounded bg-white p-1 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 border border-dashed border-slate-400 rounded bg-white flex flex-col items-center justify-center text-center p-1 shrink-0">
                          <Building2 className="w-4 h-4 text-slate-400" />
                          <span className="text-[7px] font-bold uppercase text-slate-400">
                            LOGO TOKO
                          </span>
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800">
                          Logo Toko / Suplayer (Kop Invoice)
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Opsional. Logo akan tampil di kop Invoice Suplayer / Toko Bangunan saat dicetak.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {invLogoTokoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setInvLogoTokoDataUrl('')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white hover:bg-red-50 border border-red-200 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus Logo</span>
                        </button>
                      )}
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer">
                        <FileImage className="w-3.5 h-3.5" />
                        <span>{invLogoTokoDataUrl ? 'Ganti Logo Toko' : 'Unggah Logo Toko'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleInvoiceLogoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {docFormTab === 'NOTA' && (
                <div className="p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <span className="text-xs font-medium text-slate-600">
                      Foto / Scan Nota Toko sebagai lampiran pengadaan (ikut dicetak di SP, BAPB, BAST, Kwitansi & Laporan Nota)
                    </span>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer whitespace-nowrap">
                      <FileImage className="w-3.5 h-3.5" />
                      <span>Unggah Foto Nota ({notaFotos.length}/6)</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        onChange={handleNotaUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {notaFotos.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {notaFotos.map((ph, idx) => (
                        <div
                          key={ph.id}
                          className="border border-slate-200 rounded-lg p-2 bg-slate-50 space-y-2"
                        >
                          <div className="relative h-28 bg-white border border-slate-200 rounded overflow-hidden flex items-center justify-center">
                            <img
                              src={ph.dataUrl}
                              alt={ph.caption || `Foto Nota ${idx + 1}`}
                              className="max-h-full max-w-full object-contain"
                            />
                            <button
                              type="button"
                              onClick={() => removeNotaPhoto(ph.id)}
                              className="absolute top-1 right-1 p-1 bg-white/90 text-red-600 hover:bg-red-50 rounded border border-slate-200"
                              title="Hapus foto nota"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={ph.caption}
                            onChange={(e) => updateNotaCaption(ph.id, e.target.value)}
                            placeholder={`Keterangan Nota ${idx + 1}`}
                            className="w-full px-2 py-1 text-[11px] bg-white border border-slate-300 rounded"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 border border-dashed border-slate-300 rounded-lg p-4 text-center">
                      Belum ada foto nota toko yang dilampirkan. Klik &ldquo;Unggah Foto Nota&rdquo; untuk melampirkan hingga 6 foto nota (JPG/PNG).
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Section 4: Lampiran Foto Nota / Bukti Slip Bank & Catatan */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-slate-800">
                    {direction === 'PENERIMAAN'
                      ? `Lampiran Foto Slip Penarikan Bank / Struk (${notaFotos.length}/6)`
                      : `Lampiran Foto / Scan Nota Toko (${notaFotos.length}/6)`}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {direction === 'PENERIMAAN'
                      ? 'Ikut dicetak pada Bukti Penerimaan Kas & Buku Kas Umum (BKU).'
                      : 'Ikut dicetak pada Form Pengadaan (SP, BAPB & BAST), Kwitansi & Laporan Nota Pembelian.'}
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-white border border-teal-300 hover:bg-teal-50 rounded-lg cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {notaFotos.length > 0
                      ? 'Tambah Foto'
                      : direction === 'PENERIMAAN'
                        ? 'Unggah Bukti Slip'
                        : 'Unggah Foto Nota'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    onChange={handleNotaUpload}
                    className="hidden"
                  />
                </label>
              </div>
              {notaFotos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {notaFotos.map((ph, idx) => (
                    <div key={ph.id} className="relative">
                      <img
                        src={ph.dataUrl}
                        alt={ph.caption || `Preview Nota ${idx + 1}`}
                        className="w-14 h-14 object-cover rounded border border-slate-300 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => removeNotaPhoto(ph.id)}
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center text-[10px]"
                        title="Hapus foto nota"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Catatan Tambahan Bendahara (Opsional)
              </label>
              <textarea
                rows={2}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Contoh: Faktur pajak dan surat jalan asli diarsipkan di ordner 02."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          {/* Modal Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{editingTx ? 'Simpan Perubahan' : 'Simpan & Catat ke BKU'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
