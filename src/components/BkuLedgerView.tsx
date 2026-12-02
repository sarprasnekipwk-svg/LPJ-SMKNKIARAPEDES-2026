import React, { useMemo, useState } from 'react';
import {
  Printer,
  Download,
  FileSpreadsheet,
  FileDown,
  Landmark,
  Plus,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ReceiptText,
} from 'lucide-react';
import { AuthUser, SchoolSettings, TransactionRecord } from '../types/lpj';
import {
  exportToCsv,
  formatDateID,
  formatDateShortID,
  formatNumber,
  formatRupiah,
  getMonthNameID,
  getTransactionBreakdown,
  getTransactionJenisLabel,
  getTransactionNotaPhotos,
} from '../utils/formatters';
import { BkuExportRow, exportBkuToExcel, exportBkuToPdf } from '../utils/reportExports';
import { PrintHeader, PrintSignatureBlock } from './PrintHeader';

interface BkuLedgerViewProps {
  transactions: TransactionRecord[];
  settings: SchoolSettings;
  currentUser: AuthUser;
  onAddDanaMasuk: () => void;
  onAddPengeluaran: () => void;
  onOpenReceipt: (txId: string) => void;
}

type PeriodMode = 'ALL' | 'MONTH' | 'RANGE';
type DirectionFilter = 'ALL' | 'MASUK' | 'AMBIL_BANK' | 'KELUAR';

function getTxMutasiLabel(tx: TransactionRecord): string {
  if (tx.direction === 'PENERIMAAN') {
    if (tx.jenisTransaksiLabel?.trim()) {
      return `MASUK · ${tx.jenisTransaksiLabel.trim().toUpperCase()}`;
    }
    if (tx.danaMasukInfo?.jenisDanaMasuk === 'PENGAMBILAN_BANK') {
      return 'MASUK · AMBIL BANK';
    }
    if (tx.danaMasukInfo?.jenisDanaMasuk === 'PENCAIRAN_TERMIN') {
      return 'MASUK · PENCAIRAN BANK';
    }
    return 'DANA MASUK';
  }
  if (tx.jenisTransaksiLabel?.trim()) {
    return `KELUAR · ${getTransactionJenisLabel(tx).toUpperCase()}`;
  }
  switch (tx.jenisBelanja) {
    case 'MATERIAL':
      return 'KELUAR · MATERIAL';
    case 'UPAH':
      return 'KELUAR · UPAH TUKANG';
    case 'JASA_SEWA':
      return 'KELUAR · JASA / SEWA';
    default:
      return 'KELUAR · OPERASIONAL';
  }
}

export const BkuLedgerView: React.FC<BkuLedgerViewProps> = ({
  transactions,
  settings,
  currentUser,
  onAddDanaMasuk,
  onAddPengeluaran,
  onOpenReceipt,
}) => {
  const canMutate = currentUser.role === 'BENDAHARA' || currentUser.role === 'ADMIN';
  const [periodMode, setPeriodMode] = useState<PeriodMode>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const sorted = [...transactions].sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1));
    return sorted[0]?.tanggal.slice(5, 7) || new Date().toISOString().slice(5, 7);
  });
  const [startDate, setStartDate] = useState<string>(`${settings.tahunAnggaran}-01-01`);
  const [endDate, setEndDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [dirFilter, setDirFilter] = useState<DirectionFilter>('ALL');
  const [showDetails, setShowDetails] = useState(true);
  const [showAttachments, setShowAttachments] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const ledger = useMemo(() => {
    const sorted = [...transactions].sort((a, b) =>
      a.tanggal === b.tanggal
        ? a.noBukti.localeCompare(b.noBukti)
        : a.tanggal.localeCompare(b.tanggal)
    );

    const monthPrefix = `${settings.tahunAnggaran}-${selectedMonth}`;
    let saldoAwal = 0;
    const rows: BkuExportRow[] = [];

    let totalDebet = 0;
    let totalKredit = 0;
    let totalPpn = 0;
    let totalPph = 0;

    // Overall real-time cash position across ALL transactions (for cash-flow detection)
    let overallMasuk = 0;
    let overallAmbilBank = 0;
    let overallKeluar = 0;
    let overallTunaiSaldo = 0;
    let overallBankSaldo = 0;

    for (const tx of sorted) {
      const bd = getTransactionBreakdown(tx);
      const debet = tx.direction === 'PENERIMAAN' ? bd.bruto : 0;
      const kredit = tx.direction === 'PENGELUARAN' ? bd.bruto : 0;
      const pph = bd.pph21Amount + bd.pph22Amount + bd.pph23Amount;

      if (tx.direction === 'PENERIMAAN') {
        overallMasuk += debet;
        if (
          tx.danaMasukInfo?.jenisDanaMasuk === 'PENGAMBILAN_BANK' ||
          tx.metodeBayar === 'TUNAI'
        ) {
          overallAmbilBank += debet;
        }
        if (tx.metodeBayar === 'TUNAI') overallTunaiSaldo += debet;
        else overallBankSaldo += debet;
      } else {
        overallKeluar += kredit;
        const kasKeluar =
          tx.taxConfig.statusSetor === 'SUDAH_SETOR' ? bd.bruto : bd.nettoDibayar;
        if (tx.metodeBayar === 'TUNAI') overallTunaiSaldo -= kasKeluar;
        else overallBankSaldo -= kasKeluar;
      }

      const isBeforePeriod =
        (periodMode === 'MONTH' && tx.tanggal.slice(0, 7) < monthPrefix) ||
        (periodMode === 'RANGE' && startDate && tx.tanggal < startDate);

      const isInPeriod =
        periodMode === 'ALL' ||
        (periodMode === 'MONTH' && tx.tanggal.slice(0, 7) === monthPrefix) ||
        (periodMode === 'RANGE' &&
          (!startDate || tx.tanggal >= startDate) &&
          (!endDate || tx.tanggal <= endDate));

      if (isBeforePeriod) {
        saldoAwal += debet - kredit;
        continue;
      }

      if (!isInPeriod) continue;

      if (dirFilter === 'MASUK' && tx.direction !== 'PENERIMAAN') continue;
      if (
        dirFilter === 'AMBIL_BANK' &&
        !(
          tx.direction === 'PENERIMAAN' &&
          (tx.danaMasukInfo?.jenisDanaMasuk === 'PENGAMBILAN_BANK' ||
            tx.metodeBayar === 'TUNAI')
        )
      ) {
        continue;
      }
      if (dirFilter === 'KELUAR' && tx.direction !== 'PENGELUARAN') continue;

      totalDebet += debet;
      totalKredit += kredit;
      totalPpn += bd.ppnAmount;
      totalPph += pph;

      rows.push({
        tx,
        jenisLabel: getTxMutasiLabel(tx),
        debet,
        kredit,
        ppn: bd.ppnAmount,
        pph,
        saldoBerjalan: saldoAwal + totalDebet - totalKredit,
      });
    }

    const saldoAkhir = saldoAwal + totalDebet - totalKredit;

    return {
      saldoAwal,
      rows,
      totalDebet,
      totalKredit,
      totalPpn,
      totalPph,
      saldoAkhir,
      overallMasuk,
      overallAmbilBank,
      overallKeluar,
      overallSaldo: overallMasuk - overallKeluar,
      overallTunaiSaldo,
      overallBankSaldo,
    };
  }, [transactions, settings.tahunAnggaran, periodMode, selectedMonth, startDate, endDate, dirFilter]);

  const periodeLabel = useMemo(() => {
    if (periodMode === 'MONTH') {
      return `Bulan ${getMonthNameID(parseInt(selectedMonth, 10))} ${settings.tahunAnggaran}`;
    }
    if (periodMode === 'RANGE') {
      return `${formatDateID(startDate)} s.d. ${formatDateID(endDate)}`;
    }
    return `Keseluruhan Tahun Anggaran ${settings.tahunAnggaran}`;
  }, [periodMode, selectedMonth, settings.tahunAnggaran, startDate, endDate]);

  const filenameTag =
    periodMode === 'MONTH'
      ? `${settings.tahunAnggaran}-${selectedMonth}`
      : periodMode === 'RANGE'
        ? `${startDate}-sd-${endDate}`
        : `TA-${settings.tahunAnggaran}`;

  const docDate =
    ledger.rows.length > 0
      ? ledger.rows[ledger.rows.length - 1].tx.tanggal
      : new Date().toISOString().slice(0, 10);

  const attachmentsList = useMemo(
    () => ledger.rows.filter((r) => getTransactionNotaPhotos(r.tx).length > 0),
    [ledger.rows]
  );

  const handleExportCsv = () => {
    exportToCsv(
      `buku-kas-umum-${filenameTag}.csv`,
      [
        'No',
        'Tanggal',
        'No Bukti BKU',
        'No Kwitansi',
        'Jenis Mutasi',
        'Sumber / Rekanan',
        'Uraian',
        'Uang Masuk (Debet)',
        'Uang Keluar (Kredit)',
        'PPN',
        'PPh',
        'Saldo Kas Berjalan',
      ],
      ledger.rows.map((r, idx) => [
        idx + 1,
        r.tx.tanggal,
        r.tx.noBukti,
        r.tx.noKwitansi,
        r.jenisLabel,
        r.tx.rekananNama,
        r.tx.uraian,
        r.debet,
        r.kredit,
        r.ppn,
        r.pph,
        r.saldoBerjalan,
      ])
    );
  };

  const handleExportExcel = () => {
    exportBkuToExcel({
      settings,
      periodeLabel,
      filenameTag,
      saldoAwal: ledger.saldoAwal,
      rows: ledger.rows,
      totalDebet: ledger.totalDebet,
      totalKredit: ledger.totalKredit,
      totalPpn: ledger.totalPpn,
      totalPph: ledger.totalPph,
      saldoAkhir: ledger.saldoAkhir,
      docDate,
      showDetails,
      showAttachments,
    });
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportBkuToPdf({
        settings,
        periodeLabel,
        filenameTag,
        saldoAwal: ledger.saldoAwal,
        rows: ledger.rows,
        totalDebet: ledger.totalDebet,
        totalKredit: ledger.totalKredit,
        totalPpn: ledger.totalPpn,
        totalPph: ledger.totalPph,
        saldoAkhir: ledger.saldoAkhir,
        docDate,
        showDetails,
        showAttachments,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Real-time Cash Flow Detection Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 no-print">
        <div className="bg-white border border-emerald-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-800">
            <span>Total Dana Masuk (Debet BKU)</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-display font-bold font-mono-num text-emerald-900 mt-1.5">
            {formatRupiah(ledger.overallMasuk)}
          </div>
          <div className="text-[11px] text-slate-600 mt-1.5">
            Pengambilan Bank: <span className="font-mono-num font-semibold">{formatRupiah(ledger.overallAmbilBank)}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Total Uang Keluar (Kredit BKU)</span>
            <ArrowUpRight className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-xl font-display font-bold font-mono-num text-slate-900 mt-1.5">
            {formatRupiah(ledger.overallKeluar)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1.5">
            Seluruh transaksi belanja & upah tercatat
          </div>
        </div>

        <div
          className={`bg-white border rounded-xl p-4 ${
            ledger.overallSaldo < 0 ? 'border-red-300 bg-red-50/40' : 'border-teal-200'
          }`}
        >
          <div className="text-xs font-medium text-slate-600">Saldo Kas Umum Terdeteksi</div>
          <div
            className={`text-xl font-display font-bold font-mono-num mt-1.5 ${
              ledger.overallSaldo < 0 ? 'text-red-700' : 'text-teal-800'
            }`}
          >
            {formatRupiah(ledger.overallSaldo)}
          </div>
          <div className="text-[11px] text-slate-600 mt-1.5">
            {ledger.overallSaldo < 0
              ? 'Defisit: Catat dana masuk / ambil bank'
              : 'Dana masuk & keluar seimbang'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-600">Posisi Kas Tunai & Bank</div>
          <div className="mt-1.5 space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Kas Tunai Bendahara</span>
              <span className="font-mono-num font-bold text-slate-900">
                {formatRupiah(ledger.overallTunaiSaldo)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Rekening Bank</span>
              <span className="font-mono-num font-bold text-slate-900">
                {formatRupiah(ledger.overallBankSaldo)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {ledger.overallSaldo < 0 && (
        <div className="no-print p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Deteksi BKU: Total pengeluaran melebihi dana masuk tercatat sebesar{' '}
              <strong className="font-mono-num">{formatRupiah(Math.abs(ledger.overallSaldo))}</strong>.
              Silakan catat dana masuk pada saat pengambilan di bank agar seluruh arus kas terdeteksi.
            </span>
          </div>
          {canMutate && (
            <button
              type="button"
              onClick={onAddDanaMasuk}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold shrink-0"
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>Catat Dana Masuk (Bank)</span>
            </button>
          )}
        </div>
      )}

      {/* Control Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 no-print space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900">
              Buku Kas Umum (BKU) — Deteksi Uang Masuk & Keluar
            </h1>
            <p className="text-xs text-slate-500">
              Mencatat setiap pengambilan dana di bank (Debet), pencairan termin, dan setiap transaksi belanja (Kredit) secara kronologis siap cetak.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canMutate && (
              <>
                <button
                  type="button"
                  onClick={onAddDanaMasuk}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                >
                  <Landmark className="w-3.5 h-3.5" />
                  <span>Catat Dana Masuk (Bank)</span>
                </button>
                <button
                  type="button"
                  onClick={onAddPengeluaran}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-300 hover:bg-teal-100 rounded-lg whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Catat Pengeluaran</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 hover:bg-slate-200 disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{exportingPdf ? 'Membuat PDF...' : 'PDF'}</span>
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
              <span>Cetak BKU (A4)</span>
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value as PeriodMode)}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">Semua Periode TA {settings.tahunAnggaran}</option>
              <option value="MONTH">Per Bulan</option>
              <option value="RANGE">Rentang Tanggal</option>
            </select>

            {periodMode === 'MONTH' && (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {Array.from({ length: 12 }, (_, i) => {
                  const m = String(i + 1).padStart(2, '0');
                  return (
                    <option key={m} value={m}>
                      {getMonthNameID(i + 1)} {settings.tahunAnggaran}
                    </option>
                  );
                })}
              </select>
            )}

            {periodMode === 'RANGE' && (
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-2.5 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                />
                <span className="text-slate-500">s.d.</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-2.5 py-1.5 font-mono-num border border-slate-300 rounded-lg"
                />
              </div>
            )}

            <select
              value={dirFilter}
              onChange={(e) => setDirFilter(e.target.value as DirectionFilter)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">Semua Mutasi (Masuk & Keluar)</option>
              <option value="MASUK">Hanya Uang Masuk (Debet)</option>
              <option value="AMBIL_BANK">Hanya Pengambilan Dana di Bank</option>
              <option value="KELUAR">Hanya Uang Keluar (Kredit)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showDetails}
                onChange={(e) => setShowDetails(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Tampilkan Rincian Item & Bank</span>
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showAttachments}
                onChange={(e) => setShowAttachments(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Sertakan Lampiran Slip/Nota ({attachmentsList.length})</span>
            </label>
          </div>
        </div>
      </div>

      {/* Printable BKU A4 Document */}
      <div className="bg-white border border-slate-200 rounded-xl p-8 print-document text-slate-950">
        <PrintHeader
          settings={settings}
          documentTitle="BUKU KAS UMUM (BKU) — PENERIMAAN & PENGELUARAN DANA"
          documentSubtitle={`Periode: ${periodeLabel}`}
        />

        <div className="grid grid-cols-4 gap-3 mb-4 text-xs border border-slate-800 p-3 bg-slate-50">
          <div>
            <div className="text-slate-600">Saldo Awal Periode</div>
            <div className="font-mono-num font-bold text-sm text-slate-950 mt-0.5">
              {formatRupiah(ledger.saldoAwal)}
            </div>
          </div>
          <div>
            <div className="text-slate-600">Total Uang Masuk (Debet)</div>
            <div className="font-mono-num font-bold text-sm text-emerald-800 mt-0.5">
              {formatRupiah(ledger.totalDebet)}
            </div>
          </div>
          <div>
            <div className="text-slate-600">Total Uang Keluar (Kredit)</div>
            <div className="font-mono-num font-bold text-sm text-slate-950 mt-0.5">
              {formatRupiah(ledger.totalKredit)}
            </div>
          </div>
          <div>
            <div className="text-slate-600">Saldo Akhir BKU</div>
            <div
              className={`font-mono-num font-bold text-sm mt-0.5 ${
                ledger.saldoAkhir < 0 ? 'text-red-700' : 'text-teal-900'
              }`}
            >
              {formatRupiah(ledger.saldoAkhir)}
            </div>
          </div>
        </div>

        <table className="w-full text-[11px] border-collapse border border-slate-800">
          <thead>
            <tr className="bg-slate-100 text-slate-900">
              <th className="border border-slate-800 px-2 py-2 w-8 text-center">No</th>
              <th className="border border-slate-800 px-2 py-2 w-20 text-center">Tanggal</th>
              <th className="border border-slate-800 px-2 py-2 w-28">No. Bukti / Kwitansi</th>
              <th className="border border-slate-800 px-2 py-2 w-28">Jenis Mutasi</th>
              <th className="border border-slate-800 px-2 py-2 text-left">
                Uraian Transaksi & Rincian
              </th>
              <th className="border border-slate-800 px-2 py-2 text-right w-26">
                Masuk (Debet)
              </th>
              <th className="border border-slate-800 px-2 py-2 text-right w-26">
                Keluar (Kredit)
              </th>
              <th className="border border-slate-800 px-2 py-2 text-right w-26">Saldo Kas</th>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-slate-50 font-semibold">
              <td className="border border-slate-800 px-2 py-1.5 text-center">-</td>
              <td className="border border-slate-800 px-2 py-1.5 text-center">-</td>
              <td className="border border-slate-800 px-2 py-1.5">-</td>
              <td className="border border-slate-800 px-2 py-1.5">SALDO AWAL</td>
              <td className="border border-slate-800 px-2 py-1.5">
                Saldo Pindahan Awal ({periodeLabel})
              </td>
              <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">-</td>
              <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">-</td>
              <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                {formatRupiah(ledger.saldoAwal)}
              </td>
            </tr>

            {ledger.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="border border-slate-800 px-4 py-8 text-center text-slate-500 italic"
                >
                  Belum ada mutasi transaksi tercatat pada periode yang dipilih.
                </td>
              </tr>
            ) : (
              ledger.rows.map((row, idx) => {
                const isMasuk = row.tx.direction === 'PENERIMAAN';
                const dm = row.tx.danaMasukInfo;
                return (
                  <tr
                    key={row.tx.id}
                    className={`align-top ${isMasuk ? 'bg-emerald-50/40' : ''}`}
                  >
                    <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num whitespace-nowrap">
                      {formatDateShortID(row.tx.tanggal)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 font-mono-num">
                      <div className="font-semibold">{row.tx.noBukti}</div>
                      <div className="text-[10px] text-slate-600">{row.tx.noKwitansi}</div>
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(row.tx.id)}
                        className="no-print mt-1 inline-flex items-center gap-1 text-[10px] font-sans font-semibold text-teal-700 hover:underline"
                      >
                        <ReceiptText className="w-3 h-3" />
                        <span>Cetak Bukti</span>
                      </button>
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5">
                      <span
                        className={`inline-block font-bold text-[10px] ${
                          isMasuk ? 'text-emerald-800' : 'text-slate-800'
                        }`}
                      >
                        {row.jenisLabel}
                      </span>
                      <div className="text-[10px] text-slate-600 mt-0.5">
                        {row.tx.metodeBayar === 'TUNAI' ? 'Kas Tunai' : 'Transfer Bank'}
                      </div>
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5">
                      <div className="font-semibold text-slate-950">{row.tx.uraian}</div>
                      {isMasuk ? (
                        <div className="text-[10px] text-emerald-900 mt-0.5 space-y-0.5">
                          <div>
                            Bank/Sumber: {dm?.namaBank || row.tx.rekananNama}
                            {dm?.nomorRekening ? ` · Rek. ${dm.nomorRekening}` : ''}
                          </div>
                          {showDetails && (
                            <>
                              {(dm?.nomorSlipCek || row.tx.noNotaToko) && (
                                <div>No. Slip/Cek: {dm?.nomorSlipCek || row.tx.noNotaToko}</div>
                              )}
                              {dm?.namaPengambil && (
                                <div>
                                  Pengambil/Penyetor: {dm.namaPengambil}
                                  {dm.nipPengambil ? ` (NIP. ${dm.nipPengambil})` : ''}
                                </div>
                              )}
                              {dm?.keteranganBank && <div>Ket: {dm.keteranganBank}</div>}
                            </>
                          )}
                        </div>
                      ) : (
                        <>
                          <div className="text-[10px] text-slate-700 mt-0.5">
                            Rekanan: {row.tx.rekananNama}
                            {row.tx.noNotaToko ? ` · Nota: ${row.tx.noNotaToko}` : ''}
                            {row.ppn > 0 || row.pph > 0
                              ? ` · PPN ${formatRupiah(row.ppn)}, PPh ${formatRupiah(row.pph)}`
                              : ''}
                          </div>
                          {showDetails && row.tx.items.length > 0 && (
                            <div className="mt-1 pt-1 border-t border-slate-300 space-y-0.5">
                              {row.tx.items.map((it) => (
                                <div
                                  key={it.id}
                                  className="flex justify-between gap-2 text-[10px] text-slate-700"
                                >
                                  <span>
                                    • {it.namaBarang} ({formatNumber(it.volume)} {it.satuan} ×{' '}
                                    {formatRupiah(it.hargaSatuan)})
                                  </span>
                                  <span className="font-mono-num shrink-0">
                                    {formatRupiah(it.volume * it.hargaSatuan)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num font-semibold text-emerald-800">
                      {row.debet > 0 ? formatRupiah(row.debet) : '-'}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {row.kredit > 0 ? formatRupiah(row.kredit) : '-'}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num font-bold">
                      {formatRupiah(row.saldoBerjalan)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold text-slate-950">
              <td colSpan={5} className="border border-slate-800 px-2 py-2 text-right">
                JUMLAH MUTASI ({ledger.rows.length} TRANSAKSI) & SALDO AKHIR KAS
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num text-emerald-800">
                {formatRupiah(ledger.totalDebet)}
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                {formatRupiah(ledger.totalKredit)}
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                {formatRupiah(ledger.saldoAkhir)}
              </td>
            </tr>
          </tfoot>
        </table>

        <PrintSignatureBlock settings={settings} tanggalDokumen={docDate} />

        {showAttachments && attachmentsList.length > 0 && (
          <div className="mt-8 pt-6 border-t-2 border-slate-800 print-page-break">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-950 mb-4">
              Lampiran Bukti Slip Pengambilan Bank & Nota Transaksi ({attachmentsList.length} Transaksi)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {attachmentsList.flatMap((row) => {
                const photos = getTransactionNotaPhotos(row.tx);
                const bd = getTransactionBreakdown(row.tx);
                return photos.map((ph, idx) => (
                  <div
                    key={`${row.tx.id}-${ph.id}`}
                    className="border border-slate-800 p-3 bg-slate-50 print-break-inside-avoid"
                  >
                    <div className="text-[11px] font-bold text-slate-950">
                      {row.tx.noBukti} — {row.tx.rekananNama}
                      {photos.length > 1 ? ` (${idx + 1}/${photos.length})` : ''}
                    </div>
                    <div className="text-[10px] text-slate-600 font-mono-num mb-2">
                      {row.jenisLabel} · {formatDateShortID(row.tx.tanggal)} · {formatRupiah(bd.bruto)}
                    </div>
                    <img
                      src={ph.dataUrl}
                      alt={ph.caption || row.tx.noBukti}
                      className="w-full max-h-64 object-contain bg-white border border-slate-300"
                    />
                  </div>
                ));
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
