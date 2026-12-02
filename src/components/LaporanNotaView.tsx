import React, { useState, useMemo } from 'react';
import { Printer, Download, FileImage, FileSpreadsheet, FileDown } from 'lucide-react';
import { SchoolSettings, TransactionCategoryType, TransactionRecord } from '../types/lpj';
import {
  exportToCsv,
  formatDateShortID,
  formatNumber,
  formatRupiah,
  getMonthNameID,
  getTransactionBreakdown,
  getTransactionNotaPhotos,
} from '../utils/formatters';
import {
  exportLaporanNotaToExcel,
  exportLaporanNotaToPdf,
} from '../utils/reportExports';
import { PrintHeader, PrintSignatureBlock } from './PrintHeader';

interface LaporanNotaViewProps {
  transactions: TransactionRecord[];
  settings: SchoolSettings;
}

export const LaporanNotaView: React.FC<LaporanNotaViewProps> = ({
  transactions,
  settings,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [selectedJenis, setSelectedJenis] = useState<string>('ALL');
  const [showItemDetails, setShowItemDetails] = useState(true);
  const [showNotaImages, setShowNotaImages] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  const filteredNotas = useMemo(() => {
    return [...transactions]
      .filter((tx) => {
        if (tx.direction !== 'PENGELUARAN') return false;
        if (selectedMonth !== 'ALL' && tx.tanggal.slice(5, 7) !== selectedMonth) return false;
        if (selectedJenis !== 'ALL' && tx.jenisBelanja !== selectedJenis) return false;
        return true;
      })
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  }, [transactions, selectedMonth, selectedJenis]);

  const totals = useMemo(() => {
    let dpp = 0;
    let ppn = 0;
    let pph = 0;
    let bruto = 0;
    let netto = 0;
    filteredNotas.forEach((tx) => {
      const bd = getTransactionBreakdown(tx);
      dpp += bd.dpp;
      ppn += bd.ppnAmount;
      pph += bd.pph21Amount + bd.pph22Amount + bd.pph23Amount;
      bruto += bd.bruto;
      netto += bd.nettoDibayar;
    });
    return { dpp, ppn, pph, bruto, netto };
  }, [filteredNotas]);

  const notasWithImages = useMemo(
    () => filteredNotas.filter((t) => getTransactionNotaPhotos(t).length > 0),
    [filteredNotas]
  );

  const periodeLabel =
    selectedMonth === 'ALL'
      ? `Tahun Anggaran ${settings.tahunAnggaran} (Semua Bulan)`
      : `Bulan ${getMonthNameID(parseInt(selectedMonth, 10))} ${settings.tahunAnggaran}`;

  const docDate =
    filteredNotas.length > 0
      ? filteredNotas[filteredNotas.length - 1].tanggal
      : new Date().toISOString().slice(0, 10);

  const handleExportCsv = () => {
    exportToCsv(
      `laporan-nota-pembelian-${selectedMonth}-${settings.tahunAnggaran}.csv`,
      [
        'No',
        'Tanggal',
        'No Nota Toko',
        'No Kwitansi',
        'Nama Toko / Rekanan',
        'Uraian',
        'DPP',
        'PPN',
        'PPh 21/22/23',
        'Total Bruto Nota',
        'Netto Dibayar',
      ],
      filteredNotas.map((tx, idx) => {
        const bd = getTransactionBreakdown(tx);
        return [
          idx + 1,
          tx.tanggal,
          tx.noNotaToko || '-',
          tx.noKwitansi,
          tx.rekananNama,
          tx.uraian,
          bd.dpp,
          bd.ppnAmount,
          bd.pph21Amount + bd.pph22Amount + bd.pph23Amount,
          bd.bruto,
          bd.nettoDibayar,
        ];
      })
    );
  };

  const handleExportExcel = () => {
    exportLaporanNotaToExcel({
      settings,
      periodeLabel,
      selectedMonth,
      filteredNotas,
      totals,
      docDate,
      showItemDetails,
      showNotaImages,
    });
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportLaporanNotaToPdf({
        settings,
        periodeLabel,
        selectedMonth,
        filteredNotas,
        totals,
        docDate,
        showItemDetails,
        showNotaImages,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Control Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 no-print space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900">
              Laporan Nota Pembelian Barang, Material & Jasa (Siap Cetak)
            </h1>
            <p className="text-xs text-slate-500">
              Rekapitulasi seluruh nomor nota toko, rincian item per nota, perhitungan pajak, serta ekspor arsip Excel (.xlsx) dan PDF beserta foto nota asli.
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
              <span>Cetak (A4)</span>
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">Semua Bulan {settings.tahunAnggaran}</option>
              {Array.from({ length: 12 }, (_, i) => {
                const m = String(i + 1).padStart(2, '0');
                return (
                  <option key={m} value={m}>
                    {getMonthNameID(i + 1)} {settings.tahunAnggaran}
                  </option>
                );
              })}
            </select>

            <select
              value={selectedJenis}
              onChange={(e) => setSelectedJenis(e.target.value as TransactionCategoryType | 'ALL')}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">Semua Jenis Belanja</option>
              <option value="MATERIAL">Nota Material Bangunan</option>
              <option value="JASA_SEWA">Nota Sewa Alat / Jasa</option>
              <option value="UPAH">Daftar / Nota Upah Tukang</option>
              <option value="OPERASIONAL">Nota Operasional / ATK</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showItemDetails}
                onChange={(e) => setShowItemDetails(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Rincian Barang per Nota</span>
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showNotaImages}
                onChange={(e) => setShowNotaImages(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Sertakan Lampiran Foto Nota ({notasWithImages.length})</span>
            </label>
          </div>
        </div>
      </div>

      {/* Printable Document */}
      <div className="bg-white border border-slate-200 rounded-xl p-8 print-document text-slate-950">
        <PrintHeader
          settings={settings}
          documentTitle="LAPORAN REKAPITULASI NOTA & FAKTUR PEMBELIAN"
          documentSubtitle={`Periode: ${periodeLabel}`}
        />

        <table className="w-full text-[11px] border-collapse border border-slate-800">
          <thead>
            <tr className="bg-slate-100 text-slate-900">
              <th className="border border-slate-800 px-2 py-2 w-8 text-center">No</th>
              <th className="border border-slate-800 px-2 py-2 w-20 text-center">Tanggal</th>
              <th className="border border-slate-800 px-2 py-2 w-32">No. Nota / Kwitansi</th>
              <th className="border border-slate-800 px-2 py-2 text-left">
                Toko Rekanan & Rincian Barang Nota
              </th>
              <th className="border border-slate-800 px-2 py-2 text-right w-24">DPP</th>
              <th className="border border-slate-800 px-2 py-2 text-right w-22">PPN</th>
              <th className="border border-slate-800 px-2 py-2 text-right w-22">PPh</th>
              <th className="border border-slate-800 px-2 py-2 text-right w-26">Bruto Nota</th>
              <th className="border border-slate-800 px-2 py-2 text-right w-26">Netto Bayar</th>
            </tr>
          </thead>
          <tbody>
            {filteredNotas.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  className="border border-slate-800 px-4 py-8 text-center text-slate-500 italic"
                >
                  Tidak ada nota pembelian tercatat pada periode yang dipilih.
                </td>
              </tr>
            ) : (
              filteredNotas.map((tx, idx) => {
                const bd = getTransactionBreakdown(tx);
                const pphTotal = bd.pph21Amount + bd.pph22Amount + bd.pph23Amount;
                return (
                  <tr key={tx.id} className="align-top print-break-inside-avoid">
                    <td className="border border-slate-800 px-2 py-2 text-center font-mono-num">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-center font-mono-num whitespace-nowrap">
                      {formatDateShortID(tx.tanggal)}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 font-mono-num">
                      <div className="font-bold text-slate-950">
                        {tx.noNotaToko || '(Tanpa No. Nota)'}
                      </div>
                      <div className="text-[10px] text-slate-600">{tx.noKwitansi}</div>
                      {getTransactionNotaPhotos(tx).length > 0 && (
                        <div className="text-[9px] text-teal-800 font-sans font-semibold mt-0.5">
                          Ada {getTransactionNotaPhotos(tx).length} foto nota
                        </div>
                      )}
                    </td>
                    <td className="border border-slate-800 px-2 py-2">
                      <div className="font-bold text-slate-950">{tx.rekananNama}</div>
                      <div className="text-[10px] text-slate-700">{tx.uraian}</div>
                      {showItemDetails && tx.items.length > 0 && (
                        <div className="mt-1.5 pt-1 border-t border-slate-300 space-y-0.5">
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
                                {formatRupiah(it.volume * it.hargaSatuan)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                      {formatRupiah(bd.dpp)}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                      {bd.ppnAmount > 0 ? formatRupiah(bd.ppnAmount) : '-'}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                      {pphTotal > 0 ? formatRupiah(pphTotal) : '-'}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-right font-mono-num font-semibold">
                      {formatRupiah(bd.bruto)}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-right font-mono-num font-bold">
                      {formatRupiah(bd.nettoDibayar)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold text-slate-950">
              <td colSpan={4} className="border border-slate-800 px-2 py-2 text-right">
                TOTAL ({filteredNotas.length} NOTA / BUKTI PEMBELIAN)
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                {formatRupiah(totals.dpp)}
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                {formatRupiah(totals.ppn)}
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                {formatRupiah(totals.pph)}
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                {formatRupiah(totals.bruto)}
              </td>
              <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                {formatRupiah(totals.netto)}
              </td>
            </tr>
          </tfoot>
        </table>

        <PrintSignatureBlock settings={settings} tanggalDokumen={docDate} />

        {/* Lampiran Foto Nota Asli */}
        {showNotaImages && notasWithImages.length > 0 && (
          <div className="mt-8 pt-6 border-t-2 border-slate-800 print-page-break">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-950 mb-4 flex items-center gap-2">
              <FileImage className="w-4 h-4 no-print" />
              <span>Lampiran Foto / Scan Nota Asli Pembelian ({notasWithImages.length} Berkas)</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {notasWithImages.flatMap((tx) => {
                const bd = getTransactionBreakdown(tx);
                const photos = getTransactionNotaPhotos(tx);
                return photos.map((ph, idx) => (
                  <div
                    key={`${tx.id}-${ph.id}`}
                    className="border border-slate-800 p-3 bg-slate-50 print-break-inside-avoid"
                  >
                    <div className="text-[11px] font-bold text-slate-950">
                      {tx.noNotaToko || tx.noKwitansi} — {tx.rekananNama}
                      {photos.length > 1 ? ` (Hal. ${idx + 1}/${photos.length})` : ''}
                    </div>
                    <div className="text-[10px] text-slate-600 font-mono-num mb-2">
                      Tanggal: {formatDateShortID(tx.tanggal)} · Nilai: {formatRupiah(bd.bruto)}
                    </div>
                    <img
                      src={ph.dataUrl}
                      alt={ph.caption || `Foto Nota ${tx.noNotaToko || tx.noKwitansi}`}
                      className="w-full max-h-72 object-contain bg-white border border-slate-300"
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
