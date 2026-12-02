import React, { useState, useMemo } from 'react';
import { Printer, Download, Calendar, FileSpreadsheet, FileDown } from 'lucide-react';
import { SchoolSettings, TransactionRecord } from '../types/lpj';
import {
  exportToCsv,
  formatDateID,
  formatDateShortID,
  formatNumber,
  formatRupiah,
  getTransactionBreakdown,
} from '../utils/formatters';
import {
  exportDailyReportToExcel,
  exportDailyReportToPdf,
} from '../utils/reportExports';
import { PrintHeader, PrintSignatureBlock } from './PrintHeader';

interface DailyReportViewProps {
  transactions: TransactionRecord[];
  settings: SchoolSettings;
}

export const DailyReportView: React.FC<DailyReportViewProps> = ({
  transactions,
  settings,
}) => {
  const availableDates = useMemo(() => {
    const set = new Set<string>(transactions.map((t) => t.tanggal));
    return Array.from(set).sort((a, b) => (a < b ? 1 : -1));
  }, [transactions]);

  const [selectedDate, setSelectedDate] = useState<string>(
    availableDates[0] || new Date().toISOString().slice(0, 10)
  );
  const [showMaterialDetails, setShowMaterialDetails] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  const reportData = useMemo(() => {
    const sorted = [...transactions].sort((a, b) =>
      a.tanggal === b.tanggal
        ? a.noBukti.localeCompare(b.noBukti)
        : a.tanggal.localeCompare(b.tanggal)
    );

    let saldoAwalHari = 0;
    const todayRows: {
      tx: TransactionRecord;
      debet: number;
      kredit: number;
      ppn: number;
      pph: number;
      saldoBerjalan: number;
    }[] = [];

    let totalDebetHari = 0;
    let totalKreditHari = 0;
    let totalPpnHari = 0;
    let totalPphHari = 0;

    for (const tx of sorted) {
      const bd = getTransactionBreakdown(tx);
      const debet = tx.direction === 'PENERIMAAN' ? bd.bruto : 0;
      const kredit = tx.direction === 'PENGELUARAN' ? bd.bruto : 0;

      if (tx.tanggal < selectedDate) {
        saldoAwalHari += debet - kredit;
      } else if (tx.tanggal === selectedDate) {
        totalDebetHari += debet;
        totalKreditHari += kredit;
        totalPpnHari += bd.ppnAmount;
        totalPphHari += bd.pph21Amount + bd.pph22Amount + bd.pph23Amount;

        const running = saldoAwalHari + totalDebetHari - totalKreditHari;
        todayRows.push({
          tx,
          debet,
          kredit,
          ppn: bd.ppnAmount,
          pph: bd.pph21Amount + bd.pph22Amount + bd.pph23Amount,
          saldoBerjalan: running,
        });
      }
    }

    const saldoAkhirHari = saldoAwalHari + totalDebetHari - totalKreditHari;

    return {
      saldoAwalHari,
      todayRows,
      totalDebetHari,
      totalKreditHari,
      totalPpnHari,
      totalPphHari,
      saldoAkhirHari,
    };
  }, [transactions, selectedDate]);

  const handlePrint = () => {
    window.print();
  };

  const handleExportCsv = () => {
    const headers = [
      'Tanggal',
      'No Bukti',
      'No Kwitansi',
      'Uraian',
      'Toko / Rekanan',
      'Penerimaan (Debet)',
      'Pengeluaran Bruto (Kredit)',
      'PPN',
      'PPh 21/22/23',
      'Saldo Berjalan',
    ];
    const rows = reportData.todayRows.map((r) => [
      r.tx.tanggal,
      r.tx.noBukti,
      r.tx.noKwitansi,
      r.tx.uraian,
      r.tx.rekananNama,
      r.debet,
      r.kredit,
      r.ppn,
      r.pph,
      r.saldoBerjalan,
    ]);
    exportToCsv(`buku-laporan-harian-${selectedDate}.csv`, headers, rows);
  };

  const handleExportExcel = () => {
    exportDailyReportToExcel({
      settings,
      selectedDate,
      saldoAwalHari: reportData.saldoAwalHari,
      todayRows: reportData.todayRows,
      totalDebetHari: reportData.totalDebetHari,
      totalKreditHari: reportData.totalKreditHari,
      totalPpnHari: reportData.totalPpnHari,
      totalPphHari: reportData.totalPphHari,
      saldoAkhirHari: reportData.saldoAkhirHari,
      showMaterialDetails,
    });
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportDailyReportToPdf({
        settings,
        selectedDate,
        saldoAwalHari: reportData.saldoAwalHari,
        todayRows: reportData.todayRows,
        totalDebetHari: reportData.totalDebetHari,
        totalKreditHari: reportData.totalKreditHari,
        totalPpnHari: reportData.totalPpnHari,
        totalPphHari: reportData.totalPphHari,
        saldoAkhirHari: reportData.saldoAkhirHari,
        showMaterialDetails,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Control Bar (Hidden on Print) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 no-print space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900">
              Buku Laporan Harian (Kas & Rincian Material Harian)
            </h1>
            <p className="text-xs text-slate-500">
              Pilih tanggal transaksi untuk mencetak atau mengunduh arsip laporan kas harian (Excel .xlsx / PDF) lengkap dengan saldo awal/akhir.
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
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak (A4)</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-500" />
              <label className="text-xs font-semibold text-slate-700">Tanggal Laporan:</label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono-num border border-slate-300 rounded-lg"
              />
            </div>

            {availableDates.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-500">Tanggal tercatat:</span>
                {availableDates.slice(0, 6).map((dt) => (
                  <button
                    key={dt}
                    type="button"
                    onClick={() => setSelectedDate(dt)}
                    className={`px-2.5 py-1 text-xs font-mono-num rounded-md transition-colors ${
                      selectedDate === dt
                        ? 'bg-teal-700 text-white font-semibold'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {formatDateShortID(dt)}
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showMaterialDetails}
              onChange={(e) => setShowMaterialDetails(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            <span>Sertakan Rincian Material di Cetakan</span>
          </label>
        </div>
      </div>

      {/* Printable A4 Sheet */}
      <div className="bg-white border border-slate-200 rounded-xl p-8 print-document">
        <PrintHeader
          settings={settings}
          documentTitle="BUKU LAPORAN KAS HARIAN & RINCIAN PEMBELIAN MATERIAL"
          documentSubtitle={`Hari / Tanggal: ${formatDateID(selectedDate)}`}
        />

        {/* Ringkasan Saldo Harian */}
        <div className="grid grid-cols-4 gap-3 mb-4 text-xs border border-slate-800 p-3 bg-slate-50">
          <div>
            <div className="text-slate-600">Saldo Awal Hari</div>
            <div className="font-mono-num font-bold text-sm text-slate-950 mt-0.5">
              {formatRupiah(reportData.saldoAwalHari)}
            </div>
          </div>
          <div>
            <div className="text-slate-600">Total Penerimaan Hari Ini</div>
            <div className="font-mono-num font-bold text-sm text-emerald-800 mt-0.5">
              {formatRupiah(reportData.totalDebetHari)}
            </div>
          </div>
          <div>
            <div className="text-slate-600">Total Pengeluaran Bruto</div>
            <div className="font-mono-num font-bold text-sm text-slate-950 mt-0.5">
              {formatRupiah(reportData.totalKreditHari)}
            </div>
          </div>
          <div>
            <div className="text-slate-600">Saldo Akhir Hari</div>
            <div className="font-mono-num font-bold text-sm text-teal-900 mt-0.5">
              {formatRupiah(reportData.saldoAkhirHari)}
            </div>
          </div>
        </div>

        {/* Ledger Table */}
        <table className="w-full text-[11px] border-collapse border border-slate-800">
          <thead>
            <tr className="bg-slate-100 text-slate-900">
              <th className="border border-slate-800 px-2 py-2 w-8 text-center">No</th>
              <th className="border border-slate-800 px-2 py-2 w-28">No. Bukti / Kwitansi</th>
              <th className="border border-slate-800 px-2 py-2 text-left">
                Uraian Transaksi & Rincian Material
              </th>
              <th className="border border-slate-800 px-2 py-2 text-right w-28">Debet (Masuk)</th>
              <th className="border border-slate-800 px-2 py-2 text-right w-28">Kredit (Bruto)</th>
              <th className="border border-slate-800 px-2 py-2 text-right w-24">PPN</th>
              <th className="border border-slate-800 px-2 py-2 text-right w-24">PPh 21/22/23</th>
              <th className="border border-slate-800 px-2 py-2 text-right w-28">Saldo</th>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-slate-50 font-semibold">
              <td className="border border-slate-800 px-2 py-1.5 text-center">-</td>
              <td className="border border-slate-800 px-2 py-1.5 font-mono-num">-</td>
              <td className="border border-slate-800 px-2 py-1.5">
                Saldo Pindahan Sebelum Tanggal {formatDateID(selectedDate)}
              </td>
              <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">-</td>
              <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">-</td>
              <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">-</td>
              <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">-</td>
              <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                {formatRupiah(reportData.saldoAwalHari)}
              </td>
            </tr>

            {reportData.todayRows.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="border border-slate-800 px-4 py-8 text-center text-slate-500 italic"
                >
                  Tidak ada mutasi transaksi tercatat pada tanggal {formatDateID(selectedDate)}.
                </td>
              </tr>
            ) : (
              reportData.todayRows.map((row, idx) => {
                const isMasuk = row.tx.direction === 'PENERIMAAN';
                const dm = row.tx.danaMasukInfo;
                return (
                <tr key={row.tx.id} className={`align-top ${isMasuk ? 'bg-emerald-50/40' : ''}`}>
                  <td className="border border-slate-800 px-2 py-2 text-center font-mono-num">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-800 px-2 py-2 font-mono-num">
                    <div className="font-semibold">{row.tx.noBukti}</div>
                    <div className="text-[10px] text-slate-600">{row.tx.noKwitansi}</div>
                  </td>
                  <td className="border border-slate-800 px-2 py-2">
                    <div className="font-semibold text-slate-950">
                      {isMasuk && (
                        <span className="inline-block mr-1.5 px-1 py-0.5 text-[9px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 rounded">
                          {dm?.jenisDanaMasuk === 'PENGAMBILAN_BANK' ? 'DANA MASUK · AMBIL BANK' : 'DANA MASUK'}
                        </span>
                      )}
                      {row.tx.uraian}
                    </div>
                    <div className="text-[10px] text-slate-700 mt-0.5">
                      {isMasuk ? (
                        <>
                          Bank: {dm?.namaBank || row.tx.rekananNama}
                          {dm?.nomorRekening ? ` (${dm.nomorRekening})` : ''}
                          {dm?.nomorSlipCek ? ` · Slip/Cek: ${dm.nomorSlipCek}` : ''}
                          {dm?.namaPengambil ? ` · Pengambil: ${dm.namaPengambil}` : ''}
                        </>
                      ) : (
                        <>
                          Rekanan: {row.tx.rekananNama}
                          {row.tx.noNotaToko ? ` · Nota: ${row.tx.noNotaToko}` : ''}
                        </>
                      )}
                    </div>
                    {showMaterialDetails && row.tx.items.length > 0 && !isMasuk && (
                      <div className="mt-1.5 pt-1 border-t border-slate-300 space-y-0.5">
                        {row.tx.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex justify-between gap-2 text-[10px] text-slate-700"
                          >
                            <span>
                              • {item.namaBarang} ({formatNumber(item.volume)} {item.satuan} ×{' '}
                              {formatRupiah(item.hargaSatuan)})
                            </span>
                            <span className="font-mono-num shrink-0">
                              {formatRupiah(item.volume * item.hargaSatuan)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="border border-slate-800 px-2 py-2 text-right font-mono-num text-emerald-800 font-semibold">
                    {row.debet > 0 ? formatRupiah(row.debet) : '-'}
                  </td>
                  <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                    {row.kredit > 0 ? formatRupiah(row.kredit) : '-'}
                  </td>
                  <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                    {row.ppn > 0 ? formatRupiah(row.ppn) : '-'}
                  </td>
                  <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                    {row.pph > 0 ? formatRupiah(row.pph) : '-'}
                  </td>
                  <td className="border border-slate-800 px-2 py-2 text-right font-mono-num font-semibold">
                    {formatRupiah(row.saldoBerjalan)}
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold text-slate-950">
              <td colSpan={3} className="border border-slate-800 px-2 py-2 text-right">
                JUMLAH MUTASI HARI INI & SALDO AKHIR
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                {formatRupiah(reportData.totalDebetHari)}
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                {formatRupiah(reportData.totalKreditHari)}
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                {formatRupiah(reportData.totalPpnHari)}
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                {formatRupiah(reportData.totalPphHari)}
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                {formatRupiah(reportData.saldoAkhirHari)}
              </td>
            </tr>
          </tfoot>
        </table>

        <PrintSignatureBlock settings={settings} tanggalDokumen={selectedDate} />
      </div>
    </div>
  );
};
