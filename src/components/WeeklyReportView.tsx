import React, { useMemo, useState } from 'react';
import {
  Printer,
  Download,
  FileSpreadsheet,
  FileDown,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Landmark,
  Package,
  Users,
  Wrench,
} from 'lucide-react';
import { SchoolSettings, TransactionRecord } from '../types/lpj';
import {
  exportToCsv,
  formatDateID,
  formatDateShortID,
  formatNumber,
  formatRupiah,
  getTransactionBreakdown,
  getTransactionJenisLabel,
  getTransactionNotaPhotos,
} from '../utils/formatters';
import {
  WeeklyHonorWorkerRow,
  exportWeeklyReportToExcel,
  exportWeeklyReportToPdf,
} from '../utils/reportExports';
import { PrintHeader, PrintSignatureBlock } from './PrintHeader';

interface WeeklyReportViewProps {
  transactions: TransactionRecord[];
  settings: SchoolSettings;
}

/** Return Monday (start) and Sunday (end) YYYY-MM-DD of the ISO week containing `dateStr`. */
function getWeekBounds(dateStr: string): { start: string; end: string } {
  const parts = dateStr.split('-').map((n) => parseInt(n, 10));
  const d =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const fmt = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
  return { start: fmt(monday), end: fmt(sunday) };
}

function shiftDateDays(dateStr: string, days: number): string {
  const parts = dateStr.split('-').map((n) => parseInt(n, 10));
  const d =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2] + days)
      : new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export const WeeklyReportView: React.FC<WeeklyReportViewProps> = ({
  transactions,
  settings,
}) => {
  const availableWeeks = useMemo(() => {
    const map = new Map<string, { start: string; end: string; count: number }>();
    for (const tx of transactions) {
      const { start, end } = getWeekBounds(tx.tanggal);
      const existing = map.get(start);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(start, { start, end, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => (a.start < b.start ? 1 : -1));
  }, [transactions]);

  const [useCustomRange, setUseCustomRange] = useState(false);
  const [anchorDate, setAnchorDate] = useState<string>(
    () => availableWeeks[0]?.start || getWeekBounds(new Date().toISOString().slice(0, 10)).start
  );
  const [customStart, setCustomStart] = useState<string>(
    () => availableWeeks[0]?.start || getWeekBounds(new Date().toISOString().slice(0, 10)).start
  );
  const [customEnd, setCustomEnd] = useState<string>(
    () => availableWeeks[0]?.end || getWeekBounds(new Date().toISOString().slice(0, 10)).end
  );
  const [showItemDetails, setShowItemDetails] = useState(true);
  const [showAttachments, setShowAttachments] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const activeRange = useMemo(() => {
    if (useCustomRange) {
      const s = customStart || anchorDate;
      const e = customEnd && customEnd >= s ? customEnd : s;
      return { start: s, end: e };
    }
    return getWeekBounds(anchorDate);
  }, [useCustomRange, customStart, customEnd, anchorDate]);

  const weekLabel = useMemo(() => {
    return `${formatDateShortID(activeRange.start)} s.d. ${formatDateShortID(activeRange.end)}`;
  }, [activeRange]);

  const report = useMemo(() => {
    const sorted = [...transactions].sort((a, b) =>
      a.tanggal === b.tanggal
        ? a.noBukti.localeCompare(b.noBukti)
        : a.tanggal.localeCompare(b.tanggal)
    );

    let saldoAwalBank = 0;
    let saldoAwalTunai = 0;

    let totalDanaMasuk = 0;
    let totalTransferMasuk = 0;
    let totalAmbilBank = 0;

    let totalBarangBruto = 0;
    let totalBarangNetto = 0;
    let totalHonorBruto = 0;
    let totalHonorPph21 = 0;
    let totalHonorNetto = 0;
    let totalJasaOperasionalBruto = 0;
    let totalJasaOperasionalNetto = 0;

    let totalKeluarBruto = 0;
    let totalKeluarTransfer = 0;
    let totalKeluarTunai = 0;

    let totalPpn = 0;
    let totalPph = 0;
    let totalPajakSetor = 0;
    let totalPajakBelumSetor = 0;

    let saldoAkhirBank = 0;
    let saldoAkhirTunai = 0;

    const danaMasukTxs: TransactionRecord[] = [];
    const barangTxs: TransactionRecord[] = [];
    const honorTxs: TransactionRecord[] = [];
    const honorWorkers: WeeklyHonorWorkerRow[] = [];
    const tambahanTxs: TransactionRecord[] = [];
    const allWeekTxs: TransactionRecord[] = [];

    for (const tx of sorted) {
      const bd = getTransactionBreakdown(tx);
      const isBefore = tx.tanggal < activeRange.start;
      const isInWeek = tx.tanggal >= activeRange.start && tx.tanggal <= activeRange.end;

      const deltaBank =
        tx.direction === 'PENERIMAAN'
          ? tx.metodeBayar === 'TRANSFER_BANK'
            ? bd.bruto
            : 0
          : tx.metodeBayar === 'TRANSFER_BANK'
            ? -(tx.taxConfig.statusSetor === 'SUDAH_SETOR' ? bd.bruto : bd.nettoDibayar)
            : 0;
      const deltaTunai =
        tx.direction === 'PENERIMAAN'
          ? tx.metodeBayar === 'TUNAI'
            ? bd.bruto
            : 0
          : tx.metodeBayar === 'TUNAI'
            ? -(tx.taxConfig.statusSetor === 'SUDAH_SETOR' ? bd.bruto : bd.nettoDibayar)
            : 0;

      if (isBefore) {
        saldoAwalBank += deltaBank;
        saldoAwalTunai += deltaTunai;
        saldoAkhirBank += deltaBank;
        saldoAkhirTunai += deltaTunai;
        continue;
      }

      if (!isInWeek) continue;

      saldoAkhirBank += deltaBank;
      saldoAkhirTunai += deltaTunai;
      allWeekTxs.push(tx);

      if (tx.direction === 'PENERIMAAN') {
        totalDanaMasuk += bd.bruto;
        if (tx.metodeBayar === 'TUNAI') totalAmbilBank += bd.bruto;
        else totalTransferMasuk += bd.bruto;
        danaMasukTxs.push(tx);
      } else {
        const pph = bd.pph21Amount + bd.pph22Amount + bd.pph23Amount;
        totalKeluarBruto += bd.bruto;
        if (tx.metodeBayar === 'TRANSFER_BANK') totalKeluarTransfer += bd.bruto;
        else totalKeluarTunai += bd.bruto;

        totalPpn += bd.ppnAmount;
        totalPph += pph;
        if (tx.taxConfig.statusSetor === 'SUDAH_SETOR') {
          totalPajakSetor += bd.totalPajak;
        } else if (tx.taxConfig.statusSetor === 'BELUM_SETOR') {
          totalPajakBelumSetor += bd.totalPajak;
        }

        if (tx.jenisBelanja === 'MATERIAL') {
          totalBarangBruto += bd.bruto;
          totalBarangNetto += bd.nettoDibayar;
          barangTxs.push(tx);
        } else if (tx.jenisBelanja === 'UPAH') {
          totalHonorBruto += bd.bruto;
          totalHonorPph21 += bd.pph21Amount;
          totalHonorNetto += bd.nettoDibayar;
          honorTxs.push(tx);

          const pphRate = tx.taxConfig.pph21Enabled
            ? Number(tx.taxConfig.pph21Rate) || 0
            : 0;
          if (tx.upahRecipients && tx.upahRecipients.length > 0) {
            tx.upahRecipients.forEach((w) => {
              const wBruto = Math.round(
                (Number(w.jumlahHari) || 0) * (Number(w.upahHarian) || 0)
              );
              const wPph = Math.floor((wBruto * pphRate) / 100);
              honorWorkers.push({
                txId: tx.id,
                tanggal: tx.tanggal,
                noBukti: tx.noBukti,
                uraian: tx.uraian,
                metodeBayar: tx.metodeBayar,
                nama: w.nama,
                jabatan: w.jabatan,
                jumlahHari: w.jumlahHari,
                upahHarian: w.upahHarian,
                bruto: wBruto,
                pph21: wPph,
                netto: Math.max(0, wBruto - wPph),
                keterangan: w.keterangan || '',
              });
            });
          } else {
            tx.items.forEach((it) => {
              const iBruto = Math.round(
                (Number(it.volume) || 0) * (Number(it.hargaSatuan) || 0)
              );
              const iPph = Math.floor((iBruto * pphRate) / 100);
              honorWorkers.push({
                txId: tx.id,
                tanggal: tx.tanggal,
                noBukti: tx.noBukti,
                uraian: tx.uraian,
                metodeBayar: tx.metodeBayar,
                nama: it.namaBarang,
                jabatan: it.spesifikasi || 'Tenaga Kerja',
                jumlahHari: it.volume,
                upahHarian: it.hargaSatuan,
                bruto: iBruto,
                pph21: iPph,
                netto: Math.max(0, iBruto - iPph),
                keterangan: '',
              });
            });
          }
        } else {
          totalJasaOperasionalBruto += bd.bruto;
          totalJasaOperasionalNetto += bd.nettoDibayar;
          tambahanTxs.push(tx);
        }
      }
    }

    const saldoAwalTotal = saldoAwalBank + saldoAwalTunai;
    const saldoAkhirTotal = saldoAkhirBank + saldoAkhirTunai;

    return {
      saldoAwalTotal,
      saldoAwalBank,
      saldoAwalTunai,
      saldoAkhirTotal,
      saldoAkhirBank,
      saldoAkhirTunai,
      totalDanaMasuk,
      totalTransferMasuk,
      totalAmbilBank,
      totalBarangBruto,
      totalBarangNetto,
      totalHonorBruto,
      totalHonorPph21,
      totalHonorNetto,
      totalJasaOperasionalBruto,
      totalJasaOperasionalNetto,
      totalKeluarBruto,
      totalKeluarTransfer,
      totalKeluarTunai,
      totalPpn,
      totalPph,
      totalPajakSetor,
      totalPajakBelumSetor,
      danaMasukTxs,
      barangTxs,
      honorTxs,
      honorWorkers,
      tambahanTxs,
      allWeekTxs,
    };
  }, [transactions, activeRange]);

  const attachmentPhotos = useMemo(() => {
    return report.allWeekTxs.flatMap((tx) =>
      getTransactionNotaPhotos(tx).map((photo, idx, arr) => ({
        tx,
        photo,
        idx,
        total: arr.length,
      }))
    );
  }, [report.allWeekTxs]);

  const buildExportPayload = () => ({
    settings,
    weekLabel,
    startDate: activeRange.start,
    endDate: activeRange.end,
    ...report,
    showItemDetails,
    showAttachments,
  });

  const handleExportCsv = () => {
    const headers = [
      'Tanggal',
      'No Bukti',
      'No Kwitansi',
      'Kelompok Pelaporan',
      'Metode Bayar',
      'Bank / Toko / Penerima',
      'Uraian',
      'Dana Masuk (Debet)',
      'Belanja Barang (Kredit)',
      'Honor Tukang (Kredit)',
      'Jasa & Tambahan Lain (Kredit)',
      'Pajak (PPN + PPh)',
    ];
    const rows = report.allWeekTxs.map((tx) => {
      const bd = getTransactionBreakdown(tx);
      const isMasuk = tx.direction === 'PENERIMAAN';
      const groupLabel = tx.jenisTransaksiLabel?.trim()
        ? tx.jenisTransaksiLabel.trim()
        : isMasuk
          ? 'Dana Masuk / Bank'
          : tx.jenisBelanja === 'MATERIAL'
            ? 'Pembelian Barang'
            : tx.jenisBelanja === 'UPAH'
              ? 'Honor Tukang'
              : tx.jenisBelanja === 'JASA_SEWA'
                ? 'Jasa / Sewa Alat'
                : 'Tambahan Lain / Operasional';
      return [
        tx.tanggal,
        tx.noBukti,
        tx.noKwitansi,
        groupLabel,
        tx.metodeBayar === 'TRANSFER_BANK' ? 'Transfer Bank' : 'Tunai',
        isMasuk ? tx.danaMasukInfo?.namaBank || tx.rekananNama : tx.rekananNama,
        tx.uraian,
        isMasuk ? bd.bruto : 0,
        !isMasuk && tx.jenisBelanja === 'MATERIAL' ? bd.bruto : 0,
        !isMasuk && tx.jenisBelanja === 'UPAH' ? bd.bruto : 0,
        !isMasuk && tx.jenisBelanja !== 'MATERIAL' && tx.jenisBelanja !== 'UPAH' ? bd.bruto : 0,
        isMasuk ? 0 : bd.totalPajak,
      ];
    });
    exportToCsv(
      `laporan-keuangan-mingguan-${activeRange.start}-sd-${activeRange.end}.csv`,
      headers,
      rows
    );
  };

  const handleExportExcel = () => {
    exportWeeklyReportToExcel(buildExportPayload());
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportWeeklyReportToPdf(buildExportPayload());
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Control Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 no-print space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900">
              Laporan Keuangan Mingguan (Untuk Pelaporan Buku Rekening)
            </h1>
            <p className="text-xs text-slate-500">
              Rekap mingguan pembelian &amp; pembelanjaan barang, pembayaran honor tukang, jasa/tambahan lain-lain, serta mutasi rekening bank &amp; kas tunai.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Ekspor Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 hover:bg-slate-200 disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{exportingPdf ? 'Membuat PDF...' : 'Ekspor PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Laporan Mingguan (A4)</span>
            </button>
          </div>
        </div>

        {/* Week Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setUseCustomRange(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                !useCustomRange
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Per Minggu (Senin–Minggu)
            </button>
            <button
              type="button"
              onClick={() => setUseCustomRange(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                useCustomRange
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Rentang Tanggal Kustom
            </button>

            {!useCustomRange ? (
              <div className="flex flex-wrap items-center gap-1.5 ml-1">
                <button
                  type="button"
                  onClick={() => setAnchorDate((d) => shiftDateDays(getWeekBounds(d).start, -7))}
                  className="p-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700"
                  title="Minggu Sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-slate-300 rounded-lg bg-white text-xs">
                  <CalendarRange className="w-3.5 h-3.5 text-slate-500" />
                  <input
                    type="date"
                    value={anchorDate}
                    onChange={(e) => setAnchorDate(e.target.value)}
                    className="font-mono-num text-xs focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setAnchorDate((d) => shiftDateDays(getWeekBounds(d).start, 7))}
                  className="p-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700"
                  title="Minggu Berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono-num font-semibold text-teal-800 px-2">
                  {weekLabel}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 ml-1 text-xs">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-2.5 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                />
                <span className="text-slate-500">s.d.</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-2.5 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showItemDetails}
                onChange={(e) => setShowItemDetails(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Rincian Item &amp; Nama Tukang</span>
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showAttachments}
                onChange={(e) => setShowAttachments(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Sertakan Foto Nota ({attachmentPhotos.length})</span>
            </label>
          </div>
        </div>

        {/* Quick week pills for weeks that have recorded transactions */}
        {!useCustomRange && availableWeeks.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <span className="text-[11px] font-medium text-slate-500 mr-1">
              Minggu tercatat:
            </span>
            {availableWeeks.slice(0, 8).map((wk) => {
              const isSelected = activeRange.start === wk.start;
              return (
                <button
                  key={wk.start}
                  type="button"
                  onClick={() => setAnchorDate(wk.start)}
                  className={`px-2.5 py-1 text-[11px] font-mono-num rounded-md transition-colors ${
                    isSelected
                      ? 'bg-teal-700 text-white font-semibold'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {formatDateShortID(wk.start)}–{formatDateShortID(wk.end)} ({wk.count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 4 Summary Cards (Screen Only) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 no-print">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Belanja Barang / Material</span>
            <Package className="w-4 h-4 text-teal-700" />
          </div>
          <div className="text-lg font-display font-bold font-mono-num text-slate-900 mt-1">
            {formatRupiah(report.totalBarangBruto)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {report.barangTxs.length} nota pembelian barang
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Honor / Upah Tukang</span>
            <Users className="w-4 h-4 text-teal-700" />
          </div>
          <div className="text-lg font-display font-bold font-mono-num text-slate-900 mt-1">
            {formatRupiah(report.totalHonorBruto)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {report.honorWorkers.length} pekerja · Netto {formatRupiah(report.totalHonorNetto)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Jasa &amp; Tambahan Lain-Lain</span>
            <Wrench className="w-4 h-4 text-slate-600" />
          </div>
          <div className="text-lg font-display font-bold font-mono-num text-slate-900 mt-1">
            {formatRupiah(report.totalJasaOperasionalBruto)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {report.tambahanTxs.length} transaksi sewa, jasa &amp; operasional
          </div>
        </div>

        <div className="bg-white border border-teal-200 rounded-xl p-4 bg-teal-50/40">
          <div className="flex items-center justify-between text-xs font-medium text-teal-900">
            <span>Saldo Akhir Buku Rekening &amp; Kas</span>
            <Landmark className="w-4 h-4 text-teal-700" />
          </div>
          <div className="text-lg font-display font-bold font-mono-num text-teal-900 mt-1">
            {formatRupiah(report.saldoAkhirTotal)}
          </div>
          <div className="text-[11px] text-slate-600 mt-1">
            Bank: {formatRupiah(report.saldoAkhirBank)} · Tunai: {formatRupiah(report.saldoAkhirTunai)}
          </div>
        </div>
      </div>

      {/* Printable A4 Weekly Report Document */}
      <div className="bg-white border border-slate-200 rounded-xl p-8 print-document text-slate-950 space-y-6">
        <PrintHeader
          settings={settings}
          documentTitle="LAPORAN KEUANGAN MINGGUAN — PELAPORAN BUKU REKENING"
          documentSubtitle={`Periode Minggu: ${formatDateID(activeRange.start)} s.d. ${formatDateID(
            activeRange.end
          )} · Rekening: ${settings.namaBank} (${settings.nomorRekeningSekolah})`}
        />

        {/* Section A: Rekapitulasi Mutasi Untuk Pelaporan Buku Rekening */}
        <div>
          <div className="text-xs font-bold uppercase tracking-wide text-slate-900 mb-2">
            A. Rekapitulasi Mutasi Keuangan Mingguan (Pelaporan Buku Rekening &amp; Kas)
          </div>
          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-800 px-2.5 py-2 text-left">
                  Komponen Mutasi Mingguan
                </th>
                <th className="border border-slate-800 px-2.5 py-2 text-right w-32">
                  Rekening Bank
                </th>
                <th className="border border-slate-800 px-2.5 py-2 text-right w-32">
                  Kas Tunai
                </th>
                <th className="border border-slate-800 px-2.5 py-2 text-right w-36">
                  Total (Rp)
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-slate-50 font-semibold">
                <td className="border border-slate-800 px-2.5 py-1.5">
                  Saldo Awal Minggu (Sebelum {formatDateShortID(activeRange.start)})
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(report.saldoAwalBank)}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(report.saldoAwalTunai)}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(report.saldoAwalTotal)}
                </td>
              </tr>
              <tr className="bg-emerald-50/40">
                <td className="border border-slate-800 px-2.5 py-1.5 font-medium text-emerald-900">
                  (+) Dana Masuk / Pencairan / Pengambilan dari Bank ({report.danaMasukTxs.length} transaksi)
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num text-emerald-800">
                  {formatRupiah(report.totalTransferMasuk)}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num text-emerald-800">
                  {formatRupiah(report.totalAmbilBank)}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num font-bold text-emerald-800">
                  {formatRupiah(report.totalDanaMasuk)}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-800 px-2.5 py-1.5">
                  (-) Pembelian &amp; Pembelanjaan Barang / Material ({report.barangTxs.length} nota)
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(
                    report.barangTxs
                      .filter((t) => t.metodeBayar === 'TRANSFER_BANK')
                      .reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0)
                  )}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(
                    report.barangTxs
                      .filter((t) => t.metodeBayar === 'TUNAI')
                      .reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0)
                  )}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num font-semibold">
                  {formatRupiah(report.totalBarangBruto)}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-800 px-2.5 py-1.5">
                  (-) Pembayaran Honor / Upah Tukang ({report.honorWorkers.length} pekerja · PPh 21:{' '}
                  {formatRupiah(report.totalHonorPph21)})
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(
                    report.honorTxs
                      .filter((t) => t.metodeBayar === 'TRANSFER_BANK')
                      .reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0)
                  )}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(
                    report.honorTxs
                      .filter((t) => t.metodeBayar === 'TUNAI')
                      .reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0)
                  )}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num font-semibold">
                  {formatRupiah(report.totalHonorBruto)}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-800 px-2.5 py-1.5">
                  (-) Jasa, Sewa Alat &amp; Biaya Tambahan Lain-Lain ({report.tambahanTxs.length} transaksi)
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(
                    report.tambahanTxs
                      .filter((t) => t.metodeBayar === 'TRANSFER_BANK')
                      .reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0)
                  )}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(
                    report.tambahanTxs
                      .filter((t) => t.metodeBayar === 'TUNAI')
                      .reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0)
                  )}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num font-semibold">
                  {formatRupiah(report.totalJasaOperasionalBruto)}
                </td>
              </tr>
              <tr className="bg-slate-50 font-semibold">
                <td className="border border-slate-800 px-2.5 py-1.5">
                  Total Pengeluaran Mingguan (Bruto) — Termasuk PPN {formatRupiah(report.totalPpn)} &amp; PPh{' '}
                  {formatRupiah(report.totalPph)}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(report.totalKeluarTransfer)}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(report.totalKeluarTunai)}
                </td>
                <td className="border border-slate-800 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(report.totalKeluarBruto)}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-950">
                <td className="border border-slate-800 px-2.5 py-2">
                  SALDO AKHIR MINGGU (POSISI BUKU REKENING &amp; KAS PER{' '}
                  {formatDateShortID(activeRange.end)})
                </td>
                <td className="border border-slate-800 px-2.5 py-2 text-right font-mono-num">
                  {formatRupiah(report.saldoAkhirBank)}
                </td>
                <td className="border border-slate-800 px-2.5 py-2 text-right font-mono-num">
                  {formatRupiah(report.saldoAkhirTunai)}
                </td>
                <td className="border border-slate-800 px-2.5 py-2 text-right font-mono-num">
                  {formatRupiah(report.saldoAkhirTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Section B: Dana Masuk & Pengambilan Bank (jika ada) */}
        {report.danaMasukTxs.length > 0 && (
          <div className="print-break-inside-avoid">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-900 mb-2">
              B. Rincian Dana Masuk &amp; Pengambilan di Bank Minggu Ini ({report.danaMasukTxs.length}{' '}
              Transaksi)
            </div>
            <table className="w-full text-[11px] border-collapse border border-slate-800">
              <thead>
                <tr className="bg-emerald-50 text-slate-900">
                  <th className="border border-slate-800 px-2 py-1.5 w-8 text-center">No</th>
                  <th className="border border-slate-800 px-2 py-1.5 w-20 text-center">Tanggal</th>
                  <th className="border border-slate-800 px-2 py-1.5 w-28">No. Bukti</th>
                  <th className="border border-slate-800 px-2 py-1.5 text-left">
                    Uraian, Bank &amp; No. Slip/Cek
                  </th>
                  <th className="border border-slate-800 px-2 py-1.5 w-28 text-center">Masuk Ke</th>
                  <th className="border border-slate-800 px-2 py-1.5 w-32 text-right">Nominal (Rp)</th>
                </tr>
              </thead>
              <tbody>
                {report.danaMasukTxs.map((tx, idx) => {
                  const bd = getTransactionBreakdown(tx);
                  const dm = tx.danaMasukInfo;
                  return (
                    <tr key={tx.id} className="bg-emerald-50/20">
                      <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                        {formatDateShortID(tx.tanggal)}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 font-mono-num font-semibold">
                        {tx.noBukti}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5">
                        <div className="font-semibold">{tx.uraian}</div>
                        <div className="text-[10px] text-slate-700">
                          Bank: {dm?.namaBank || tx.rekananNama}
                          {dm?.nomorRekening ? ` (${dm.nomorRekening})` : ''}
                          {dm?.nomorSlipCek ? ` · Slip/Cek: ${dm.nomorSlipCek}` : ''}
                          {dm?.namaPengambil ? ` · Pengambil: ${dm.namaPengambil}` : ''}
                        </div>
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-center">
                        {tx.metodeBayar === 'TUNAI' ? 'Kas Tunai' : 'Rekening Bank'}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num font-bold text-emerald-800">
                        {formatRupiah(bd.bruto)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Section C: Data Pembelian & Pembelanjaan Barang / Material */}
        <div>
          <div className="text-xs font-bold uppercase tracking-wide text-slate-900 mb-2">
            {report.danaMasukTxs.length > 0 ? 'C.' : 'B.'} Data Pembelian &amp; Pembelanjaan Barang /
            Material ({report.barangTxs.length} Nota)
          </div>
          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-800 px-2 py-1.5 w-8 text-center">No</th>
                <th className="border border-slate-800 px-2 py-1.5 w-20 text-center">Tanggal</th>
                <th className="border border-slate-800 px-2 py-1.5 w-28">No. Bukti / Nota</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">
                  Toko Rekanan &amp; Rincian Barang yang Dibeli
                </th>
                <th className="border border-slate-800 px-2 py-1.5 w-20 text-center">Metode</th>
                <th className="border border-slate-800 px-2 py-1.5 w-24 text-right">Pajak</th>
                <th className="border border-slate-800 px-2 py-1.5 w-28 text-right">Bruto (Rp)</th>
              </tr>
            </thead>
            <tbody>
              {report.barangTxs.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="border border-slate-800 px-4 py-6 text-center text-slate-500 italic"
                  >
                    Tidak ada pembelian atau pembelanjaan barang tercatat pada minggu ini.
                  </td>
                </tr>
              ) : (
                report.barangTxs.map((tx, idx) => {
                  const bd = getTransactionBreakdown(tx);
                  return (
                    <tr key={tx.id} className="align-top">
                      <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                        {formatDateShortID(tx.tanggal)}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 font-mono-num">
                        <div className="font-semibold">{tx.noBukti}</div>
                        <div className="text-[10px] text-slate-600">
                          {tx.noNotaToko || tx.noKwitansi}
                        </div>
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5">
                        <div className="font-semibold text-slate-950">{tx.uraian}</div>
                        <div className="text-[10px] text-slate-700">Toko: {tx.rekananNama}</div>
                        {showItemDetails && tx.items.length > 0 && (
                          <div className="mt-1 pt-1 border-t border-slate-300 space-y-0.5">
                            {tx.items.map((it) => (
                              <div
                                key={it.id}
                                className="flex justify-between gap-2 text-[10px] text-slate-700"
                              >
                                <span>
                                  • {it.namaBarang}
                                  {it.spesifikasi ? ` (${it.spesifikasi})` : ''} —{' '}
                                  {formatNumber(it.volume)} {it.satuan} ×{' '}
                                  {formatRupiah(it.hargaSatuan)}
                                </span>
                                <span className="font-mono-num shrink-0">
                                  {formatRupiah(
                                    Math.round(
                                      (Number(it.volume) || 0) * (Number(it.hargaSatuan) || 0)
                                    )
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-center">
                        {tx.metodeBayar === 'TRANSFER_BANK' ? 'Bank' : 'Tunai'}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                        {bd.totalPajak > 0 ? formatRupiah(bd.totalPajak) : '-'}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num font-semibold">
                        {formatRupiah(bd.bruto)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-950">
                <td colSpan={6} className="border border-slate-800 px-2 py-1.5 text-right">
                  TOTAL PEMBELIAN &amp; PEMBELANJAAN BARANG MINGGU INI
                </td>
                <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                  {formatRupiah(report.totalBarangBruto)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Section D: Data Pembayaran Honor / Upah Tukang */}
        <div>
          <div className="text-xs font-bold uppercase tracking-wide text-slate-900 mb-2">
            {report.danaMasukTxs.length > 0 ? 'D.' : 'C.'} Data Pembayaran Honor / Upah Tukang (
            {report.honorWorkers.length} Penerima)
          </div>
          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-800 px-2 py-1.5 w-8 text-center">No</th>
                <th className="border border-slate-800 px-2 py-1.5 w-20 text-center">Tanggal</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">
                  Nama Tukang / Pekerja &amp; Uraian Pekerjaan
                </th>
                <th className="border border-slate-800 px-2 py-1.5 w-14 text-right">HOK</th>
                <th className="border border-slate-800 px-2 py-1.5 w-24 text-right">Upah/Hari</th>
                <th className="border border-slate-800 px-2 py-1.5 w-24 text-right">Bruto</th>
                <th className="border border-slate-800 px-2 py-1.5 w-20 text-right">PPh 21</th>
                <th className="border border-slate-800 px-2 py-1.5 w-28 text-right">
                  Netto Diterima
                </th>
              </tr>
            </thead>
            <tbody>
              {report.honorWorkers.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="border border-slate-800 px-4 py-6 text-center text-slate-500 italic"
                  >
                    Tidak ada pembayaran honor / upah tukang tercatat pada minggu ini.
                  </td>
                </tr>
              ) : (
                report.honorWorkers.map((w, idx) => (
                  <tr key={`${w.txId}-${idx}`} className="align-top">
                    <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                      {formatDateShortID(w.tanggal)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5">
                      <div className="font-semibold text-slate-950">
                        {w.nama}{' '}
                        <span className="font-normal text-slate-700">({w.jabatan})</span>
                      </div>
                      <div className="text-[10px] text-slate-600">
                        {w.noBukti} · {w.uraian} ·{' '}
                        {w.metodeBayar === 'TRANSFER_BANK' ? 'Transfer Bank' : 'Tunai'}
                      </div>
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {formatNumber(w.jumlahHari)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {formatRupiah(w.upahHarian)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {formatRupiah(w.bruto)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {w.pph21 > 0 ? formatRupiah(w.pph21) : '-'}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num font-semibold">
                      {formatRupiah(w.netto)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-950">
                <td colSpan={5} className="border border-slate-800 px-2 py-1.5 text-right">
                  TOTAL HONOR / UPAH TUKANG MINGGU INI
                </td>
                <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                  {formatRupiah(report.totalHonorBruto)}
                </td>
                <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                  {formatRupiah(report.totalHonorPph21)}
                </td>
                <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                  {formatRupiah(report.totalHonorNetto)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Section E: Data Jasa, Sewa Alat & Tambahan Lain-Lain */}
        <div>
          <div className="text-xs font-bold uppercase tracking-wide text-slate-900 mb-2">
            {report.danaMasukTxs.length > 0 ? 'E.' : 'D.'} Data Jasa, Sewa Alat &amp; Biaya Tambahan
            Lain-Lain ({report.tambahanTxs.length} Transaksi)
          </div>
          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-800 px-2 py-1.5 w-8 text-center">No</th>
                <th className="border border-slate-800 px-2 py-1.5 w-20 text-center">Tanggal</th>
                <th className="border border-slate-800 px-2 py-1.5 w-28">No. Bukti</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">
                  Jenis, Rekanan &amp; Rincian Biaya Tambahan / Jasa
                </th>
                <th className="border border-slate-800 px-2 py-1.5 w-20 text-center">Metode</th>
                <th className="border border-slate-800 px-2 py-1.5 w-24 text-right">Pajak</th>
                <th className="border border-slate-800 px-2 py-1.5 w-28 text-right">Bruto (Rp)</th>
              </tr>
            </thead>
            <tbody>
              {report.tambahanTxs.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="border border-slate-800 px-4 py-6 text-center text-slate-500 italic"
                  >
                    Tidak ada transaksi jasa, sewa alat, atau tambahan lain-lain pada minggu ini.
                  </td>
                </tr>
              ) : (
                report.tambahanTxs.map((tx, idx) => {
                  const bd = getTransactionBreakdown(tx);
                  return (
                    <tr key={tx.id} className="align-top">
                      <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                        {formatDateShortID(tx.tanggal)}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 font-mono-num font-semibold">
                        {tx.noBukti}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5">
                        <div className="font-semibold text-slate-950">
                          [{getTransactionJenisLabel(tx)}] {tx.uraian}
                        </div>
                        <div className="text-[10px] text-slate-700">
                          Penyedia: {tx.rekananNama}
                          {tx.noNotaToko ? ` · Nota: ${tx.noNotaToko}` : ''}
                        </div>
                        {showItemDetails && tx.items.length > 0 && (
                          <div className="mt-1 pt-1 border-t border-slate-300 space-y-0.5">
                            {tx.items.map((it) => (
                              <div
                                key={it.id}
                                className="flex justify-between gap-2 text-[10px] text-slate-700"
                              >
                                <span>
                                  • {it.namaBarang} ({formatNumber(it.volume)} {it.satuan} ×{' '}
                                  {formatRupiah(it.hargaSatuan)})
                                </span>
                                <span className="font-mono-num shrink-0">
                                  {formatRupiah(
                                    Math.round(
                                      (Number(it.volume) || 0) * (Number(it.hargaSatuan) || 0)
                                    )
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-center">
                        {tx.metodeBayar === 'TRANSFER_BANK' ? 'Bank' : 'Tunai'}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                        {bd.totalPajak > 0 ? formatRupiah(bd.totalPajak) : '-'}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num font-semibold">
                        {formatRupiah(bd.bruto)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-950">
                <td colSpan={6} className="border border-slate-800 px-2 py-1.5 text-right">
                  TOTAL JASA, SEWA &amp; TAMBAHAN LAIN-LAIN MINGGU INI
                </td>
                <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                  {formatRupiah(report.totalJasaOperasionalBruto)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Optional Weekly Nota & Slip Photos */}
        {showAttachments && attachmentPhotos.length > 0 && (
          <div className="pt-4 border-t-2 border-slate-800 print-page-break">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-900 mb-3">
              Lampiran Foto Nota &amp; Slip Bank Minggu Ini ({attachmentPhotos.length} Berkas)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {attachmentPhotos.map(({ tx, photo, idx, total }) => {
                const bd = getTransactionBreakdown(tx);
                return (
                  <div
                    key={photo.id}
                    className="border border-slate-800 bg-slate-50 rounded-lg p-2.5 print-break-inside-avoid"
                  >
                    <div className="text-[10px] font-semibold text-slate-900 mb-1.5">
                      {tx.noBukti} — {tx.rekananNama}
                      {total > 1 ? ` (${idx + 1}/${total})` : ''} · {formatRupiah(bd.bruto)}
                    </div>
                    <div className="bg-white border border-slate-200 rounded h-52 flex items-center justify-center overflow-hidden">
                      <img
                        src={photo.dataUrl}
                        alt={photo.caption || `Lampiran ${tx.noBukti}`}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <PrintSignatureBlock settings={settings} tanggalDokumen={activeRange.end} />
      </div>
    </div>
  );
};
