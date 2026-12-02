import React, { useState, useMemo, useEffect } from 'react';
import {
  Printer,
  Layers,
  Pencil,
  Camera,
  PackageCheck,
  Plus,
  ClipboardList,
  FileSignature,
  Save,
  Trash2,
  CheckCircle2,
  X,
  FileImage,
  ReceiptText,
  ListOrdered,
  Building2,
} from 'lucide-react';
import {
  AppCustomization,
  BastInfo,
  GoodsOrderInfo,
  GoodsReceiptPhoto,
  InvoicePaymentStatus,
  KondisiBarangStatus,
  MaterialItem,
  RabCategory,
  SchoolSettings,
  SupplierInvoiceInfo,
  TransactionRecord,
} from '../types/lpj';
import {
  compressImageToDataUrl,
  formatDateID,
  formatNumber,
  formatRupiah,
  getRabLabelInfo,
  getTransactionBreakdown,
  getTransactionJenisLabel,
  getTransactionNotaPhotos,
  terbilangRupiah,
} from '../utils/formatters';
import {
  extractSeqNumber,
  formatOfficialDocNumber,
} from '../utils/numbering';
import { PrintHeader } from './PrintHeader';

type ProcurementDocMode = 'PESANAN' | 'BAPB' | 'BAST' | 'INVOICE' | 'KWITANSI' | 'PAKET';

interface SuratPenerimaanViewProps {
  transactions: TransactionRecord[];
  rabCategories: RabCategory[];
  settings: SchoolSettings;
  appCustomization?: AppCustomization;
  selectedTxId: string | null;
  onSelectTxId: (id: string) => void;
  canEdit?: boolean;
  onEditTransaction: (tx: TransactionRecord) => void;
  onSaveTransaction: (tx: TransactionRecord) => Promise<void> | void;
  onAddPurchaseTransaction: () => void;
  onRenumberTransactions?: () => void;
}

const KONDISI_LABEL: Record<string, string> = {
  BAIK_LENGKAP: 'Baik, Lengkap & Sesuai Spesifikasi Nota / Pesanan',
  BAIK_CATATAN: 'Diterima Dengan Catatan Pemeriksaan',
  SEBAGIAN: 'Diterima Sebagian (Menunggu Pengiriman Susulan)',
};

const JENIS_PENGADAAN_LABEL: Record<string, string> = {
  MATERIAL: 'Pengadaan Barang / Material Bangunan',
  JASA_SEWA: 'Pengadaan Jasa / Sewa Alat Konstruksi',
  OPERASIONAL: 'Pengadaan Barang Operasional / ATK',
};

export const SuratPenerimaanView: React.FC<SuratPenerimaanViewProps> = ({
  transactions,
  rabCategories,
  settings,
  appCustomization,
  selectedTxId,
  onSelectTxId,
  canEdit = false,
  onEditTransaction,
  onSaveTransaction,
  onAddPurchaseTransaction,
  onRenumberTransactions,
}) => {
  const purchaseList = useMemo(() => {
    return [...transactions]
      .filter((t) => t.direction === 'PENGELUARAN' && t.jenisBelanja !== 'UPAH')
      .sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1));
  }, [transactions]);

  const [docMode, setDocMode] = useState<ProcurementDocMode>('PAKET');
  const [printAllMode, setPrintAllMode] = useState(false);
  const [includeNotaAttachment, setIncludeNotaAttachment] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editTab, setEditTab] = useState<'PESANAN' | 'BAPB' | 'BAST' | 'INVOICE' | 'NOTA'>('PESANAN');
  const [savingForm, setSavingForm] = useState(false);
  const [formNotice, setFormNotice] = useState('');
  const [formError, setFormError] = useState('');

  const activeTx = useMemo(() => {
    if (selectedTxId) {
      const found = purchaseList.find((t) => t.id === selectedTxId);
      if (found) return found;
    }
    return purchaseList[0] || null;
  }, [purchaseList, selectedTxId]);

  // Inline editable state synced to activeTx
  const [orderDraft, setOrderDraft] = useState<GoodsOrderInfo>({});
  const [bapbDraft, setBapbDraft] = useState<{
    nomorSurat: string;
    tanggalTerima: string;
    lokasiPenyerahan: string;
    namaPenerima: string;
    nipPenerima: string;
    jabatanPenerima: string;
    namaPengirimToko: string;
    kondisiBarang: KondisiBarangStatus;
    catatanPenerimaan: string;
    fotoDokumentasi: GoodsReceiptPhoto[];
  }>({
    nomorSurat: '',
    tanggalTerima: '',
    lokasiPenyerahan: '',
    namaPenerima: '',
    nipPenerima: '',
    jabatanPenerima: '',
    namaPengirimToko: '',
    kondisiBarang: 'BAIK_LENGKAP',
    catatanPenerimaan: '',
    fotoDokumentasi: [],
  });
  const [bastDraft, setBastDraft] = useState<BastInfo>({});
  const [invoiceDraft, setInvoiceDraft] = useState<SupplierInvoiceInfo>({});
  const [invoiceItemsDraft, setInvoiceItemsDraft] = useState<MaterialItem[]>([]);
  const [notaDraft, setNotaDraft] = useState<GoodsReceiptPhoto[]>([]);

  useEffect(() => {
    if (!activeTx) return;
    const fallbackSeq =
      extractSeqNumber(activeTx.noKwitansi, settings.tahunAnggaran) ||
      extractSeqNumber(activeTx.noBukti, settings.tahunAnggaran) ||
      1;
    const defaultTanggalSp = activeTx.pemesanan?.tanggalPesanan || activeTx.tanggal;
    const defaultNomorSp =
      activeTx.pemesanan?.nomorPesanan ||
      formatOfficialDocNumber(fallbackSeq, 'SP', settings, defaultTanggalSp);
    const bapbDate = activeTx.suratPenerimaan?.tanggalTerima || activeTx.tanggal;
    const defaultNomorBapb =
      activeTx.suratPenerimaan?.nomorSurat ||
      formatOfficialDocNumber(fallbackSeq, 'BAPB', settings, bapbDate);
    const bastDate = activeTx.bast?.tanggalBast || bapbDate;
    const defaultNomorBast =
      activeTx.bast?.nomorBast ||
      formatOfficialDocNumber(fallbackSeq, 'BAST', settings, bastDate);

    setOrderDraft({
      nomorPesanan: defaultNomorSp,
      tanggalPesanan: defaultTanggalSp,
      batasWaktuKirim: activeTx.pemesanan?.batasWaktuKirim || activeTx.tanggal,
      lokasiPengiriman:
        activeTx.pemesanan?.lokasiPengiriman ||
        `${settings.namaSekolah}, ${settings.alamatSekolah}`,
      syaratPembayaran:
        activeTx.pemesanan?.syaratPembayaran ||
        'Pembayaran dilakukan setelah barang/jasa diterima lengkap 100% dan dinyatakan baik dalam BAPB/BAST.',
      namaPemesan: activeTx.pemesanan?.namaPemesan || settings.ppkNama,
      nipPemesan: activeTx.pemesanan?.nipPemesan || settings.ppkNip,
      jabatanPemesan:
        activeTx.pemesanan?.jabatanPemesan || 'Ketua Pelaksana / PPK Revitalisasi',
      catatanPesanan: activeTx.pemesanan?.catatanPesanan || '',
    });

    const sp = activeTx.suratPenerimaan || {};
    setBapbDraft({
      nomorSurat: defaultNomorBapb,
      tanggalTerima: sp.tanggalTerima || activeTx.tanggal,
      lokasiPenyerahan:
        sp.lokasiPenyerahan || `Gudang Material / Lokasi Proyek ${settings.namaSekolah}`,
      namaPenerima: sp.namaPenerima || settings.ppkNama,
      nipPenerima: sp.nipPenerima || settings.ppkNip,
      jabatanPenerima: sp.jabatanPenerima || 'Tim Pemeriksa & Penerima Barang',
      namaPengirimToko: sp.namaPengirimToko || `Perwakilan ${activeTx.rekananNama}`,
      kondisiBarang: sp.kondisiBarang || 'BAIK_LENGKAP',
      catatanPenerimaan: sp.catatanPenerimaan || '',
      fotoDokumentasi: sp.fotoDokumentasi || [],
    });

    const bs = activeTx.bast || {};
    setBastDraft({
      nomorBast: defaultNomorBast,
      tanggalBast: bs.tanggalBast || sp.tanggalTerima || activeTx.tanggal,
      dasarKontrak:
        bs.dasarKontrak ||
        `Surat Pesanan Nomor ${defaultNomorSp} tanggal ${formatDateID(defaultTanggalSp)}`,
      persentaseSelesai: bs.persentaseSelesai ?? 100,
      lokasiSerahTerima:
        bs.lokasiSerahTerima || `${settings.namaSekolah}, ${settings.kabupatenKota}`,
      namaPihakPertama: bs.namaPihakPertama || `Perwakilan ${activeTx.rekananNama}`,
      jabatanPihakPertama:
        bs.jabatanPihakPertama || 'Pimpinan / Perwakilan Penyedia Barang & Jasa',
      namaPihakKedua: bs.namaPihakKedua || settings.ppkNama,
      nipPihakKedua: bs.nipPihakKedua || settings.ppkNip,
      jabatanPihakKedua:
        bs.jabatanPihakKedua || 'Ketua Pelaksana / Pejabat Pembuat Komitmen (PPK)',
      catatanBast: bs.catatanBast || '',
    });

    const inv = activeTx.invoiceToko || {};
    const invDate = inv.tanggalInvoice || activeTx.tanggal;
    const invYear = /^\d{4}/.test(invDate) ? invDate.slice(0, 4) : settings.tahunAnggaran || '2026';
    setInvoiceDraft({
      nomorInvoice:
        inv.nomorInvoice?.trim() ||
        activeTx.noNotaToko?.trim() ||
        `INV/${invYear}/${String(fallbackSeq).padStart(3, '0')}`,
      tanggalInvoice: invDate,
      jatuhTempo: inv.jatuhTempo || invDate,
      namaToko: inv.namaToko?.trim() || activeTx.rekananNama,
      alamatToko: inv.alamatToko?.trim() || activeTx.rekananAlamat || '-',
      teleponToko: inv.teleponToko?.trim() || activeTx.rekananTelepon || '',
      npwpToko:
        inv.npwpToko?.trim() ||
        (activeTx.rekananHasNpwp ? activeTx.rekananNpwp || '' : 'Non-PKP / Non-NPWP'),
      logoTokoDataUrl: inv.logoTokoDataUrl || undefined,
      namaPemilikSales:
        inv.namaPemilikSales?.trim() ||
        bs.namaPihakPertama?.trim() ||
        sp.namaPengirimToko?.trim() ||
        `Perwakilan ${activeTx.rekananNama}`,
      jabatanSales: inv.jabatanSales?.trim() || 'Pemilik / Bagian Penjualan',
      rekeningToko: inv.rekeningToko?.trim() || '',
      statusPembayaran: inv.statusPembayaran || 'LUNAS',
      ongkosKirim: inv.ongkosKirim ?? 0,
      diskon: inv.diskon ?? 0,
      catatanInvoice: inv.catatanInvoice || '',
    });
    setInvoiceItemsDraft(activeTx.items.map((it) => ({ ...it })));

    setNotaDraft(getTransactionNotaPhotos(activeTx));
    setFormError('');
  }, [activeTx, settings]);

  const handleDocPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !activeTx) return;
    const remainingSlots = 8 - bapbDraft.fotoDokumentasi.length;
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
          caption: `Dokumentasi penerimaan (${activeTx.rekananNama})`,
          takenAt: bapbDraft.tanggalTerima || activeTx.tanggal,
        });
      }
      setBapbDraft((prev) => ({
        ...prev,
        fotoDokumentasi: [...prev.fotoDokumentasi, ...uploaded],
      }));
      setFormError('');
    } catch {
      setFormError('Gagal memproses foto dokumentasi. Gunakan format JPG, PNG, atau WebP.');
    }
    e.target.value = '';
  };

  const handleNotaPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !activeTx) return;
    const remainingSlots = 6 - notaDraft.length;
    if (remainingSlots <= 0) {
      setFormError('Maksimal 6 lampiran foto nota per transaksi pengadaan.');
      return;
    }
    const picked = files.slice(0, remainingSlots);
    try {
      const uploaded: GoodsReceiptPhoto[] = [];
      for (let i = 0; i < picked.length; i++) {
        const file = picked[i];
        const dataUrl = await compressImageToDataUrl(file, 1000, false);
        const pageNum = notaDraft.length + i + 1;
        uploaded.push({
          id: `nota-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          dataUrl,
          caption: `Nota / Faktur ${activeTx.noNotaToko || activeTx.noKwitansi} — Hal. ${pageNum} (${activeTx.rekananNama})`,
          takenAt: activeTx.tanggal,
        });
      }
      setNotaDraft((prev) => [...prev, ...uploaded]);
      setFormError('');
    } catch {
      setFormError('Gagal memproses gambar nota. Gunakan format JPG, PNG, atau WebP.');
    }
    e.target.value = '';
  };

  const handleInvoiceLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 360, true);
      setInvoiceDraft((prev) => ({ ...prev, logoTokoDataUrl: dataUrl }));
      setFormError('');
    } catch {
      setFormError('Gagal memproses logo toko. Gunakan format PNG, JPG, atau WebP.');
    }
    e.target.value = '';
  };

  const handleSaveInlineDocs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTx || !canEdit) return;

    const validEditedItems = invoiceItemsDraft
      .map((it) => ({
        ...it,
        namaBarang: it.namaBarang.trim(),
        spesifikasi: it.spesifikasi.trim(),
        satuan: it.satuan.trim() || 'Unit',
        volume: Math.max(0, Number(it.volume) || 0),
        hargaSatuan: Math.max(0, Number(it.hargaSatuan) || 0),
      }))
      .filter((it) => it.namaBarang !== '' && it.volume > 0);

    if (validEditedItems.length === 0) {
      setFormError('Minimal harus ada 1 rincian barang/material dengan volume > 0.');
      return;
    }

    setSavingForm(true);
    setFormError('');
    try {
      const cleanedNomorInvoice = (invoiceDraft.nomorInvoice || '').trim();
      const updatedTx: TransactionRecord = {
        ...activeTx,
        noNotaToko: cleanedNomorInvoice || activeTx.noNotaToko,
        items: validEditedItems,
        lampiranNotaDataUrl: notaDraft[0]?.dataUrl || undefined,
        lampiranNotaList: notaDraft.length > 0 ? notaDraft : undefined,
        pemesanan: {
          nomorPesanan: (orderDraft.nomorPesanan || '').trim(),
          tanggalPesanan: orderDraft.tanggalPesanan || activeTx.tanggal,
          batasWaktuKirim: orderDraft.batasWaktuKirim || activeTx.tanggal,
          lokasiPengiriman: (orderDraft.lokasiPengiriman || '').trim(),
          syaratPembayaran: (orderDraft.syaratPembayaran || '').trim(),
          namaPemesan: (orderDraft.namaPemesan || '').trim() || settings.ppkNama,
          nipPemesan: (orderDraft.nipPemesan || '').trim() || settings.ppkNip,
          jabatanPemesan:
            (orderDraft.jabatanPemesan || '').trim() || 'Ketua Pelaksana / PPK Revitalisasi',
          catatanPesanan: (orderDraft.catatanPesanan || '').trim(),
        },
        suratPenerimaan: {
          nomorSurat: bapbDraft.nomorSurat.trim(),
          tanggalTerima: bapbDraft.tanggalTerima || activeTx.tanggal,
          lokasiPenyerahan: bapbDraft.lokasiPenyerahan.trim(),
          namaPenerima: bapbDraft.namaPenerima.trim() || settings.ppkNama,
          nipPenerima: bapbDraft.nipPenerima.trim() || settings.ppkNip,
          jabatanPenerima:
            bapbDraft.jabatanPenerima.trim() || 'Tim Pemeriksa & Penerima Barang',
          namaPengirimToko: bapbDraft.namaPengirimToko.trim(),
          kondisiBarang: bapbDraft.kondisiBarang,
          catatanPenerimaan: bapbDraft.catatanPenerimaan.trim(),
          fotoDokumentasi: bapbDraft.fotoDokumentasi,
        },
        bast: {
          nomorBast: (bastDraft.nomorBast || '').trim(),
          tanggalBast: bastDraft.tanggalBast || bapbDraft.tanggalTerima || activeTx.tanggal,
          dasarKontrak: (bastDraft.dasarKontrak || '').trim(),
          persentaseSelesai: Math.min(
            100,
            Math.max(0, Number(bastDraft.persentaseSelesai) || 100)
          ),
          lokasiSerahTerima: (bastDraft.lokasiSerahTerima || '').trim(),
          namaPihakPertama: (bastDraft.namaPihakPertama || '').trim(),
          jabatanPihakPertama:
            (bastDraft.jabatanPihakPertama || '').trim() ||
            'Pimpinan / Perwakilan Penyedia Barang & Jasa',
          namaPihakKedua: (bastDraft.namaPihakKedua || '').trim() || settings.ppkNama,
          nipPihakKedua: (bastDraft.nipPihakKedua || '').trim() || settings.ppkNip,
          jabatanPihakKedua:
            (bastDraft.jabatanPihakKedua || '').trim() ||
            'Ketua Pelaksana / Pejabat Pembuat Komitmen (PPK)',
          catatanBast: (bastDraft.catatanBast || '').trim(),
        },
        invoiceToko: {
          nomorInvoice: cleanedNomorInvoice,
          tanggalInvoice: invoiceDraft.tanggalInvoice || activeTx.tanggal,
          jatuhTempo: invoiceDraft.jatuhTempo || invoiceDraft.tanggalInvoice || activeTx.tanggal,
          namaToko: (invoiceDraft.namaToko || '').trim() || activeTx.rekananNama,
          alamatToko: (invoiceDraft.alamatToko || '').trim() || activeTx.rekananAlamat || '-',
          teleponToko: (invoiceDraft.teleponToko || '').trim(),
          npwpToko: (invoiceDraft.npwpToko || '').trim(),
          logoTokoDataUrl: invoiceDraft.logoTokoDataUrl || undefined,
          namaPemilikSales:
            (invoiceDraft.namaPemilikSales || '').trim() ||
            `Perwakilan ${activeTx.rekananNama}`,
          jabatanSales: (invoiceDraft.jabatanSales || '').trim() || 'Pemilik / Bagian Penjualan',
          rekeningToko: (invoiceDraft.rekeningToko || '').trim(),
          statusPembayaran: invoiceDraft.statusPembayaran || 'LUNAS',
          ongkosKirim: Math.max(0, Number(invoiceDraft.ongkosKirim) || 0),
          diskon: Math.max(0, Number(invoiceDraft.diskon) || 0),
          catatanInvoice: (invoiceDraft.catatanInvoice || '').trim(),
        },
      };

      await onSaveTransaction(updatedTx);
      setFormNotice(
        'Data Form Pemesanan, BAPB, BAST, Invoice Suplayer / Toko & Lampiran Foto Nota berhasil disimpan dan siap cetak.'
      );
      setTimeout(() => setFormNotice(''), 3500);
    } catch {
      setFormError('Gagal menyimpan perubahan dokumen pengadaan.');
    } finally {
      setSavingForm(false);
    }
  };

  // Document 1: Formulir / Surat Pemesanan Barang dan Jasa
  const renderSuratPemesanan = (tx: TransactionRecord, pageBreakBefore: boolean) => {
    const pm = tx.pemesanan || {};
    const rabInfo = getRabLabelInfo(rabCategories, tx.rabCategoryId, tx.rabSubItemId);
    const bd = getTransactionBreakdown(tx);
    const fallbackSeq =
      extractSeqNumber(tx.noKwitansi, settings.tahunAnggaran) ||
      extractSeqNumber(tx.noBukti, settings.tahunAnggaran) ||
      1;
    const tanggalPesanan = pm.tanggalPesanan || tx.tanggal;
    const nomorPesanan =
      pm.nomorPesanan?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'SP', settings, tanggalPesanan);
    const batasWaktu = pm.batasWaktuKirim || tx.tanggal;
    const lokasiKirim =
      pm.lokasiPengiriman?.trim() || `${settings.namaSekolah}, ${settings.alamatSekolah}`;
    const syaratBayar =
      pm.syaratPembayaran?.trim() ||
      'Pembayaran dilakukan setelah barang/jasa diterima lengkap 100% dan dinyatakan baik dalam BAPB/BAST.';
    const namaPemesan = pm.namaPemesan?.trim() || settings.ppkNama;
    const nipPemesan = pm.nipPemesan?.trim() || settings.ppkNip;
    const jabatanPemesan = pm.jabatanPemesan?.trim() || 'Ketua Pelaksana / PPK Revitalisasi';
    const jenisPengadaan =
      tx.jenisTransaksiLabel?.trim() ||
      JENIS_PENGADAAN_LABEL[tx.jenisBelanja] ||
      'Pengadaan Barang & Jasa';

    return (
      <div
        key={`${tx.id}-sp`}
        className={`bg-white border border-slate-300 rounded-xl p-8 print-document text-slate-950 ${
          pageBreakBefore ? 'mt-8 print-page-break' : ''
        }`}
      >
        <PrintHeader
          settings={settings}
          documentTitle="SURAT PEMESANAN BARANG DAN JASA"
          documentSubtitle={`Nomor: ${nomorPesanan} · Tanggal: ${formatDateID(tanggalPesanan)} · Pos RAB: ${rabInfo.fullLabel}`}
        />

        {/* Kepada & Identitas Pesanan */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 text-xs border border-slate-800 p-3 bg-slate-50/50">
          <div className="space-y-1">
            <div className="font-bold uppercase tracking-wide text-slate-900 text-[11px] border-b border-slate-300 pb-1">
              Kepada Yth. Penyedia Barang / Jasa
            </div>
            <div className="font-bold text-slate-950 pt-0.5">{tx.rekananNama}</div>
            <div className="text-slate-700">{tx.rekananAlamat || '-'}</div>
            {tx.rekananTelepon && (
              <div className="text-slate-700 font-mono-num">Telp: {tx.rekananTelepon}</div>
            )}
            <div className="text-slate-700 font-mono-num">
              NPWP: {tx.rekananHasNpwp ? tx.rekananNpwp || 'Terdaftar' : 'Non-NPWP'}
            </div>
          </div>

          <div className="space-y-1">
            <div className="font-bold uppercase tracking-wide text-slate-900 text-[11px] border-b border-slate-300 pb-1">
              Keterangan Pemesanan
            </div>
            <div className="flex justify-between gap-2 pt-0.5">
              <span className="text-slate-600">Jenis Pengadaan</span>
              <span className="font-semibold text-right">{jenisPengadaan}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Batas Waktu Kirim / Selesai</span>
              <span className="font-mono-num font-semibold text-right">
                {formatDateID(batasWaktu)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Metode Pembayaran</span>
              <span className="font-medium text-right">
                {tx.metodeBayar === 'TRANSFER_BANK' ? 'Transfer Bank' : 'Tunai (Kas Bendahara)'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Lokasi Pengiriman</span>
              <span className="font-medium text-right">{lokasiKirim}</span>
            </div>
          </div>
        </div>

        {/* Narasi Pembuka */}
        <p className="text-xs leading-relaxed text-slate-900 mb-3">
          Dengan hormat, dalam rangka pelaksanaan kegiatan{' '}
          <strong>{settings.namaProgram}</strong> Tahun Anggaran{' '}
          <strong>{settings.tahunAnggaran}</strong> pada pos anggaran{' '}
          <strong>{rabInfo.fullLabel}</strong> ({tx.uraian}), dengan ini kami memesan barang/jasa
          kepada Saudara dengan rincian sebagai berikut:
        </p>

        {/* Tabel Rincian Pemesanan */}
        <table className="w-full text-[11px] border-collapse border border-slate-800 mb-4">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-800 px-2 py-1.5 w-8 text-center">No</th>
              <th className="border border-slate-800 px-2 py-1.5 text-left">
                Nama Barang / Jasa / Pekerjaan
              </th>
              <th className="border border-slate-800 px-2 py-1.5 text-left">Spesifikasi / Merk</th>
              <th className="border border-slate-800 px-2 py-1.5 text-right w-16">Vol</th>
              <th className="border border-slate-800 px-2 py-1.5 text-center w-20">Satuan</th>
              <th className="border border-slate-800 px-2 py-1.5 text-right w-28">
                Harga Satuan
              </th>
              <th className="border border-slate-800 px-2 py-1.5 text-right w-32">Jumlah Harga</th>
            </tr>
          </thead>
          <tbody>
            {tx.items.map((it, idx) => (
              <tr key={it.id}>
                <td className="border border-slate-800 px-2 py-1 text-center font-mono-num">
                  {idx + 1}
                </td>
                <td className="border border-slate-800 px-2 py-1 font-medium">{it.namaBarang}</td>
                <td className="border border-slate-800 px-2 py-1 text-slate-700">
                  {it.spesifikasi || '-'}
                </td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num font-semibold">
                  {formatNumber(it.volume)}
                </td>
                <td className="border border-slate-800 px-2 py-1 text-center">{it.satuan}</td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                  {formatRupiah(it.hargaSatuan)}
                </td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num font-semibold">
                  {formatRupiah(Math.round((Number(it.volume) || 0) * (Number(it.hargaSatuan) || 0)))}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {bd.ppnAmount > 0 && (
              <>
                <tr className="bg-slate-50">
                  <td colSpan={6} className="border border-slate-800 px-2 py-1 text-right">
                    Dasar Pengenaan Pajak (DPP)
                  </td>
                  <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                    {formatRupiah(bd.dpp)}
                  </td>
                </tr>
                <tr className="bg-slate-50">
                  <td colSpan={6} className="border border-slate-800 px-2 py-1 text-right">
                    PPN ({tx.taxConfig.ppnRate}%)
                  </td>
                  <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                    {formatRupiah(bd.ppnAmount)}
                  </td>
                </tr>
              </>
            )}
            <tr className="bg-slate-100 font-bold">
              <td colSpan={6} className="border border-slate-800 px-2 py-1.5 text-right uppercase">
                Total Nilai Pemesanan (Bruto)
              </td>
              <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                {formatRupiah(bd.bruto)}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Terbilang & Syarat Ketentuan */}
        <div className="border border-slate-800 bg-slate-50 px-3 py-2 text-xs mb-5 space-y-1 print-break-inside-avoid">
          <div>
            <span className="font-bold">Terbilang:</span>{' '}
            <span className="italic font-semibold">{terbilangRupiah(bd.bruto)}</span>
          </div>
          <div>
            <span className="font-bold">Syarat Pembayaran:</span> {syaratBayar}
          </div>
          {pm.catatanPesanan && (
            <div>
              <span className="font-bold">Instruksi Khusus:</span> {pm.catatanPesanan}
            </div>
          )}
        </div>

        {/* Tanda Tangan Pemesanan */}
        <div className="print-break-inside-avoid">
          <div className="flex justify-end mb-2">
            <p className="text-xs">
              {settings.tempatTandaTangan}, {formatDateID(tanggalPesanan)}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-10 text-center text-xs mb-6">
            <div>
              <p>Menyetujui / Sanggup Melaksanakan,</p>
              <p className="text-slate-700 font-medium">Penyedia Barang & Jasa</p>
              <p className="text-slate-700 truncate">{tx.rekananNama}</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">
                {tx.bast?.namaPihakPertama?.trim() || `Pimpinan ${tx.rekananNama}`}
              </p>
              <p className="text-[10px] text-slate-600">Tanda Tangan & Cap Perusahaan / Toko</p>
            </div>

            <div>
              <p>Pejabat Pemesan,</p>
              <p className="text-slate-700 font-medium">{jabatanPemesan}</p>
              <p className="text-slate-700">{settings.namaSekolah}</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{namaPemesan}</p>
              <p className="text-[10px] font-mono-num">NIP. {nipPemesan || '-'}</p>
            </div>
          </div>

          <div className="text-center text-xs">
            <p>Mengetahui / Menyetujui,</p>
            <p className="text-slate-700">Kepala {settings.namaSekolah}</p>
            <div className="h-14" />
            <p className="font-bold underline underline-offset-2">{settings.kepalaSekolahNama}</p>
            <p className="text-[10px] font-mono-num">NIP. {settings.kepalaSekolahNip}</p>
          </div>
        </div>

        {includeNotaAttachment &&
          docMode !== 'PAKET' &&
          renderNotaAttachmentSection(tx, false)}

        {appCustomization?.footerCatatanCetak && (
          <div className="mt-5 pt-2 border-t border-slate-300 text-[10px] text-slate-600 italic text-center">
            {appCustomization.footerCatatanCetak}
          </div>
        )}
      </div>
    );
  };

  // Document 2: Berita Acara Penerimaan Barang / Jasa (BAPB) + Foto Dokumentasi
  const renderSingleBapb = (tx: TransactionRecord, pageBreakBefore: boolean) => {
    const sp = tx.suratPenerimaan || {};
    const rabInfo = getRabLabelInfo(rabCategories, tx.rabCategoryId, tx.rabSubItemId);
    const bd = getTransactionBreakdown(tx);
    const nomorSurat =
      sp.nomorSurat?.trim() ||
      tx.noKwitansi.replace('KWT/', 'BAPB/') ||
      `BAPB/${settings.tahunAnggaran}/${tx.noBukti}`;
    const tanggalTerima = sp.tanggalTerima || tx.tanggal;
    const lokasi =
      sp.lokasiPenyerahan?.trim() || `Gudang Material / Lokasi Proyek ${settings.namaSekolah}`;
    const namaPenerima = sp.namaPenerima?.trim() || settings.ppkNama;
    const nipPenerima = sp.nipPenerima?.trim() || settings.ppkNip;
    const jabatanPenerima =
      sp.jabatanPenerima?.trim() || 'Tim Pemeriksa & Penerima Barang';
    const namaPengirimToko = sp.namaPengirimToko?.trim() || `Perwakilan ${tx.rekananNama}`;
    const kondisiKey = sp.kondisiBarang || 'BAIK_LENGKAP';
    const fotos = sp.fotoDokumentasi || [];
    const isJasa = tx.jenisBelanja === 'JASA_SEWA';

    return (
      <div
        key={`${tx.id}-bapb`}
        className={`bg-white border border-slate-300 rounded-xl p-8 print-document text-slate-950 ${
          pageBreakBefore ? 'mt-8 print-page-break' : ''
        }`}
      >
        <PrintHeader
          settings={settings}
          documentTitle="BERITA ACARA PENERIMAAN BARANG / JASA (BAPB)"
          documentSubtitle={`Nomor: ${nomorSurat} · Ref. Nota/Faktur: ${tx.noNotaToko || tx.noKwitansi} · Pos RAB: ${rabInfo.fullLabel}`}
        />

        {/* Narasi Resmi Penerimaan Barang */}
        <div className="text-xs leading-relaxed text-slate-900 mb-4 space-y-2">
          <p>
            Pada hari ini, tanggal <strong>{formatDateID(tanggalTerima)}</strong>, bertempat di{' '}
            <strong>{lokasi}</strong>, telah dilaksanakan serah terima dan pemeriksaan fisik{' '}
            {isJasa ? 'hasil pekerjaan/jasa serta kelengkapan alat' : 'barang/material pembelian'}{' '}
            dari toko/rekanan penyedia sebagai berikut:
          </p>

          <table className="w-full text-xs border-collapse">
            <tbody>
              <tr>
                <td className="py-0.5 w-48 text-slate-700">Toko / Rekanan Penyedia</td>
                <td className="py-0.5 w-4">:</td>
                <td className="py-0.5 font-semibold">{tx.rekananNama}</td>
              </tr>
              <tr>
                <td className="py-0.5 text-slate-700">Alamat Toko / Rekanan</td>
                <td className="py-0.5">:</td>
                <td className="py-0.5">{tx.rekananAlamat || '-'}</td>
              </tr>
              <tr>
                <td className="py-0.5 text-slate-700">Petugas Pengirim / Penyedia</td>
                <td className="py-0.5">:</td>
                <td className="py-0.5">{namaPengirimToko}</td>
              </tr>
              <tr>
                <td className="py-0.5 text-slate-700">No. Nota / Faktur & BKU</td>
                <td className="py-0.5">:</td>
                <td className="py-0.5 font-mono-num">
                  {tx.noNotaToko || '-'} (No. Bukti BKU: {tx.noBukti})
                </td>
              </tr>
              <tr>
                <td className="py-0.5 text-slate-700">Keperluan / Uraian Pekerjaan</td>
                <td className="py-0.5">:</td>
                <td className="py-0.5 font-medium">{tx.uraian}</td>
              </tr>
              <tr>
                <td className="py-0.5 text-slate-700">Nilai Pengadaan (Bruto)</td>
                <td className="py-0.5">:</td>
                <td className="py-0.5 font-mono-num font-semibold">{formatRupiah(bd.bruto)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Tabel Daftar Barang yang Diterima */}
        <div className="mb-4">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-800 mb-1.5">
            Rincian Daftar Barang / Jasa yang Diterima & Diperiksa
          </div>
          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-800 px-2 py-1.5 w-8 text-center">No</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">
                  Nama Barang / Jasa
                </th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">Spesifikasi / Merk</th>
                <th className="border border-slate-800 px-2 py-1.5 text-right w-20">Jumlah</th>
                <th className="border border-slate-800 px-2 py-1.5 text-center w-20">Satuan</th>
                <th className="border border-slate-800 px-2 py-1.5 text-center w-32">
                  Hasil Pemeriksaan
                </th>
              </tr>
            </thead>
            <tbody>
              {tx.items.map((it, idx) => (
                <tr key={it.id}>
                  <td className="border border-slate-800 px-2 py-1 text-center font-mono-num">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-800 px-2 py-1 font-medium">{it.namaBarang}</td>
                  <td className="border border-slate-800 px-2 py-1 text-slate-700">
                    {it.spesifikasi || '-'}
                  </td>
                  <td className="border border-slate-800 px-2 py-1 text-right font-mono-num font-semibold">
                    {formatNumber(it.volume)}
                  </td>
                  <td className="border border-slate-800 px-2 py-1 text-center">{it.satuan}</td>
                  <td className="border border-slate-800 px-2 py-1 text-center">Sesuai / Baik</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Status & Catatan Kondisi Penerimaan */}
        <div className="border border-slate-800 bg-slate-50 px-3 py-2 text-xs mb-5 print-break-inside-avoid">
          <div>
            <span className="font-bold">Kesimpulan Pemeriksaan Fisik:</span>{' '}
            <span className="font-semibold">{KONDISI_LABEL[kondisiKey]}</span>
          </div>
          {sp.catatanPenerimaan && (
            <div className="mt-1 text-slate-700">
              <span className="font-semibold">Catatan Penerimaan:</span> {sp.catatanPenerimaan}
            </div>
          )}
        </div>

        {/* Blok Tanda Tangan Resmi */}
        <div className="print-break-inside-avoid mb-6">
          <div className="flex justify-end mb-2">
            <p className="text-xs">
              {settings.tempatTandaTangan}, {formatDateID(tanggalTerima)}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-6 text-center text-xs">
            <div>
              <p>Yang Menyerahkan,</p>
              <p className="text-slate-700 truncate">{tx.rekananNama}</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{namaPengirimToko}</p>
              <p className="text-[10px] text-slate-600">Pengirim / Cap Toko</p>
            </div>

            <div>
              <p>Yang Menerima & Memeriksa,</p>
              <p className="text-slate-700">{jabatanPenerima}</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{namaPenerima}</p>
              <p className="text-[10px] font-mono-num">NIP. {nipPenerima || '-'}</p>
            </div>

            <div>
              <p>Mengetahui,</p>
              <p className="text-slate-700">Kepala {settings.namaSekolah}</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{settings.kepalaSekolahNama}</p>
              <p className="text-[10px] font-mono-num">NIP. {settings.kepalaSekolahNip}</p>
            </div>
          </div>
        </div>

        {/* Lampiran Foto Dokumentasi Penerimaan Barang */}
        <div className="pt-4 border-t-2 border-slate-800 print-break-inside-avoid">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-slate-900">
                Lampiran Foto Dokumentasi Penerimaan Barang / Jasa ({fotos.length} Foto)
              </div>
              <div className="text-[11px] text-slate-600">
                Bukti visual kedatangan & pemeriksaan fisik pengadaan — {nomorSurat}
              </div>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setEditTab('BAPB');
                  setIsFormOpen(true);
                }}
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{fotos.length > 0 ? 'Kelola Foto Dokumentasi' : 'Unggah Foto Dokumentasi'}</span>
              </button>
            )}
          </div>

          {fotos.length === 0 ? (
            <div className="border border-dashed border-slate-300 bg-slate-50 rounded-lg p-6 text-center text-xs text-slate-500">
              Belum ada foto dokumentasi penerimaan barang yang diunggah untuk transaksi ini.
              {canEdit && ' Klik "Unggah Foto Dokumentasi" untuk menambahkan foto serah terima.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {fotos.map((ph, idx) => (
                <div
                  key={ph.id}
                  className="border border-slate-300 bg-slate-50 rounded-lg p-2.5 flex flex-col justify-between print-break-inside-avoid"
                >
                  <div className="bg-white border border-slate-200 rounded overflow-hidden flex items-center justify-center h-52">
                    <img
                      src={ph.dataUrl}
                      alt={ph.caption || `Dokumentasi Penerimaan Barang ${idx + 1}`}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="mt-2 text-[11px] text-slate-800">
                    <span className="font-bold font-mono-num">Foto {idx + 1}:</span>{' '}
                    <span>{ph.caption || 'Dokumentasi serah terima barang di lokasi sekolah'}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {includeNotaAttachment &&
          docMode !== 'PAKET' &&
          renderNotaAttachmentSection(tx, false)}

        {appCustomization?.footerCatatanCetak && (
          <div className="mt-5 pt-2 border-t border-slate-300 text-[10px] text-slate-600 italic text-center">
            {appCustomization.footerCatatanCetak}
          </div>
        )}
      </div>
    );
  };

  // Document 3: Berita Acara Serah Terima (BAST) Barang dan Jasa
  const renderBast = (tx: TransactionRecord, pageBreakBefore: boolean) => {
    const pm = tx.pemesanan || {};
    const sp = tx.suratPenerimaan || {};
    const bs = tx.bast || {};
    const rabInfo = getRabLabelInfo(rabCategories, tx.rabCategoryId, tx.rabSubItemId);
    const bd = getTransactionBreakdown(tx);
    const fallbackSeq =
      extractSeqNumber(tx.noKwitansi, settings.tahunAnggaran) ||
      extractSeqNumber(tx.noBukti, settings.tahunAnggaran) ||
      1;
    const tanggalPesanan = pm.tanggalPesanan || tx.tanggal;
    const nomorPesanan =
      pm.nomorPesanan?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'SP', settings, tanggalPesanan);
    const nomorBapb =
      sp.nomorSurat?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'BAPB', settings, sp.tanggalTerima || tx.tanggal);
    const tanggalBast = bs.tanggalBast || sp.tanggalTerima || tx.tanggal;
    const nomorBast =
      bs.nomorBast?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'BAST', settings, tanggalBast);
    const lokasi =
      bs.lokasiSerahTerima?.trim() || `${settings.namaSekolah}, ${settings.kabupatenKota}`;
    const dasarKontrak =
      bs.dasarKontrak?.trim() ||
      `Surat Pesanan Nomor ${nomorPesanan} tanggal ${formatDateID(tanggalPesanan)}`;
    const persentase = bs.persentaseSelesai ?? 100;

    const pihak1Nama = bs.namaPihakPertama?.trim() || `Perwakilan ${tx.rekananNama}`;
    const pihak1Jabatan =
      bs.jabatanPihakPertama?.trim() || 'Pimpinan / Perwakilan Penyedia Barang & Jasa';
    const pihak2Nama = bs.namaPihakKedua?.trim() || settings.ppkNama;
    const pihak2Nip = bs.nipPihakKedua?.trim() || settings.ppkNip;
    const pihak2Jabatan =
      bs.jabatanPihakKedua?.trim() || 'Ketua Pelaksana / Pejabat Pembuat Komitmen (PPK)';

    return (
      <div
        key={`${tx.id}-bast`}
        className={`bg-white border border-slate-300 rounded-xl p-8 print-document text-slate-950 ${
          pageBreakBefore ? 'mt-8 print-page-break' : ''
        }`}
      >
        <PrintHeader
          settings={settings}
          documentTitle="BERITA ACARA SERAH TERIMA (BAST) BARANG DAN JASA"
          documentSubtitle={`Nomor: ${nomorBast} · Pos RAB: ${rabInfo.fullLabel}`}
        />

        <div className="text-xs leading-relaxed text-slate-900 space-y-3 mb-4">
          <p>
            Pada hari ini, tanggal <strong>{formatDateID(tanggalBast)}</strong>, bertempat di{' '}
            <strong>{lokasi}</strong>, kami yang bertanda tangan di bawah ini:
          </p>

          {/* Identitas Pihak Pertama & Kedua */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border border-slate-800 p-3 bg-slate-50/50">
            <div className="space-y-0.5">
              <div className="font-bold text-[11px] uppercase tracking-wide text-slate-900 border-b border-slate-300 pb-1 mb-1">
                PIHAK PERTAMA (Yang Menyerahkan)
              </div>
              <div>
                <span className="text-slate-600">Nama:</span>{' '}
                <span className="font-bold">{pihak1Nama}</span>
              </div>
              <div>
                <span className="text-slate-600">Jabatan:</span> {pihak1Jabatan}
              </div>
              <div>
                <span className="text-slate-600">Perusahaan / Toko:</span>{' '}
                <span className="font-semibold">{tx.rekananNama}</span>
              </div>
              <div>
                <span className="text-slate-600">Alamat:</span> {tx.rekananAlamat || '-'}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="font-bold text-[11px] uppercase tracking-wide text-slate-900 border-b border-slate-300 pb-1 mb-1">
                PIHAK KEDUA (Yang Menerima)
              </div>
              <div>
                <span className="text-slate-600">Nama:</span>{' '}
                <span className="font-bold">{pihak2Nama}</span>
              </div>
              <div>
                <span className="text-slate-600">NIP:</span>{' '}
                <span className="font-mono-num">{pihak2Nip || '-'}</span>
              </div>
              <div>
                <span className="text-slate-600">Jabatan:</span> {pihak2Jabatan}
              </div>
              <div>
                <span className="text-slate-600">Instansi:</span> {settings.namaSekolah}
              </div>
            </div>
          </div>

          <p>Dengan ini menyatakan bahwa kedua belah pihak sepakat melakukan serah terima sebagai berikut:</p>

          <ol className="list-decimal pl-5 space-y-1.5">
            <li>
              <strong>PIHAK PERTAMA</strong> menyerahkan kepada <strong>PIHAK KEDUA</strong> hasil
              pengadaan barang dan/atau jasa untuk kegiatan{' '}
              <strong>{tx.uraian}</strong> berdasarkan <strong>{dasarKontrak}</strong> dan Berita
              Acara Penerimaan Barang (BAPB) Nomor{' '}
              <span className="font-mono-num font-semibold">{nomorBapb}</span> dengan prestasi
              penyelesaian pekerjaan sebesar{' '}
              <strong className="font-mono-num">{persentase}%</strong>.
            </li>
            <li>
              <strong>PIHAK KEDUA</strong> telah memeriksa dan menerima hasil pengadaan barang/jasa
              tersebut dalam keadaan baik, lengkap, dan sesuai spesifikasi teknis yang dipersyaratkan
              dengan rincian sebagai berikut:
            </li>
          </ol>
        </div>

        {/* Tabel Nilai & Rincian BAST */}
        <table className="w-full text-[11px] border-collapse border border-slate-800 mb-4">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-800 px-2 py-1.5 w-8 text-center">No</th>
              <th className="border border-slate-800 px-2 py-1.5 text-left">
                Uraian Barang / Jasa yang Diserahterimakan
              </th>
              <th className="border border-slate-800 px-2 py-1.5 text-left">Spesifikasi</th>
              <th className="border border-slate-800 px-2 py-1.5 text-right w-16">Vol</th>
              <th className="border border-slate-800 px-2 py-1.5 text-center w-20">Satuan</th>
              <th className="border border-slate-800 px-2 py-1.5 text-right w-32">Nilai (Rp)</th>
            </tr>
          </thead>
          <tbody>
            {tx.items.map((it, idx) => (
              <tr key={it.id}>
                <td className="border border-slate-800 px-2 py-1 text-center font-mono-num">
                  {idx + 1}
                </td>
                <td className="border border-slate-800 px-2 py-1 font-medium">{it.namaBarang}</td>
                <td className="border border-slate-800 px-2 py-1 text-slate-700">
                  {it.spesifikasi || '-'}
                </td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num font-semibold">
                  {formatNumber(it.volume)}
                </td>
                <td className="border border-slate-800 px-2 py-1 text-center">{it.satuan}</td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                  {formatRupiah(Math.round((Number(it.volume) || 0) * (Number(it.hargaSatuan) || 0)))}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold">
              <td colSpan={5} className="border border-slate-800 px-2 py-1.5 text-right uppercase">
                Total Nilai Serah Terima (Bruto / No. Bukti {tx.noBukti})
              </td>
              <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                {formatRupiah(bd.bruto)}
              </td>
            </tr>
          </tfoot>
        </table>

        <div className="border border-slate-800 bg-slate-50 px-3 py-2 text-xs mb-4 space-y-1 print-break-inside-avoid">
          <div>
            <span className="font-bold">Terbilang:</span>{' '}
            <span className="italic font-semibold">{terbilangRupiah(bd.bruto)}</span>
          </div>
          {bs.catatanBast && (
            <div>
              <span className="font-bold">Catatan Serah Terima:</span> {bs.catatanBast}
            </div>
          )}
        </div>

        <p className="text-xs leading-relaxed text-slate-900 mb-6">
          Demikian Berita Acara Serah Terima (BAST) ini dibuat dengan sebenarnya dalam rangkap
          secukupnya untuk dipergunakan sebagaimana mestinya sebagai dasar penyelesaian pembayaran
          dan pertanggungjawaban administrasi keuangan {settings.namaProgram} Tahun Anggaran{' '}
          {settings.tahunAnggaran}.
        </p>

        {/* Tanda Tangan Resmi BAST */}
        <div className="print-break-inside-avoid">
          <div className="flex justify-end mb-2">
            <p className="text-xs">
              {settings.tempatTandaTangan}, {formatDateID(tanggalBast)}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-10 text-center text-xs mb-6">
            <div>
              <p className="font-bold">PIHAK PERTAMA</p>
              <p className="text-slate-700">Yang Menyerahkan ({tx.rekananNama})</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{pihak1Nama}</p>
              <p className="text-[10px] text-slate-600">{pihak1Jabatan}</p>
            </div>

            <div>
              <p className="font-bold">PIHAK KEDUA</p>
              <p className="text-slate-700">{pihak2Jabatan}</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{pihak2Nama}</p>
              <p className="text-[10px] font-mono-num">NIP. {pihak2Nip || '-'}</p>
            </div>
          </div>

          <div className="text-center text-xs">
            <p>Mengetahui / Mengesahkan,</p>
            <p className="text-slate-700">Kepala {settings.namaSekolah}</p>
            <div className="h-14" />
            <p className="font-bold underline underline-offset-2">{settings.kepalaSekolahNama}</p>
            <p className="text-[10px] font-mono-num">NIP. {settings.kepalaSekolahNip}</p>
          </div>
        </div>

        {includeNotaAttachment &&
          docMode !== 'PAKET' &&
          renderNotaAttachmentSection(tx, false)}

        {appCustomization?.footerCatatanCetak && (
          <div className="mt-5 pt-2 border-t border-slate-300 text-[10px] text-slate-600 italic text-center">
            {appCustomization.footerCatatanCetak}
          </div>
        )}
      </div>
    );
  };

  // Document 3B: Invoice Resmi dari Suplayer / Toko Bangunan (Siap Edit & Cetak)
  const renderSupplierInvoice = (tx: TransactionRecord, pageBreakBefore: boolean) => {
    const pm = tx.pemesanan || {};
    const bs = tx.bast || {};
    const inv = tx.invoiceToko || {};
    const rabInfo = getRabLabelInfo(rabCategories, tx.rabCategoryId, tx.rabSubItemId);
    const bd = getTransactionBreakdown(tx);
    const fallbackSeq =
      extractSeqNumber(tx.noKwitansi, settings.tahunAnggaran) ||
      extractSeqNumber(tx.noBukti, settings.tahunAnggaran) ||
      1;
    const invDate = inv.tanggalInvoice || tx.tanggal;
    const invYear = /^\d{4}/.test(invDate) ? invDate.slice(0, 4) : settings.tahunAnggaran || '2026';
    const nomorInvoice =
      inv.nomorInvoice?.trim() ||
      tx.noNotaToko?.trim() ||
      `INV/${invYear}/${String(fallbackSeq).padStart(3, '0')}`;
    const jatuhTempo = inv.jatuhTempo || invDate;
    const namaToko = inv.namaToko?.trim() || tx.rekananNama;
    const alamatToko = inv.alamatToko?.trim() || tx.rekananAlamat || '-';
    const teleponToko = inv.teleponToko?.trim() || tx.rekananTelepon || '';
    const npwpToko =
      inv.npwpToko?.trim() || (tx.rekananHasNpwp ? tx.rekananNpwp || '' : 'Non-PKP / Non-NPWP');
    const namaSales =
      inv.namaPemilikSales?.trim() ||
      bs.namaPihakPertama?.trim() ||
      `Perwakilan ${namaToko}`;
    const jabatanSales = inv.jabatanSales?.trim() || 'Pemilik / Bagian Penjualan';
    const statusBayar: InvoicePaymentStatus = inv.statusPembayaran || 'LUNAS';
    const diskon = Math.max(0, Number(inv.diskon) || 0);
    const ongkir = Math.max(0, Number(inv.ongkosKirim) || 0);
    const grandTotalInvoice = Math.max(0, bd.bruto - diskon + ongkir);

    const nomorPesanan =
      pm.nomorPesanan?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'SP', settings, pm.tanggalPesanan || tx.tanggal);
    const nomorBast =
      bs.nomorBast?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'BAST', settings, bs.tanggalBast || tx.tanggal);
    const namaPemesan = pm.namaPemesan?.trim() || settings.ppkNama;
    const nipPemesan = pm.nipPemesan?.trim() || settings.ppkNip;

    const statusBadgeClass =
      statusBayar === 'LUNAS'
        ? 'border-emerald-800 text-emerald-900 bg-emerald-50'
        : statusBayar === 'TERMIN'
          ? 'border-amber-700 text-amber-900 bg-amber-50'
          : 'border-rose-800 text-rose-900 bg-rose-50';
    const statusBadgeText =
      statusBayar === 'LUNAS'
        ? 'LUNAS'
        : statusBayar === 'TERMIN'
          ? 'PEMBAYARAN TERMIN'
          : 'BELUM LUNAS';

    return (
      <div
        key={`${tx.id}-invoice`}
        className={`bg-white border border-slate-300 rounded-xl p-8 print-document text-slate-950 ${
          pageBreakBefore ? 'mt-8 print-page-break' : ''
        }`}
      >
        {/* Quick inline edit trigger for this Invoice */}
        {canEdit && (
          <div className="no-print flex items-center justify-between gap-2 pb-3 mb-4 border-b border-dashed border-slate-200">
            <span className="text-[11px] text-slate-500">
              Pratinjau Cetak A4 — Invoice dari Suplayer / Toko Bangunan
            </span>
            <button
              type="button"
              onClick={() => {
                onSelectTxId(tx.id);
                setEditTab('INVOICE');
                setIsFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Data Toko, Item &amp; Nomor Invoice</span>
            </button>
          </div>
        )}

        {/* Kop Resmi Suplayer / Toko Bangunan */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-slate-900 pb-4 mb-4">
          <div className="flex items-start gap-3.5 max-w-lg">
            {inv.logoTokoDataUrl ? (
              <img
                src={inv.logoTokoDataUrl}
                alt={`Logo ${namaToko}`}
                className="w-16 h-16 object-contain border border-slate-300 rounded bg-white p-1 shrink-0"
              />
            ) : canEdit ? (
              <button
                type="button"
                onClick={() => {
                  onSelectTxId(tx.id);
                  setEditTab('INVOICE');
                  setIsFormOpen(true);
                }}
                title="Klik untuk mengunggah logo toko / suplayer"
                className="w-16 h-16 border border-dashed border-slate-400 rounded bg-slate-50 hover:bg-teal-50 hover:border-teal-500 flex flex-col items-center justify-center text-center p-1 shrink-0 transition-colors cursor-pointer"
              >
                <Building2 className="w-5 h-5 text-slate-400 mb-0.5" />
                <span className="text-[8px] font-bold uppercase leading-tight tracking-wider text-slate-500">
                  LOGO TOKO
                </span>
              </button>
            ) : (
              <div className="w-16 h-16 border border-dashed border-slate-400 rounded bg-slate-50 flex flex-col items-center justify-center text-center p-1 shrink-0">
                <Building2 className="w-5 h-5 text-slate-400 mb-0.5" />
                <span className="text-[8px] font-bold uppercase leading-tight tracking-wider text-slate-500">
                  LOGO TOKO
                </span>
              </div>
            )}

            <div className="space-y-1 min-w-0">
              <div className="inline-block text-[10px] font-bold uppercase tracking-widest text-slate-600">
                SUPLAYER / TOKO BANGUNAN &amp; PENYEDIA BARANG
              </div>
              <h2 className="text-xl font-display font-extrabold uppercase tracking-tight text-slate-950">
                {namaToko}
              </h2>
              <p className="text-xs text-slate-700 leading-snug">{alamatToko}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] font-mono-num text-slate-700 pt-0.5">
                {teleponToko && <span>Telp/WA: {teleponToko}</span>}
                <span>NPWP: {npwpToko}</span>
              </div>
              {inv.rekeningToko && (
                <div className="text-[11px] font-mono-num text-slate-700">
                  Rek. Toko: <span className="font-semibold">{inv.rekeningToko}</span>
                </div>
              )}
            </div>
          </div>

          <div className="sm:text-right space-y-1.5 shrink-0">
            <div className="text-2xl font-display font-black uppercase tracking-widest text-slate-950 leading-none">
              INVOICE
            </div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Faktur Penjualan / Tagihan Resmi
            </div>
            <div className="text-xs font-mono-num space-y-0.5 pt-1">
              <div>
                <span className="text-slate-600">No. Invoice:</span>{' '}
                <span className="font-bold text-slate-950">{nomorInvoice}</span>
              </div>
              <div>
                <span className="text-slate-600">Tanggal Faktur:</span>{' '}
                <span className="font-semibold">{formatDateID(invDate)}</span>
              </div>
              <div>
                <span className="text-slate-600">Jatuh Tempo:</span>{' '}
                <span className="font-semibold">{formatDateID(jatuhTempo)}</span>
              </div>
            </div>
            <div className="pt-1">
              <span
                className={`inline-block border-2 px-3 py-0.5 text-[11px] font-extrabold tracking-widest uppercase ${statusBadgeClass}`}
              >
                {statusBadgeText}
              </span>
            </div>
          </div>
        </div>

        {/* Kepada Pembeli (Sekolah) & Referensi Pengadaan */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 text-xs border border-slate-800 p-3 bg-slate-50/60">
          <div className="space-y-1">
            <div className="font-bold uppercase tracking-wide text-slate-900 text-[11px] border-b border-slate-300 pb-1">
              Ditagihkan Kepada (Pembeli)
            </div>
            <div className="font-bold text-slate-950 pt-0.5">{settings.namaSekolah}</div>
            <div className="text-slate-700">
              NPSN: <span className="font-mono-num">{settings.npsn}</span> · {settings.alamatSekolah}
            </div>
            <div className="text-slate-700">
              Program: <span className="font-medium">{settings.namaProgram}</span>
            </div>
            <div className="text-slate-700">
              Up. / Pemesan: <span className="font-semibold">{namaPemesan}</span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="font-bold uppercase tracking-wide text-slate-900 text-[11px] border-b border-slate-300 pb-1">
              Referensi Pesanan &amp; Pembayaran
            </div>
            <div className="flex justify-between gap-2 pt-0.5">
              <span className="text-slate-600">Ref. Surat Pesanan (SP)</span>
              <span className="font-mono-num font-semibold text-right">{nomorPesanan}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Ref. BAST / Bukti BKU</span>
              <span className="font-mono-num font-semibold text-right">
                {nomorBast} · {tx.noBukti}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Metode Pembayaran</span>
              <span className="font-semibold text-right">
                {tx.metodeBayar === 'TUNAI' ? 'Tunai / Kas' : 'Transfer Bank'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Pos Anggaran (RAB)</span>
              <span className="font-semibold text-right">{rabInfo.kodeLabel}</span>
            </div>
          </div>
        </div>

        {/* Rincian Item Barang / Material pada Invoice */}
        <table className="w-full text-[11px] border-collapse border border-slate-800 mb-4">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="border border-slate-800 px-2 py-1.5 w-8 text-center">No</th>
              <th className="border border-slate-800 px-2 py-1.5 text-left">
                Nama Barang / Material / Jasa
              </th>
              <th className="border border-slate-800 px-2 py-1.5 text-left">Spesifikasi / Merk</th>
              <th className="border border-slate-800 px-2 py-1.5 text-right w-16">Qty</th>
              <th className="border border-slate-800 px-2 py-1.5 text-center w-16">Satuan</th>
              <th className="border border-slate-800 px-2 py-1.5 text-right w-28">
                Harga Satuan (Rp)
              </th>
              <th className="border border-slate-800 px-2 py-1.5 text-right w-32">
                Jumlah (Rp)
              </th>
            </tr>
          </thead>
          <tbody>
            {tx.items.map((it, idx) => (
              <tr key={it.id} className={idx % 2 === 1 ? 'bg-slate-50/60' : ''}>
                <td className="border border-slate-800 px-2 py-1 text-center font-mono-num">
                  {idx + 1}
                </td>
                <td className="border border-slate-800 px-2 py-1 font-medium">{it.namaBarang}</td>
                <td className="border border-slate-800 px-2 py-1 text-slate-700">
                  {it.spesifikasi || '-'}
                </td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num font-semibold">
                  {formatNumber(it.volume)}
                </td>
                <td className="border border-slate-800 px-2 py-1 text-center">{it.satuan}</td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                  {formatRupiah(it.hargaSatuan)}
                </td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num font-semibold">
                  {formatRupiah(
                    Math.round((Number(it.volume) || 0) * (Number(it.hargaSatuan) || 0))
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Ringkasan Terbilang & Rincian Total Tagihan Invoice */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mb-6 print-break-inside-avoid">
          <div className="md:col-span-7 border border-slate-800 bg-slate-50 p-3 text-xs space-y-2 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div>
                <span className="font-bold uppercase text-[10px] tracking-wider text-slate-600 block">
                  Terbilang Total Tagihan
                </span>
                <span className="italic font-semibold text-slate-950">
                  # {terbilangRupiah(grandTotalInvoice)} #
                </span>
              </div>
              <div>
                <span className="font-bold text-slate-800">Keterangan Transaksi:</span>{' '}
                <span className="text-slate-700">{tx.uraian}</span>
              </div>
              {inv.catatanInvoice && (
                <div>
                  <span className="font-bold text-slate-800">Catatan Toko / Syarat:</span>{' '}
                  <span className="text-slate-700">{inv.catatanInvoice}</span>
                </div>
              )}
            </div>
            {inv.rekeningToko && (
              <div className="pt-2 border-t border-slate-300 text-[11px]">
                <span className="font-semibold text-slate-700">Instruksi Pembayaran Transfer:</span>{' '}
                <span className="font-mono-num font-bold text-slate-950">{inv.rekeningToko}</span>
              </div>
            )}
          </div>

          <div className="md:col-span-5 border border-slate-800 text-xs overflow-hidden">
            <div className="flex justify-between px-3 py-1.5 border-b border-slate-300">
              <span className="text-slate-700">
                Subtotal Item ({tx.taxConfig.priceMode === 'INCLUDING_PPN' ? 'Termasuk PPN' : 'Sebelum PPN'})
              </span>
              <span className="font-mono-num font-semibold">{formatRupiah(bd.subtotalItems)}</span>
            </div>
            {tx.taxConfig.ppnEnabled && (
              <>
                <div className="flex justify-between px-3 py-1 border-b border-slate-200 text-[11px] bg-slate-50">
                  <span className="text-slate-600">Dasar Pengenaan Pajak (DPP)</span>
                  <span className="font-mono-num">{formatRupiah(bd.dpp)}</span>
                </div>
                <div className="flex justify-between px-3 py-1 border-b border-slate-300 text-[11px] bg-slate-50">
                  <span className="text-slate-600">PPN ({tx.taxConfig.ppnRate}%)</span>
                  <span className="font-mono-num">{formatRupiah(bd.ppnAmount)}</span>
                </div>
              </>
            )}
            {diskon > 0 && (
              <div className="flex justify-between px-3 py-1.5 border-b border-slate-300 text-emerald-800">
                <span>Potongan / Diskon Toko</span>
                <span className="font-mono-num font-semibold">- {formatRupiah(diskon)}</span>
              </div>
            )}
            {ongkir > 0 && (
              <div className="flex justify-between px-3 py-1.5 border-b border-slate-300">
                <span className="text-slate-700">Ongkos Kirim / Antar</span>
                <span className="font-mono-num font-semibold">+ {formatRupiah(ongkir)}</span>
              </div>
            )}
            <div className="flex justify-between px-3 py-2 bg-slate-900 text-white font-bold text-sm">
              <span>TOTAL INVOICE</span>
              <span className="font-mono-num">{formatRupiah(grandTotalInvoice)}</span>
            </div>
          </div>
        </div>

        {/* Tanda Tangan Pembeli & Suplayer / Toko */}
        <div className="grid grid-cols-2 gap-10 text-center text-xs pt-2 print-break-inside-avoid">
          <div>
            <p className="text-slate-700">Barang Diterima / Pembeli,</p>
            <p className="font-semibold">{settings.namaSekolah}</p>
            <div className="h-16" />
            <p className="font-bold underline underline-offset-2">{namaPemesan}</p>
            <p className="text-[10px] font-mono-num">
              {nipPemesan ? `NIP. ${nipPemesan}` : 'Pejabat Pembuat Komitmen / Penerima'}
            </p>
          </div>

          <div>
            <p className="text-slate-700">
              {settings.tempatTandaTangan}, {formatDateID(invDate)}
            </p>
            <p className="font-bold uppercase">{namaToko}</p>
            <div className="h-16 flex items-center justify-center">
              <span className="border border-dashed border-slate-300 px-3 py-1 text-[9px] text-slate-400">
                Cap &amp; Tanda Tangan Toko
              </span>
            </div>
            <p className="font-bold underline underline-offset-2">{namaSales}</p>
            <p className="text-[10px] text-slate-600">{jabatanSales}</p>
          </div>
        </div>

        {includeNotaAttachment &&
          docMode !== 'PAKET' &&
          renderNotaAttachmentSection(tx, false)}

        {appCustomization?.footerCatatanCetak && (
          <div className="mt-5 pt-2 border-t border-slate-300 text-[10px] text-slate-600 italic text-center">
            {appCustomization.footerCatatanCetak}
          </div>
        )}
      </div>
    );
  };

  // Document 4: Kwitansi Otomatis sesuai Surat Pemesanan (SP) & BAST
  const renderKwitansiOtomatis = (tx: TransactionRecord, pageBreakBefore: boolean) => {
    const pm = tx.pemesanan || {};
    const sp = tx.suratPenerimaan || {};
    const bs = tx.bast || {};
    const rabInfo = getRabLabelInfo(rabCategories, tx.rabCategoryId, tx.rabSubItemId);
    const bd = getTransactionBreakdown(tx);
    const fallbackSeq =
      extractSeqNumber(tx.noKwitansi, settings.tahunAnggaran) ||
      extractSeqNumber(tx.noBukti, settings.tahunAnggaran) ||
      1;
    const tanggalPesanan = pm.tanggalPesanan || tx.tanggal;
    const nomorPesanan =
      pm.nomorPesanan?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'SP', settings, tanggalPesanan);
    const nomorBapb =
      sp.nomorSurat?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'BAPB', settings, sp.tanggalTerima || tx.tanggal);
    const tanggalBast = bs.tanggalBast || sp.tanggalTerima || tx.tanggal;
    const nomorBast =
      bs.nomorBast?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'BAST', settings, tanggalBast);
    const pihak1Nama = bs.namaPihakPertama?.trim() || '';
    const needsMaterai = bd.bruto > 5_000_000;

    return (
      <div
        key={`${tx.id}-kwitansi`}
        className={`bg-white border border-slate-300 rounded-xl p-8 print-document text-slate-950 ${
          pageBreakBefore ? 'mt-8 print-page-break' : ''
        }`}
      >
        {/* Kop Surat Resmi Ringkas Kwitansi */}
        <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3 mb-4 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {settings.logoDinasDataUrl && (
              <img
                src={settings.logoDinasDataUrl}
                alt="Logo Dinas"
                className="w-14 h-14 object-contain shrink-0"
              />
            )}
            {settings.logoSekolahDataUrl && (
              <img
                src={settings.logoSekolahDataUrl}
                alt={`Logo ${settings.namaSekolah}`}
                className="w-14 h-14 object-contain shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-700">
                {settings.instansiInduk}
              </p>
              <h2 className="text-base font-bold uppercase text-slate-950">
                {settings.namaSekolah}
              </h2>
              <p className="text-[11px] text-slate-700">{settings.alamatSekolah}</p>
            </div>
          </div>
          <div className="text-right text-[10px] font-mono-num space-y-0.5 shrink-0">
            <div>
              <span className="text-slate-600">Tahun Anggaran:</span>{' '}
              <span className="font-bold">{settings.tahunAnggaran}</span>
            </div>
            <div>
              <span className="text-slate-600">No. Bukti BKU:</span>{' '}
              <span className="font-bold">{tx.noBukti}</span>
            </div>
            <div>
              <span className="text-slate-600">Ref. SP:</span>{' '}
              <span className="font-bold">{nomorPesanan}</span>
            </div>
            <div>
              <span className="text-slate-600">Ref. BAST:</span>{' '}
              <span className="font-bold">{nomorBast}</span>
            </div>
            <div>
              <span className="text-slate-600">Pos RAB:</span>{' '}
              <span className="font-bold">{rabInfo.kodeLabel}</span>
            </div>
          </div>
        </div>

        {/* Judul Kwitansi */}
        <div className="text-center mb-4">
          <h3 className="text-base font-bold uppercase tracking-widest underline underline-offset-4">
            KUITANSI / BUKTI PEMBAYARAN PENGADAAN
          </h3>
          <p className="text-xs font-mono-num font-semibold mt-1">Nomor: {tx.noKwitansi}</p>
        </div>

        {/* Informasi Utama Kwitansi Terhubung SP & BAST */}
        <table className="w-full text-xs mb-4">
          <tbody>
            <tr className="align-top">
              <td className="py-1 w-44 font-semibold text-slate-800">Sudah Terima Dari</td>
              <td className="py-1 w-4">:</td>
              <td className="py-1 font-medium">
                Bendahara Pengeluaran {settings.namaProgram} — {settings.namaSekolah}
              </td>
            </tr>
            <tr className="align-top">
              <td className="py-1 font-semibold text-slate-800">Uang Sejumlah</td>
              <td className="py-1">:</td>
              <td className="py-1">
                <div className="border border-slate-800 bg-slate-50 px-3 py-1.5 font-semibold italic">
                  # {terbilangRupiah(bd.bruto)} #
                </div>
              </td>
            </tr>
            <tr className="align-top">
              <td className="py-1 font-semibold text-slate-800">Untuk Pembayaran</td>
              <td className="py-1">:</td>
              <td className="py-1 font-medium">
                {tx.uraian}
                <span className="block text-[11px] text-slate-700 mt-0.5">
                  Sesuai Surat Pemesanan (SP) No.{' '}
                  <span className="font-mono-num font-semibold">{nomorPesanan}</span> tanggal{' '}
                  {formatDateID(tanggalPesanan)} &amp; BAST No.{' '}
                  <span className="font-mono-num font-semibold">{nomorBast}</span> tanggal{' '}
                  {formatDateID(tanggalBast)} (BAPB No.{' '}
                  <span className="font-mono-num">{nomorBapb}</span>)
                </span>
                <span className="block text-[11px] text-slate-600">
                  Komponen RAB: {rabInfo.fullLabel}
                </span>
              </td>
            </tr>
            <tr className="align-top">
              <td className="py-1 font-semibold text-slate-800">Penyedia / Toko Penerima</td>
              <td className="py-1">:</td>
              <td className="py-1">
                <span className="font-semibold">{tx.rekananNama}</span>
                {tx.rekananAlamat && tx.rekananAlamat !== '-' ? ` — ${tx.rekananAlamat}` : ''}
                <span className="block text-[11px] font-mono-num text-slate-600">
                  {tx.rekananHasNpwp
                    ? `NPWP: ${tx.rekananNpwp || '-'}`
                    : 'Status Pajak: Non-NPWP'}
                  {tx.noNotaToko ? ` · No. Nota/Faktur: ${tx.noNotaToko}` : ''}
                  {` · Metode: ${tx.metodeBayar === 'TUNAI' ? 'Tunai Kas' : 'Transfer Bank'}`}
                </span>
              </td>
            </tr>
            {appCustomization?.customFields
              ?.filter((cf) => cf.showInReceipt && tx.customValues?.[cf.key])
              .map((cf) => (
                <tr key={cf.id} className="align-top">
                  <td className="py-1 font-semibold text-slate-800">{cf.label}</td>
                  <td className="py-1">:</td>
                  <td className="py-1 font-medium">{tx.customValues?.[cf.key]}</td>
                </tr>
              ))}
          </tbody>
        </table>

        {/* Tabel Rincian Barang / Jasa Sesuai Pemesanan & BAST */}
        <div className="mb-4">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-800 mb-1.5">
            Rincian Barang / Jasa yang Dibayarkan (Sesuai Pemesanan &amp; BAST)
          </div>
          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-800 px-2 py-1.5 w-8 text-center">No</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">
                  Nama Barang / Jasa
                </th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">Spesifikasi</th>
                <th className="border border-slate-800 px-2 py-1.5 text-right w-16">Volume</th>
                <th className="border border-slate-800 px-2 py-1.5 text-center w-16">Satuan</th>
                <th className="border border-slate-800 px-2 py-1.5 text-right w-24">
                  Harga Satuan
                </th>
                <th className="border border-slate-800 px-2 py-1.5 text-right w-28">
                  Jumlah Harga
                </th>
              </tr>
            </thead>
            <tbody>
              {tx.items.map((it, idx) => (
                <tr key={it.id}>
                  <td className="border border-slate-800 px-2 py-1 text-center font-mono-num">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-800 px-2 py-1 font-medium">{it.namaBarang}</td>
                  <td className="border border-slate-800 px-2 py-1 text-slate-700">
                    {it.spesifikasi || '-'}
                  </td>
                  <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                    {formatNumber(it.volume)}
                  </td>
                  <td className="border border-slate-800 px-2 py-1 text-center">{it.satuan}</td>
                  <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                    {formatRupiah(it.hargaSatuan)}
                  </td>
                  <td className="border border-slate-800 px-2 py-1 text-right font-mono-num font-semibold">
                    {formatRupiah(
                      Math.round((Number(it.volume) || 0) * (Number(it.hargaSatuan) || 0))
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-bold">
                <td colSpan={6} className="border border-slate-800 px-2 py-1.5 text-right">
                  JUMLAH HARGA NOTA / PEMESANAN (
                  {tx.taxConfig.priceMode === 'INCLUDING_PPN' ? 'Termasuk PPN' : 'Sebelum PPN'})
                </td>
                <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                  {formatRupiah(bd.subtotalItems)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Nominal & Perhitungan Pajak */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6 print-break-inside-avoid">
          <div className="flex flex-col justify-between border border-slate-800 p-3 bg-slate-50">
            <div>
              <div className="text-[11px] font-semibold text-slate-700 uppercase">
                Nilai Bruto Kwitansi
              </div>
              <div className="text-xl font-bold font-mono-num text-slate-950 mt-1">
                {formatRupiah(bd.bruto)}
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-slate-300 text-[10px] text-slate-700">
              <div>
                Netto Diterima Penyedia:{' '}
                <span className="font-mono-num font-bold text-slate-950">
                  {formatRupiah(bd.nettoDibayar)}
                </span>
              </div>
              {tx.catatan && <div className="mt-1 italic">Catatan: {tx.catatan}</div>}
            </div>
          </div>

          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100">
                <th colSpan={2} className="border border-slate-800 px-2 py-1 text-left font-bold">
                  Perhitungan Pemungutan / Pemotongan Pajak
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-slate-800 px-2 py-1">Dasar Pengenaan Pajak (DPP)</td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                  {formatRupiah(bd.dpp)}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-800 px-2 py-1">
                  PPN ({tx.taxConfig.ppnEnabled ? `${tx.taxConfig.ppnRate}%` : '0%'})
                </td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                  {formatRupiah(bd.ppnAmount)}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-800 px-2 py-1">
                  PPh Pasal 21 ({tx.taxConfig.pph21Enabled ? `${tx.taxConfig.pph21Rate}%` : '0%'})
                </td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                  {formatRupiah(bd.pph21Amount)}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-800 px-2 py-1">
                  PPh Pasal 22 ({tx.taxConfig.pph22Enabled ? `${tx.taxConfig.pph22Rate}%` : '0%'})
                </td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                  {formatRupiah(bd.pph22Amount)}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-800 px-2 py-1">
                  PPh Pasal 23 ({tx.taxConfig.pph23Enabled ? `${tx.taxConfig.pph23Rate}%` : '0%'})
                </td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                  {formatRupiah(bd.pph23Amount)}
                </td>
              </tr>
              <tr className="bg-slate-50 font-bold">
                <td className="border border-slate-800 px-2 py-1">Total Pajak Dipungut</td>
                <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                  {formatRupiah(bd.totalPajak)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Blok Tanda Tangan Resmi 3 Kolom + Materai */}
        <div className="print-break-inside-avoid">
          <div className="flex justify-end mb-2">
            <p className="text-xs">
              {settings.tempatTandaTangan}, {formatDateID(tx.tanggal)}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-6 text-center text-xs">
            <div>
              <p>Setuju Dibayar,</p>
              <p className="text-slate-700">Kepala {settings.namaSekolah}</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{settings.kepalaSekolahNama}</p>
              <p className="text-[10px] font-mono-num">NIP. {settings.kepalaSekolahNip}</p>
            </div>

            <div>
              <p>Lunas Dibayar Tanggal {formatDateID(tx.tanggal)},</p>
              <p className="text-slate-700">Bendahara Pengeluaran</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{settings.bendaharaNama}</p>
              <p className="text-[10px] font-mono-num">NIP. {settings.bendaharaNip}</p>
            </div>

            <div>
              <p>Yang Menerima,</p>
              <p className="text-slate-700 truncate">{tx.rekananNama}</p>
              <div className="h-16 flex items-center justify-center">
                {needsMaterai && (
                  <div className="border border-dashed border-slate-400 px-2.5 py-1 text-[9px] text-slate-500">
                    Materai Rp 10.000
                  </div>
                )}
              </div>
              <p className="font-bold underline underline-offset-2">
                {pihak1Nama || '...........................................'}
              </p>
              <p className="text-[10px] text-slate-600">Nama Terang &amp; Cap Toko</p>
            </div>
          </div>
        </div>

        {includeNotaAttachment &&
          docMode !== 'PAKET' &&
          renderNotaAttachmentSection(tx, false)}

        {appCustomization?.footerCatatanCetak && (
          <div className="mt-5 pt-2 border-t border-slate-300 text-[10px] text-slate-600 italic text-center">
            {appCustomization.footerCatatanCetak}
          </div>
        )}
      </div>
    );
  };

  // Document 5 (Embedded or Standalone Sheet): Lampiran Foto / Scan Nota Asli Pembelian
  const renderNotaAttachmentSection = (tx: TransactionRecord, standaloneSheet: boolean) => {
    const notaPhotos = getTransactionNotaPhotos(tx);
    const pm = tx.pemesanan || {};
    const sp = tx.suratPenerimaan || {};
    const bs = tx.bast || {};
    const bd = getTransactionBreakdown(tx);
    const rabInfo = getRabLabelInfo(rabCategories, tx.rabCategoryId, tx.rabSubItemId);
    const fallbackSeq =
      extractSeqNumber(tx.noKwitansi, settings.tahunAnggaran) ||
      extractSeqNumber(tx.noBukti, settings.tahunAnggaran) ||
      1;
    const nomorSp =
      pm.nomorPesanan?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'SP', settings, pm.tanggalPesanan || tx.tanggal);
    const nomorBapb =
      sp.nomorSurat?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'BAPB', settings, sp.tanggalTerima || tx.tanggal);
    const nomorBast =
      bs.nomorBast?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'BAST', settings, bs.tanggalBast || sp.tanggalTerima || tx.tanggal);

    if (notaPhotos.length === 0) {
      if (!canEdit) return null;
      return (
        <div
          key={`${tx.id}-nota-empty`}
          className={`no-print ${
            standaloneSheet
              ? 'mt-8 bg-white border border-slate-300 rounded-xl p-6'
              : 'mt-6 pt-4 border-t border-dashed border-slate-300'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border border-dashed border-slate-300 bg-slate-50 rounded-lg p-4">
            <div className="text-xs text-slate-600">
              <span className="font-semibold text-slate-800 block">
                Lampiran Foto / Scan Nota Pembelian Asli belum diunggah
              </span>
              Unggah foto nota toko agar ikut tercetak bersama Form Pemesanan, BAPB, dan BAST.
            </div>
            <button
              type="button"
              onClick={() => {
                setEditTab('NOTA');
                setIsFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-lg whitespace-nowrap"
            >
              <FileImage className="w-3.5 h-3.5" />
              <span>Unggah Foto Nota</span>
            </button>
          </div>
        </div>
      );
    }

    const innerGrid = (
      <div
        className={`grid gap-4 ${
          notaPhotos.length === 1 ? 'grid-cols-1 max-w-xl mx-auto' : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        {notaPhotos.map((ph, idx) => (
          <div
            key={ph.id}
            className="border border-slate-800 bg-slate-50 rounded-lg p-3 flex flex-col justify-between print-break-inside-avoid"
          >
            <div
              className={`bg-white border border-slate-200 rounded overflow-hidden flex items-center justify-center ${
                standaloneSheet ? 'h-80' : 'h-64'
              }`}
            >
              <img
                src={ph.dataUrl}
                alt={ph.caption || `Lampiran Foto Nota ${idx + 1}`}
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="mt-2 text-[11px] text-slate-900">
              <span className="font-bold font-mono-num">Nota {idx + 1}:</span>{' '}
              <span>{ph.caption || `Bukti Nota Pembelian (${tx.rekananNama})`}</span>
            </div>
          </div>
        ))}
      </div>
    );

    if (!standaloneSheet) {
      return (
        <div
          key={`${tx.id}-nota-inline`}
          className="mt-6 pt-4 border-t-2 border-slate-800 print-break-inside-avoid"
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-slate-900">
                Lampiran Foto / Scan Nota Pembelian Asli ({notaPhotos.length} Berkas)
              </div>
              <div className="text-[11px] text-slate-600 font-mono-num">
                No. Nota: {tx.noNotaToko || '-'} · Kwitansi: {tx.noKwitansi} · Toko: {tx.rekananNama} · Nilai: {formatRupiah(bd.bruto)}
              </div>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setEditTab('NOTA');
                  setIsFormOpen(true);
                }}
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg"
              >
                <FileImage className="w-3.5 h-3.5" />
                <span>Kelola Foto Nota</span>
              </button>
            )}
          </div>
          {innerGrid}
        </div>
      );
    }

    return (
      <div
        key={`${tx.id}-nota-sheet`}
        className="mt-8 print-page-break bg-white border border-slate-300 rounded-xl p-8 print-document text-slate-950"
      >
        <PrintHeader
          settings={settings}
          documentTitle="LAMPIRAN FOTO / SCAN NOTA PEMBELIAN ASLI"
          documentSubtitle={`Ref. Nota: ${tx.noNotaToko || '-'} · No. Kwitansi: ${tx.noKwitansi} · Pos RAB: ${rabInfo.fullLabel}`}
        />

        <div className="border border-slate-800 bg-slate-50 px-3 py-2.5 text-xs mb-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
          <div>
            <span className="text-slate-600">Toko / Penyedia:</span>{' '}
            <span className="font-bold">{tx.rekananNama}</span>
          </div>
          <div>
            <span className="text-slate-600">Tanggal & Nilai Bruto:</span>{' '}
            <span className="font-mono-num font-bold">
              {formatDateID(tx.tanggal)} · {formatRupiah(bd.bruto)}
            </span>
          </div>
          <div>
            <span className="text-slate-600">Ref. SP / BAPB:</span>{' '}
            <span className="font-mono-num font-semibold">
              {nomorSp} · {nomorBapb}
            </span>
          </div>
          <div>
            <span className="text-slate-600">Ref. BAST / BKU:</span>{' '}
            <span className="font-mono-num font-semibold">
              {nomorBast} · {tx.noBukti}
            </span>
          </div>
          <div className="sm:col-span-2">
            <span className="text-slate-600">Uraian Pengadaan:</span>{' '}
            <span className="font-medium">{tx.uraian}</span>
          </div>
        </div>

        <div className="flex items-center justify-between mb-3">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-900">
            Bukti Foto / Scan Nota Toko ({notaPhotos.length} Lampiran)
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditTab('NOTA');
                setIsFormOpen(true);
              }}
              className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg"
            >
              <FileImage className="w-3.5 h-3.5" />
              <span>Kelola Foto Nota</span>
            </button>
          )}
        </div>

        {innerGrid}

        {appCustomization?.footerCatatanCetak && (
          <div className="mt-5 pt-2 border-t border-slate-300 text-[10px] text-slate-600 italic text-center">
            {appCustomization.footerCatatanCetak}
          </div>
        )}
      </div>
    );
  };

  const renderTransactionBundle = (tx: TransactionRecord, isFirstInBatch: boolean) => {
    if (docMode === 'PESANAN') {
      return renderSuratPemesanan(tx, !isFirstInBatch);
    }
    if (docMode === 'BAPB') {
      return renderSingleBapb(tx, !isFirstInBatch);
    }
    if (docMode === 'BAST') {
      return renderBast(tx, !isFirstInBatch);
    }
    if (docMode === 'INVOICE') {
      return renderSupplierInvoice(tx, !isFirstInBatch);
    }
    if (docMode === 'KWITANSI') {
      return renderKwitansiOtomatis(tx, !isFirstInBatch);
    }
    // PAKET LENGKAP: SP -> BAPB + Foto -> BAST -> Invoice Suplayer -> Kwitansi Otomatis -> Lampiran Foto Nota Asli
    return (
      <React.Fragment key={`${tx.id}-paket`}>
        {renderSuratPemesanan(tx, !isFirstInBatch)}
        {renderSingleBapb(tx, true)}
        {renderBast(tx, true)}
        {renderSupplierInvoice(tx, true)}
        {renderKwitansiOtomatis(tx, true)}
        {includeNotaAttachment && renderNotaAttachmentSection(tx, true)}
      </React.Fragment>
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 no-print space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900">
              Form Pemesanan, BAPB, BAST, Invoice Suplayer &amp; Kwitansi Otomatis
            </h1>
            <p className="text-xs text-slate-500">
              Lengkapi dan cetak Surat Pemesanan (SP), BAPB + foto dokumentasi, BAST, Invoice Suplayer / Toko Bangunan siap edit &amp; cetak, serta Kwitansi otomatis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canEdit && purchaseList.length > 0 && onRenumberTransactions && (
              <button
                type="button"
                onClick={onRenumberTransactions}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
                title="Urutkan & rapikan nomor SP, BAPB, BAST, dan Kwitansi secara kronologis"
              >
                <ListOrdered className="w-3.5 h-3.5 text-teal-700" />
                <span>Rapikan Nomor Urut</span>
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={onAddPurchaseTransaction}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buat Pesanan Baru</span>
              </button>
            )}
            {canEdit && activeTx && (
              <>
                <button
                  type="button"
                  onClick={() => setIsFormOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    isFormOpen
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>{isFormOpen ? 'Tutup Form Dokumen' : 'Isi / Edit Form Dokumen'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEditTransaction(activeTx)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Item & Pajak</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setPrintAllMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                printAllMode
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>
                {printAllMode ? `Semua (${purchaseList.length})` : '1 Pengadaan'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={purchaseList.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Siap Pakai (A4)</span>
            </button>
          </div>
        </div>

        {/* Document Type Selector Tabs + Transaction Selector */}
        <div className="pt-2 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setDocMode('PESANAN')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                docMode === 'PESANAN'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>1. Form Pemesanan (SP)</span>
            </button>
            <button
              type="button"
              onClick={() => setDocMode('BAPB')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                docMode === 'BAPB'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PackageCheck className="w-3.5 h-3.5" />
              <span>2. Berita Acara Penerimaan (BAPB)</span>
            </button>
            <button
              type="button"
              onClick={() => setDocMode('BAST')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                docMode === 'BAST'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSignature className="w-3.5 h-3.5" />
              <span>3. BAST</span>
            </button>
            <button
              type="button"
              onClick={() => setDocMode('INVOICE')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                docMode === 'INVOICE'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>4. Invoice Suplayer</span>
            </button>
            <button
              type="button"
              onClick={() => setDocMode('KWITANSI')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                docMode === 'KWITANSI'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ReceiptText className="w-3.5 h-3.5" />
              <span>5. Kwitansi Otomatis</span>
            </button>
            <button
              type="button"
              onClick={() => setDocMode('PAKET')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                docMode === 'PAKET'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Paket Lengkap (+ Invoice)</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={includeNotaAttachment}
                onChange={(e) => setIncludeNotaAttachment(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>
                Sertakan Foto Nota ({activeTx ? getTransactionNotaPhotos(activeTx).length : 0})
              </span>
            </label>

            {!printAllMode && purchaseList.length > 0 && (
              <div className="flex items-center gap-2 min-w-0 flex-1 lg:max-w-md">
                <label className="text-xs font-semibold text-slate-700 shrink-0 whitespace-nowrap">
                  Pengadaan:
                </label>
                <select
                  value={activeTx?.id || ''}
                  onChange={(e) => onSelectTxId(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {purchaseList.map((tx) => {
                    const fotoCount = tx.suratPenerimaan?.fotoDokumentasi?.length || 0;
                    const notaCount = getTransactionNotaPhotos(tx).length;
                    const tag = getTransactionJenisLabel(tx);
                    return (
                      <option key={tx.id} value={tx.id}>
                        [{tag}] {tx.noBukti} — {formatDateID(tx.tanggal)} — {tx.rekananNama} ({tx.items.length} item · {fotoCount} foto · {notaCount} nota)
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inline Editable Form Panel (Form Pemesanan, BAPB & Foto, BAST, Foto Nota) */}
      {isFormOpen && canEdit && activeTx && (
        <form
          onSubmit={handleSaveInlineDocs}
          className="no-print bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-display font-bold text-slate-900">
                Formulir Pengadaan Barang & Jasa — {activeTx.noBukti} ({activeTx.rekananNama})
              </h2>
              <p className="text-xs text-slate-500">
                Lengkapi data Surat Pemesanan, BAPB & Foto Dokumentasi, BAST, dan Lampiran Foto Nota lalu klik Simpan.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setEditTab('PESANAN')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    editTab === 'PESANAN'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  1. Form Pemesanan
                </button>
                <button
                  type="button"
                  onClick={() => setEditTab('BAPB')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    editTab === 'BAPB'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  2. BAPB & Foto ({bapbDraft.fotoDokumentasi.length})
                </button>
                <button
                  type="button"
                  onClick={() => setEditTab('BAST')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    editTab === 'BAST'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  3. Data BAST
                </button>
                <button
                  type="button"
                  onClick={() => setEditTab('INVOICE')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    editTab === 'INVOICE'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  4. Invoice Suplayer
                </button>
                <button
                  type="button"
                  onClick={() => setEditTab('NOTA')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    editTab === 'NOTA'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  5. Foto Nota ({notaDraft.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
                aria-label="Tutup form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {formNotice && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{formNotice}</span>
              </div>
            )}
            {formError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-lg">
                {formError}
              </div>
            )}

            {editTab === 'PESANAN' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nomor Surat Pemesanan (SP)
                  </label>
                  <input
                    type="text"
                    value={orderDraft.nomorPesanan || ''}
                    onChange={(e) =>
                      setOrderDraft((p) => ({ ...p, nomorPesanan: e.target.value }))
                    }
                    className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanggal Pemesanan
                  </label>
                  <input
                    type="date"
                    value={orderDraft.tanggalPesanan || ''}
                    onChange={(e) =>
                      setOrderDraft((p) => ({ ...p, tanggalPesanan: e.target.value }))
                    }
                    className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Batas Waktu Kirim / Selesai
                  </label>
                  <input
                    type="date"
                    value={orderDraft.batasWaktuKirim || ''}
                    onChange={(e) =>
                      setOrderDraft((p) => ({ ...p, batasWaktuKirim: e.target.value }))
                    }
                    className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Pejabat Pemesan (Nama)
                  </label>
                  <input
                    type="text"
                    value={orderDraft.namaPemesan || ''}
                    onChange={(e) =>
                      setOrderDraft((p) => ({ ...p, namaPemesan: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NIP Pemesan</label>
                  <input
                    type="text"
                    value={orderDraft.nipPemesan || ''}
                    onChange={(e) =>
                      setOrderDraft((p) => ({ ...p, nipPemesan: e.target.value }))
                    }
                    className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jabatan Pemesan
                  </label>
                  <input
                    type="text"
                    value={orderDraft.jabatanPemesan || ''}
                    onChange={(e) =>
                      setOrderDraft((p) => ({ ...p, jabatanPemesan: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Lokasi Pengiriman / Pelaksanaan Jasa
                  </label>
                  <input
                    type="text"
                    value={orderDraft.lokasiPengiriman || ''}
                    onChange={(e) =>
                      setOrderDraft((p) => ({ ...p, lokasiPengiriman: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Syarat Pembayaran
                  </label>
                  <input
                    type="text"
                    value={orderDraft.syaratPembayaran || ''}
                    onChange={(e) =>
                      setOrderDraft((p) => ({ ...p, syaratPembayaran: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Catatan / Instruksi Pemesanan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={orderDraft.catatanPesanan || ''}
                    onChange={(e) =>
                      setOrderDraft((p) => ({ ...p, catatanPesanan: e.target.value }))
                    }
                    placeholder="Contoh: Barang dikirim dalam kondisi baru dan disertai faktur asli."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            )}

            {editTab === 'BAPB' && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Nomor BAPB</label>
                    <input
                      type="text"
                      value={bapbDraft.nomorSurat}
                      onChange={(e) =>
                        setBapbDraft((p) => ({ ...p, nomorSurat: e.target.value }))
                      }
                      className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tanggal Diterima
                    </label>
                    <input
                      type="date"
                      value={bapbDraft.tanggalTerima}
                      onChange={(e) =>
                        setBapbDraft((p) => ({ ...p, tanggalTerima: e.target.value }))
                      }
                      className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Pengirim / Kurir Toko
                    </label>
                    <input
                      type="text"
                      value={bapbDraft.namaPengirimToko}
                      onChange={(e) =>
                        setBapbDraft((p) => ({ ...p, namaPengirimToko: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Hasil Pemeriksaan Fisik
                    </label>
                    <select
                      value={bapbDraft.kondisiBarang}
                      onChange={(e) =>
                        setBapbDraft((p) => ({
                          ...p,
                          kondisiBarang: e.target.value as KondisiBarangStatus,
                        }))
                      }
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="BAIK_LENGKAP">Baik, Lengkap & Sesuai Nota</option>
                      <option value="BAIK_CATATAN">Diterima Dengan Catatan</option>
                      <option value="SEBAGIAN">Diterima Sebagian (Susulan)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Lokasi Penyerahan
                    </label>
                    <input
                      type="text"
                      value={bapbDraft.lokasiPenyerahan}
                      onChange={(e) =>
                        setBapbDraft((p) => ({ ...p, lokasiPenyerahan: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Penerima / Pemeriksa
                    </label>
                    <input
                      type="text"
                      value={bapbDraft.namaPenerima}
                      onChange={(e) =>
                        setBapbDraft((p) => ({ ...p, namaPenerima: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">NIP Penerima</label>
                    <input
                      type="text"
                      value={bapbDraft.nipPenerima}
                      onChange={(e) =>
                        setBapbDraft((p) => ({ ...p, nipPenerima: e.target.value }))
                      }
                      className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jabatan Penerima
                    </label>
                    <input
                      type="text"
                      value={bapbDraft.jabatanPenerima}
                      onChange={(e) =>
                        setBapbDraft((p) => ({ ...p, jabatanPenerima: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Catatan Penerimaan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={bapbDraft.catatanPenerimaan}
                      onChange={(e) =>
                        setBapbDraft((p) => ({ ...p, catatanPenerimaan: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      Foto Dokumentasi Penerimaan ({bapbDraft.fotoDokumentasi.length}/8)
                    </span>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer">
                      <Camera className="w-3.5 h-3.5" />
                      <span>Unggah Foto Dokumentasi</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        onChange={handleDocPhotoUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                  {bapbDraft.fotoDokumentasi.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {bapbDraft.fotoDokumentasi.map((ph, idx) => (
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
                              onClick={() =>
                                setBapbDraft((p) => ({
                                  ...p,
                                  fotoDokumentasi: p.fotoDokumentasi.filter((x) => x.id !== ph.id),
                                }))
                              }
                              className="absolute top-1 right-1 p-1 bg-white/90 text-red-600 hover:bg-red-50 rounded border border-slate-200"
                              title="Hapus foto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={ph.caption}
                            onChange={(e) =>
                              setBapbDraft((p) => ({
                                ...p,
                                fotoDokumentasi: p.fotoDokumentasi.map((x) =>
                                  x.id === ph.id ? { ...x, caption: e.target.value } : x
                                ),
                              }))
                            }
                            placeholder={`Keterangan Foto ${idx + 1}`}
                            className="w-full px-2 py-1 text-[11px] bg-white border border-slate-300 rounded"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {editTab === 'BAST' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nomor BAST</label>
                  <input
                    type="text"
                    value={bastDraft.nomorBast || ''}
                    onChange={(e) =>
                      setBastDraft((p) => ({ ...p, nomorBast: e.target.value }))
                    }
                    className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal BAST</label>
                  <input
                    type="date"
                    value={bastDraft.tanggalBast || ''}
                    onChange={(e) =>
                      setBastDraft((p) => ({ ...p, tanggalBast: e.target.value }))
                    }
                    className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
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
                    value={bastDraft.persentaseSelesai ?? 100}
                    onChange={(e) =>
                      setBastDraft((p) => ({
                        ...p,
                        persentaseSelesai: Math.min(
                          100,
                          Math.max(0, parseFloat(e.target.value) || 0)
                        ),
                      }))
                    }
                    className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Lokasi Serah Terima
                  </label>
                  <input
                    type="text"
                    value={bastDraft.lokasiSerahTerima || ''}
                    onChange={(e) =>
                      setBastDraft((p) => ({ ...p, lokasiSerahTerima: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Dasar Surat Pesanan / SPK / Kontrak
                  </label>
                  <input
                    type="text"
                    value={bastDraft.dasarKontrak || ''}
                    onChange={(e) =>
                      setBastDraft((p) => ({ ...p, dasarKontrak: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Pihak Pertama (Penyedia)
                  </label>
                  <input
                    type="text"
                    value={bastDraft.namaPihakPertama || ''}
                    onChange={(e) =>
                      setBastDraft((p) => ({ ...p, namaPihakPertama: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jabatan Pihak Pertama
                  </label>
                  <input
                    type="text"
                    value={bastDraft.jabatanPihakPertama || ''}
                    onChange={(e) =>
                      setBastDraft((p) => ({ ...p, jabatanPihakPertama: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Pihak Kedua (Sekolah/PPK)
                  </label>
                  <input
                    type="text"
                    value={bastDraft.namaPihakKedua || ''}
                    onChange={(e) =>
                      setBastDraft((p) => ({ ...p, namaPihakKedua: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    NIP Pihak Kedua
                  </label>
                  <input
                    type="text"
                    value={bastDraft.nipPihakKedua || ''}
                    onChange={(e) =>
                      setBastDraft((p) => ({ ...p, nipPihakKedua: e.target.value }))
                    }
                    className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jabatan Pihak Kedua
                  </label>
                  <input
                    type="text"
                    value={bastDraft.jabatanPihakKedua || ''}
                    onChange={(e) =>
                      setBastDraft((p) => ({ ...p, jabatanPihakKedua: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Catatan Serah Terima / BAST (Opsional)
                  </label>
                  <input
                    type="text"
                    value={bastDraft.catatanBast || ''}
                    onChange={(e) =>
                      setBastDraft((p) => ({ ...p, catatanBast: e.target.value }))
                    }
                    placeholder="Contoh: Seluruh barang/jasa telah diuji fungsi dan siap digunakan."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            )}

            {editTab === 'INVOICE' && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nomor Invoice / Faktur Toko
                    </label>
                    <input
                      type="text"
                      value={invoiceDraft.nomorInvoice || ''}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({ ...p, nomorInvoice: e.target.value }))
                      }
                      placeholder="INV/2026/001"
                      className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tanggal Invoice
                    </label>
                    <input
                      type="date"
                      value={invoiceDraft.tanggalInvoice || ''}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({ ...p, tanggalInvoice: e.target.value }))
                      }
                      className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tanggal Jatuh Tempo
                    </label>
                    <input
                      type="date"
                      value={invoiceDraft.jatuhTempo || ''}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({ ...p, jatuhTempo: e.target.value }))
                      }
                      className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Status Pembayaran Invoice
                    </label>
                    <select
                      value={invoiceDraft.statusPembayaran || 'LUNAS'}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({
                          ...p,
                          statusPembayaran: e.target.value as InvoicePaymentStatus,
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="LUNAS">LUNAS</option>
                      <option value="TERMIN">PEMBAYARAN TERMIN</option>
                      <option value="BELUM_LUNAS">BELUM LUNAS</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Suplayer / Toko Bangunan
                    </label>
                    <input
                      type="text"
                      value={invoiceDraft.namaToko || ''}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({ ...p, namaToko: e.target.value }))
                      }
                      placeholder="Contoh: TB. Sumber Jaya Material"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Alamat Lengkap Toko / Suplayer
                    </label>
                    <input
                      type="text"
                      value={invoiceDraft.alamatToko || ''}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({ ...p, alamatToko: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Telepon / WA Toko
                    </label>
                    <input
                      type="text"
                      value={invoiceDraft.teleponToko || ''}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({ ...p, teleponToko: e.target.value }))
                      }
                      placeholder="0812xxxx"
                      className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      NPWP / Status PKP Toko
                    </label>
                    <input
                      type="text"
                      value={invoiceDraft.npwpToko || ''}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({ ...p, npwpToko: e.target.value }))
                      }
                      className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Pemilik / Kasir / Sales Toko
                    </label>
                    <input
                      type="text"
                      value={invoiceDraft.namaPemilikSales || ''}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({ ...p, namaPemilikSales: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jabatan Penandatangan Toko
                    </label>
                    <input
                      type="text"
                      value={invoiceDraft.jabatanSales || ''}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({ ...p, jabatanSales: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      No. Rekening Pembayaran Toko (Opsional)
                    </label>
                    <input
                      type="text"
                      value={invoiceDraft.rekeningToko || ''}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({ ...p, rekeningToko: e.target.value }))
                      }
                      placeholder="Contoh: Bank BRI 0123-01-004567-50-1 a.n. TB Sumber Jaya"
                      className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Diskon / Potongan Toko (Rp)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={invoiceDraft.diskon ?? 0}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({
                          ...p,
                          diskon: Math.max(0, parseFloat(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Ongkos Kirim / Antar (Rp)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={invoiceDraft.ongkosKirim ?? 0}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({
                          ...p,
                          ongkosKirim: Math.max(0, parseFloat(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Catatan / Syarat Tambahan Invoice (Opsional)
                    </label>
                    <input
                      type="text"
                      value={invoiceDraft.catatanInvoice || ''}
                      onChange={(e) =>
                        setInvoiceDraft((p) => ({ ...p, catatanInvoice: e.target.value }))
                      }
                      placeholder="Contoh: Barang yang sudah dibeli sesuai pesanan tidak dapat dikembalikan kecuali cacat produksi."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>

                  {/* Upload / Ganti Logo Toko pada Kop Invoice */}
                  <div className="sm:col-span-4 p-3 rounded-lg border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {invoiceDraft.logoTokoDataUrl ? (
                        <img
                          src={invoiceDraft.logoTokoDataUrl}
                          alt="Logo Toko"
                          className="w-14 h-14 object-contain border border-slate-300 rounded bg-white p-1 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 border border-dashed border-slate-400 rounded bg-white flex flex-col items-center justify-center text-center p-1 shrink-0">
                          <Building2 className="w-4 h-4 text-slate-400 mb-0.5" />
                          <span className="text-[8px] font-bold uppercase text-slate-400">
                            LOGO TOKO
                          </span>
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800">
                          Logo Toko / Suplayer (Kop Invoice)
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Unggah logo toko bangunan atau suplayer (PNG/JPG/WebP) agar tercetak di kop sebelah kiri Invoice.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {invoiceDraft.logoTokoDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setInvoiceDraft((p) => ({ ...p, logoTokoDataUrl: undefined }))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white hover:bg-red-50 border border-red-200 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus Logo</span>
                        </button>
                      )}
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer">
                        <FileImage className="w-3.5 h-3.5" />
                        <span>
                          {invoiceDraft.logoTokoDataUrl ? 'Ganti Logo Toko' : 'Unggah Logo Toko'}
                        </span>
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

                {/* Editor Item Barang & Harga Langsung untuk Invoice */}
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-800 block">
                        Rincian Barang &amp; Harga pada Invoice
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Edit langsung nama barang, volume, satuan, atau harga satuan jika perlu disesuaikan dengan faktur toko.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setInvoiceItemsDraft((prev) => [
                          ...prev,
                          {
                            id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            namaBarang: '',
                            spesifikasi: '',
                            volume: 1,
                            satuan: 'Sak',
                            hargaSatuan: 0,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Baris Barang</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700">
                          <th className="px-2 py-2 text-left">Nama Barang / Material</th>
                          <th className="px-2 py-2 text-left">Spesifikasi / Merk</th>
                          <th className="px-2 py-2 text-right w-20">Vol</th>
                          <th className="px-2 py-2 text-left w-24">Satuan</th>
                          <th className="px-2 py-2 text-right w-32">Harga Satuan</th>
                          <th className="px-2 py-2 text-right w-32">Jumlah</th>
                          <th className="px-2 py-2 text-center w-10">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {invoiceItemsDraft.map((it) => {
                          const rowTotal = Math.round(
                            (Number(it.volume) || 0) * (Number(it.hargaSatuan) || 0)
                          );
                          return (
                            <tr key={it.id} className="bg-white">
                              <td className="p-1.5">
                                <input
                                  type="text"
                                  value={it.namaBarang}
                                  onChange={(e) =>
                                    setInvoiceItemsDraft((prev) =>
                                      prev.map((row) =>
                                        row.id === it.id
                                          ? { ...row, namaBarang: e.target.value }
                                          : row
                                      )
                                    )
                                  }
                                  placeholder="Semen / Besi / Cat..."
                                  className="w-full px-2 py-1 border border-slate-300 rounded"
                                />
                              </td>
                              <td className="p-1.5">
                                <input
                                  type="text"
                                  value={it.spesifikasi}
                                  onChange={(e) =>
                                    setInvoiceItemsDraft((prev) =>
                                      prev.map((row) =>
                                        row.id === it.id
                                          ? { ...row, spesifikasi: e.target.value }
                                          : row
                                      )
                                    )
                                  }
                                  placeholder="50 kg / SNI..."
                                  className="w-full px-2 py-1 border border-slate-300 rounded"
                                />
                              </td>
                              <td className="p-1.5">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={it.volume}
                                  onChange={(e) =>
                                    setInvoiceItemsDraft((prev) =>
                                      prev.map((row) =>
                                        row.id === it.id
                                          ? { ...row, volume: parseFloat(e.target.value) || 0 }
                                          : row
                                      )
                                    )
                                  }
                                  className="w-full px-2 py-1 text-right font-mono-num border border-slate-300 rounded"
                                />
                              </td>
                              <td className="p-1.5">
                                <input
                                  type="text"
                                  value={it.satuan}
                                  onChange={(e) =>
                                    setInvoiceItemsDraft((prev) =>
                                      prev.map((row) =>
                                        row.id === it.id ? { ...row, satuan: e.target.value } : row
                                      )
                                    )
                                  }
                                  className="w-full px-2 py-1 border border-slate-300 rounded"
                                />
                              </td>
                              <td className="p-1.5">
                                <input
                                  type="number"
                                  min="0"
                                  value={it.hargaSatuan}
                                  onChange={(e) =>
                                    setInvoiceItemsDraft((prev) =>
                                      prev.map((row) =>
                                        row.id === it.id
                                          ? {
                                              ...row,
                                              hargaSatuan: parseFloat(e.target.value) || 0,
                                            }
                                          : row
                                      )
                                    )
                                  }
                                  className="w-full px-2 py-1 text-right font-mono-num border border-slate-300 rounded"
                                />
                              </td>
                              <td className="p-1.5 text-right font-mono-num font-semibold text-slate-900">
                                {formatRupiah(rowTotal)}
                              </td>
                              <td className="p-1.5 text-center">
                                <button
                                  type="button"
                                  disabled={invoiceItemsDraft.length <= 1}
                                  onClick={() =>
                                    setInvoiceItemsDraft((prev) =>
                                      prev.length <= 1 ? prev : prev.filter((r) => r.id !== it.id)
                                    )
                                  }
                                  className="p-1 text-red-600 hover:bg-red-50 disabled:opacity-30 rounded"
                                  title="Hapus baris"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {editTab === 'NOTA' && (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div>
                    <span className="font-semibold text-slate-800 block">
                      Lampiran Foto / Scan Nota Toko ({notaDraft.length}/6)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Foto nota yang diunggah akan otomatis ikut dicetak pada Form Pengadaan, Kwitansi, dan Laporan Nota Pembelian.
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer whitespace-nowrap">
                    <FileImage className="w-3.5 h-3.5" />
                    <span>Unggah Foto Nota</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      onChange={handleNotaPhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {notaDraft.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {notaDraft.map((ph, idx) => (
                      <div
                        key={ph.id}
                        className="border border-slate-200 rounded-lg p-2.5 bg-slate-50 space-y-2"
                      >
                        <div className="relative h-36 bg-white border border-slate-200 rounded overflow-hidden flex items-center justify-center">
                          <img
                            src={ph.dataUrl}
                            alt={ph.caption || `Foto Nota ${idx + 1}`}
                            className="max-h-full max-w-full object-contain"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setNotaDraft((p) => p.filter((x) => x.id !== ph.id))
                            }
                            className="absolute top-1 right-1 p-1 bg-white/90 text-red-600 hover:bg-red-50 rounded border border-slate-200"
                            title="Hapus foto nota"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={ph.caption}
                          onChange={(e) =>
                            setNotaDraft((p) =>
                              p.map((x) =>
                                x.id === ph.id ? { ...x, caption: e.target.value } : x
                              )
                            )
                          }
                          placeholder={`Keterangan Nota ${idx + 1}`}
                          className="w-full px-2 py-1 text-[11px] bg-white border border-slate-300 rounded"
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border border-dashed border-slate-300 rounded-lg p-6 text-center text-slate-500">
                    Belum ada foto/scan nota toko yang dilampirkan. Klik &ldquo;Unggah Foto Nota&rdquo; untuk menambahkan hingga 6 foto nota (JPG/PNG).
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <span className="text-[11px] text-slate-500">
                Perubahan otomatis tersimpan ke server dan tersinkron ke perangkat lain.
              </span>
              <button
                type="submit"
                disabled={savingForm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingForm ? 'Menyimpan...' : 'Simpan Dokumen Pengadaan'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Document Render Area */}
      {purchaseList.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <PackageCheck className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-700">
            Belum ada transaksi pengadaan barang atau jasa yang tercatat.
          </p>
          <p className="text-xs text-slate-500">
            Buat pemesanan / pembelian barang atau jasa terlebih dahulu untuk mencetak Form Pemesanan, BAPB beserta foto dokumentasi, dan BAST.
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={onAddPurchaseTransaction}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Pemesanan Barang / Jasa</span>
            </button>
          )}
        </div>
      ) : printAllMode ? (
        <div>{purchaseList.map((tx, idx) => renderTransactionBundle(tx, idx === 0))}</div>
      ) : activeTx ? (
        renderTransactionBundle(activeTx, true)
      ) : null}
    </div>
  );
};
