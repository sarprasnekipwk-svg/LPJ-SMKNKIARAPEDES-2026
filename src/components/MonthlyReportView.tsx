import React, { useState, useMemo } from 'react';
import { Printer, Download } from 'lucide-react';
import { RabCategory, SchoolSettings, TransactionRecord } from '../types/lpj';
import {
  exportToCsv,
  formatDateShortID,
  formatNumber,
  formatRupiah,
  getMonthNameID,
  getTransactionBreakdown,
} from '../utils/formatters';
import { PrintHeader, PrintSignatureBlock } from './PrintHeader';

interface MonthlyReportViewProps {
  transactions: TransactionRecord[];
  rabCategories: RabCategory[];
  settings: SchoolSettings;
}

type MonthlySubTab = 'bku' | 'material' | 'pajak' | 'rab';

export const MonthlyReportView: React.FC<MonthlyReportViewProps> = ({
  transactions,
  rabCategories,
  settings,
}) => {
  const defaultMonth = useMemo(() => {
    if (transactions.length === 0) return '11';
    const sorted = [...transactions].sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1));
    return sorted[0].tanggal.slice(5, 7);
  }, [transactions]);

  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);
  const [subTab, setSubTab] = useState<MonthlySubTab>('bku');
  const [showRabSubItems, setShowRabSubItems] = useState<boolean>(true);

  const monthPrefix = `${settings.tahunAnggaran}-${selectedMonth}`;
  const monthName = getMonthNameID(parseInt(selectedMonth, 10));

  const lastDayOfMonth = useMemo(() => {
    const year = parseInt(settings.tahunAnggaran, 10) || 2026;
    const m = parseInt(selectedMonth, 10) || 1;
    const d = new Date(year, m, 0).getDate();
    return `${year}-${selectedMonth}-${String(d).padStart(2, '0')}`;
  }, [settings.tahunAnggaran, selectedMonth]);

  const monthlyData = useMemo(() => {
    const sorted = [...transactions].sort((a, b) =>
      a.tanggal === b.tanggal
        ? a.noBukti.localeCompare(b.noBukti)
        : a.tanggal.localeCompare(b.tanggal)
    );

    let saldoAwalBulan = 0;
    const bkuRows: {
      tx: TransactionRecord;
      debet: number;
      kredit: number;
      saldoBerjalan: number;
    }[] = [];

    let totalDebet = 0;
    let totalKredit = 0;

    // Material rows
    const materialRows: {
      tanggal: string;
      noBukti: string;
      noNota: string;
      rekanan: string;
      namaBarang: string;
      spesifikasi: string;
      volume: number;
      satuan: string;
      hargaSatuan: number;
      total: number;
    }[] = [];

    // Tax rows
    const taxRows: {
      tx: TransactionRecord;
      dpp: number;
      ppn: number;
      pph21: number;
      pph22: number;
      pph23: number;
      totalPajak: number;
    }[] = [];

    // RAB cumulative
    const rabPrev: Record<string, number> = {};
    const rabCurr: Record<string, number> = {};
    const rabSubPrev: Record<string, number> = {};
    const rabSubCurr: Record<string, number> = {};

    for (const tx of sorted) {
      const bd = getTransactionBreakdown(tx);
      const txMonthPrefix = tx.tanggal.slice(0, 7);
      const debet = tx.direction === 'PENERIMAAN' ? bd.bruto : 0;
      const kredit = tx.direction === 'PENGELUARAN' ? bd.bruto : 0;

      if (txMonthPrefix < monthPrefix) {
        saldoAwalBulan += debet - kredit;
        if (tx.direction === 'PENGELUARAN') {
          rabPrev[tx.rabCategoryId] = (rabPrev[tx.rabCategoryId] || 0) + bd.bruto;
          if (tx.rabSubItemId) {
            rabSubPrev[tx.rabSubItemId] = (rabSubPrev[tx.rabSubItemId] || 0) + bd.bruto;
          }
        }
      } else if (txMonthPrefix === monthPrefix) {
        totalDebet += debet;
        totalKredit += kredit;
        bkuRows.push({
          tx,
          debet,
          kredit,
          saldoBerjalan: saldoAwalBulan + totalDebet - totalKredit,
        });

        if (tx.direction === 'PENGELUARAN') {
          rabCurr[tx.rabCategoryId] = (rabCurr[tx.rabCategoryId] || 0) + bd.bruto;
          if (tx.rabSubItemId) {
            rabSubCurr[tx.rabSubItemId] = (rabSubCurr[tx.rabSubItemId] || 0) + bd.bruto;
          }

          if (tx.jenisBelanja === 'MATERIAL') {
            tx.items.forEach((it) => {
              materialRows.push({
                tanggal: tx.tanggal,
                noBukti: tx.noBukti,
                noNota: tx.noNotaToko || tx.noKwitansi,
                rekanan: tx.rekananNama,
                namaBarang: it.namaBarang,
                spesifikasi: it.spesifikasi,
                volume: it.volume,
                satuan: it.satuan,
                hargaSatuan: it.hargaSatuan,
                total: Math.round(it.volume * it.hargaSatuan),
              });
            });
          }

          if (bd.totalPajak > 0) {
            taxRows.push({
              tx,
              dpp: bd.dpp,
              ppn: bd.ppnAmount,
              pph21: bd.pph21Amount,
              pph22: bd.pph22Amount,
              pph23: bd.pph23Amount,
              totalPajak: bd.totalPajak,
            });
          }
        }
      }
    }

    const saldoAkhirBulan = saldoAwalBulan + totalDebet - totalKredit;

    return {
      saldoAwalBulan,
      bkuRows,
      totalDebet,
      totalKredit,
      saldoAkhirBulan,
      materialRows,
      totalMaterial: materialRows.reduce((s, r) => s + r.total, 0),
      taxRows,
      taxTotals: {
        dpp: taxRows.reduce((s, r) => s + r.dpp, 0),
        ppn: taxRows.reduce((s, r) => s + r.ppn, 0),
        pph21: taxRows.reduce((s, r) => s + r.pph21, 0),
        pph22: taxRows.reduce((s, r) => s + r.pph22, 0),
        pph23: taxRows.reduce((s, r) => s + r.pph23, 0),
        total: taxRows.reduce((s, r) => s + r.totalPajak, 0),
      },
      rabPrev,
      rabCurr,
      rabSubPrev,
      rabSubCurr,
    };
  }, [transactions, monthPrefix]);

  const handleExportCsv = () => {
    if (subTab === 'bku') {
      exportToCsv(
        `BKU-${monthName}-${settings.tahunAnggaran}.csv`,
        ['Tanggal', 'No Bukti', 'No Kwitansi', 'Uraian', 'Debet', 'Kredit', 'Saldo'],
        monthlyData.bkuRows.map((r) => [
          r.tx.tanggal,
          r.tx.noBukti,
          r.tx.noKwitansi,
          r.tx.uraian,
          r.debet,
          r.kredit,
          r.saldoBerjalan,
        ])
      );
    } else if (subTab === 'material') {
      exportToCsv(
        `Rekap-Material-${monthName}-${settings.tahunAnggaran}.csv`,
        ['Tanggal', 'No Bukti', 'No Nota', 'Toko Rekanan', 'Nama Material', 'Spesifikasi', 'Volume', 'Satuan', 'Harga Satuan', 'Total'],
        monthlyData.materialRows.map((r) => [
          r.tanggal,
          r.noBukti,
          r.noNota,
          r.rekanan,
          r.namaBarang,
          r.spesifikasi,
          r.volume,
          r.satuan,
          r.hargaSatuan,
          r.total,
        ])
      );
    } else if (subTab === 'pajak') {
      exportToCsv(
        `Buku-Pajak-${monthName}-${settings.tahunAnggaran}.csv`,
        ['Tanggal', 'No Bukti', 'Rekanan', 'NPWP', 'DPP', 'PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'Total Pajak', 'Status', 'NTPN'],
        monthlyData.taxRows.map((r) => [
          r.tx.tanggal,
          r.tx.noBukti,
          r.tx.rekananNama,
          r.tx.rekananNpwp || 'Non-NPWP',
          r.dpp,
          r.ppn,
          r.pph21,
          r.pph22,
          r.pph23,
          r.totalPajak,
          r.tx.taxConfig.statusSetor,
          r.tx.taxConfig.ntpn || '',
        ])
      );
    } else {
      const csvRows: (string | number)[][] = [];
      rabCategories.forEach((c) => {
        const prev = monthlyData.rabPrev[c.id] || 0;
        const curr = monthlyData.rabCurr[c.id] || 0;
        const tot = prev + curr;
        csvRows.push([c.kode, c.nama, c.paguAnggaran, prev, curr, tot, c.paguAnggaran - tot]);
        if (showRabSubItems && c.subPekerjaan && c.subPekerjaan.length > 0) {
          c.subPekerjaan.forEach((sub) => {
            const sp = monthlyData.rabSubPrev[sub.id] || 0;
            const sc = monthlyData.rabSubCurr[sub.id] || 0;
            const st = sp + sc;
            csvRows.push([
              sub.kode,
              `  - ${sub.nama}`,
              sub.paguAnggaran,
              sp,
              sc,
              st,
              sub.paguAnggaran - st,
            ]);
          });
        }
      });
      exportToCsv(
        `Realisasi-RAB-${monthName}-${settings.tahunAnggaran}.csv`,
        ['Kode', 'Komponen / Sub-Pekerjaan RAB', 'Pagu', 'Realisasi s.d. Bulan Lalu', 'Realisasi Bulan Ini', 'Total Realisasi', 'Sisa Pagu'],
        csvRows
      );
    }
  };

  const docTitleMap: Record<MonthlySubTab, string> = {
    bku: 'BUKU KAS UMUM (BKU) BULANAN',
    material: 'REKAPITULASI PEMBELIAN MATERIAL BANGUNAN BULANAN',
    pajak: 'BUKU PEMBANTU PAJAK (PPN, PPh 21, PPh 22 & PPh 23)',
    rab: 'LAPORAN REALISASI ANGGARAN BIAYA (RAB) REVITALISASI',
  };

  return (
    <div className="space-y-4">
      {/* Control Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 no-print space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900">
              Buku Laporan Bulanan LPJ (Siap Cetak)
            </h1>
            <p className="text-xs text-slate-500">
              Pilih bulan dan jenis buku laporan untuk dicetak sebagai berkas pertanggungjawaban resmi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
            >
              {Array.from({ length: 12 }, (_, i) => {
                const m = String(i + 1).padStart(2, '0');
                return (
                  <option key={m} value={m}>
                    Bulan {getMonthNameID(i + 1)} {settings.tahunAnggaran}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Laporan Bulanan (A4)</span>
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {(
              [
                { id: 'bku', label: 'Buku Kas Umum (BKU)' },
                { id: 'material', label: 'Pembelian Material' },
                { id: 'pajak', label: 'Buku Pembantu Pajak' },
                { id: 'rab', label: 'Realisasi RAB' },
              ] as { id: MonthlySubTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  subTab === t.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {subTab === 'rab' && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showRabSubItems}
                onChange={(e) => setShowRabSubItems(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Tampilkan Sub-Pekerjaan Terperinci</span>
            </label>
          )}
        </div>
      </div>

      {/* Printable Sheet */}
      <div className="bg-white border border-slate-200 rounded-xl p-8 print-document">
        <PrintHeader
          settings={settings}
          documentTitle={docTitleMap[subTab]}
          documentSubtitle={`Periode Bulan: ${monthName} ${settings.tahunAnggaran}`}
        />

        {/* SUB-TAB 1: BKU BULANAN */}
        {subTab === 'bku' && (
          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-800 px-2 py-2 w-8 text-center">No</th>
                <th className="border border-slate-800 px-2 py-2 w-20 text-center">Tanggal</th>
                <th className="border border-slate-800 px-2 py-2 w-28">No. Bukti</th>
                <th className="border border-slate-800 px-2 py-2 text-left">Uraian Transaksi</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-28">Penerimaan (Debet)</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-28">Pengeluaran (Kredit)</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-28">Saldo Kas</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-slate-50 font-semibold">
                <td className="border border-slate-800 px-2 py-1.5 text-center">-</td>
                <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                  01/{selectedMonth}/{settings.tahunAnggaran}
                </td>
                <td className="border border-slate-800 px-2 py-1.5">-</td>
                <td className="border border-slate-800 px-2 py-1.5">
                  Saldo Awal Bulan {monthName} {settings.tahunAnggaran}
                </td>
                <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">-</td>
                <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">-</td>
                <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                  {formatRupiah(monthlyData.saldoAwalBulan)}
                </td>
              </tr>

              {monthlyData.bkuRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="border border-slate-800 px-4 py-8 text-center text-slate-500 italic">
                    Belum ada transaksi pada bulan {monthName} {settings.tahunAnggaran}.
                  </td>
                </tr>
              ) : (
                monthlyData.bkuRows.map((row, idx) => {
                  const isMasuk = row.tx.direction === 'PENERIMAAN';
                  const dm = row.tx.danaMasukInfo;
                  return (
                  <tr key={row.tx.id} className={isMasuk ? 'bg-emerald-50/40' : ''}>
                    <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num whitespace-nowrap">
                      {formatDateShortID(row.tx.tanggal)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 font-mono-num">
                      <div>{row.tx.noBukti}</div>
                      <div className="text-[10px] text-slate-600">{row.tx.noKwitansi}</div>
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5">
                      <div className="font-medium text-slate-950">
                        {isMasuk && (
                          <span className="inline-block mr-1.5 px-1 py-0.5 text-[9px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 rounded">
                            {dm?.jenisDanaMasuk === 'PENGAMBILAN_BANK' ? 'DANA MASUK · AMBIL BANK' : 'DANA MASUK'}
                          </span>
                        )}
                        {row.tx.uraian}
                      </div>
                      <div className="text-[10px] text-slate-600">
                        {isMasuk ? (
                          <>
                            {dm?.namaBank || row.tx.rekananNama}
                            {dm?.nomorSlipCek ? ` · Slip/Cek: ${dm.nomorSlipCek}` : ''}
                            {dm?.namaPengambil ? ` · Pengambil: ${dm.namaPengambil}` : ''}
                          </>
                        ) : (
                          row.tx.rekananNama
                        )}
                      </div>
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num text-emerald-800 font-semibold">
                      {row.debet > 0 ? formatRupiah(row.debet) : '-'}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {row.kredit > 0 ? formatRupiah(row.kredit) : '-'}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num font-semibold">
                      {formatRupiah(row.saldoBerjalan)}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-950">
                <td colSpan={4} className="border border-slate-800 px-2 py-2 text-right">
                  JUMLAH MUTASI BULAN {monthName.toUpperCase()} & SALDO AKHIR
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(monthlyData.totalDebet)}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(monthlyData.totalKredit)}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(monthlyData.saldoAkhirBulan)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}

        {/* SUB-TAB 2: PEMBELIAN MATERIAL */}
        {subTab === 'material' && (
          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-800 px-2 py-2 w-8 text-center">No</th>
                <th className="border border-slate-800 px-2 py-2 w-20 text-center">Tanggal</th>
                <th className="border border-slate-800 px-2 py-2 w-28">No. Nota / Toko</th>
                <th className="border border-slate-800 px-2 py-2 text-left">Nama Material & Spesifikasi</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-16">Vol</th>
                <th className="border border-slate-800 px-2 py-2 w-16 text-center">Satuan</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-24">Harga Satuan</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-28">Jumlah Harga</th>
              </tr>
            </thead>
            <tbody>
              {monthlyData.materialRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="border border-slate-800 px-4 py-8 text-center text-slate-500 italic">
                    Belum ada pembelian material bangunan tercatat pada bulan {monthName} {settings.tahunAnggaran}.
                  </td>
                </tr>
              ) : (
                monthlyData.materialRows.map((row, idx) => (
                  <tr key={`${row.noBukti}-${idx}`}>
                    <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num whitespace-nowrap">
                      {formatDateShortID(row.tanggal)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5">
                      <div className="font-mono-num font-semibold">{row.noNota}</div>
                      <div className="text-[10px] text-slate-600">{row.rekanan}</div>
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5">
                      <div className="font-medium text-slate-950">{row.namaBarang}</div>
                      {row.spesifikasi && (
                        <div className="text-[10px] text-slate-600">{row.spesifikasi}</div>
                      )}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {formatNumber(row.volume)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-center">{row.satuan}</td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {formatRupiah(row.hargaSatuan)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num font-semibold">
                      {formatRupiah(row.total)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-950">
                <td colSpan={7} className="border border-slate-800 px-2 py-2 text-right">
                  TOTAL NILAI PEMBELIAN MATERIAL BULAN {monthName.toUpperCase()}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(monthlyData.totalMaterial)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}

        {/* SUB-TAB 3: BUKU PEMBANTU PAJAK */}
        {subTab === 'pajak' && (
          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-800 px-2 py-2 w-8 text-center">No</th>
                <th className="border border-slate-800 px-2 py-2 w-20 text-center">Tanggal</th>
                <th className="border border-slate-800 px-2 py-2 text-left">Rekanan / NPWP / No. Bukti</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-24">DPP</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-22">PPN</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-20">PPh 21</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-20">PPh 22</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-20">PPh 23</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-24">Total Pajak</th>
                <th className="border border-slate-800 px-2 py-2 w-28">Status / NTPN</th>
              </tr>
            </thead>
            <tbody>
              {monthlyData.taxRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="border border-slate-800 px-4 py-8 text-center text-slate-500 italic">
                    Tidak ada transaksi kena pajak tercatat pada bulan {monthName} {settings.tahunAnggaran}.
                  </td>
                </tr>
              ) : (
                monthlyData.taxRows.map((r, idx) => (
                  <tr key={r.tx.id}>
                    <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num whitespace-nowrap">
                      {formatDateShortID(r.tx.tanggal)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5">
                      <div className="font-semibold text-slate-950">{r.tx.rekananNama}</div>
                      <div className="text-[10px] font-mono-num text-slate-600">
                        {r.tx.noBukti} · {r.tx.rekananHasNpwp ? `NPWP: ${r.tx.rekananNpwp}` : 'Non-NPWP'}
                      </div>
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {formatRupiah(r.dpp)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {r.ppn > 0 ? formatRupiah(r.ppn) : '-'}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {r.pph21 > 0 ? formatRupiah(r.pph21) : '-'}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {r.pph22 > 0 ? formatRupiah(r.pph22) : '-'}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                      {r.pph23 > 0 ? formatRupiah(r.pph23) : '-'}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num font-semibold">
                      {formatRupiah(r.totalPajak)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-[10px]">
                      {r.tx.taxConfig.statusSetor === 'SUDAH_SETOR' ? (
                        <div>
                          <div className="font-semibold text-emerald-800">Sudah Setor</div>
                          {r.tx.taxConfig.ntpn && (
                            <div className="font-mono-num text-slate-700">{r.tx.taxConfig.ntpn}</div>
                          )}
                        </div>
                      ) : (
                        <span className="font-semibold text-amber-800">Belum Setor</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-950">
                <td colSpan={3} className="border border-slate-800 px-2 py-2 text-right">
                  JUMLAH PAJAK BULAN {monthName.toUpperCase()}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(monthlyData.taxTotals.dpp)}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(monthlyData.taxTotals.ppn)}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(monthlyData.taxTotals.pph21)}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(monthlyData.taxTotals.pph22)}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(monthlyData.taxTotals.pph23)}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(monthlyData.taxTotals.total)}
                </td>
                <td className="border border-slate-800 px-2 py-2" />
              </tr>
            </tfoot>
          </table>
        )}

        {/* SUB-TAB 4: REALISASI RAB */}
        {subTab === 'rab' && (
          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-800 px-2 py-2 w-12 text-center">Kode</th>
                <th className="border border-slate-800 px-2 py-2 text-left">Uraian Komponen Pekerjaan RAB</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-28">Pagu Anggaran</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-28">s.d. Bulan Lalu</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-28">Bulan Ini</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-28">s.d. Bulan Ini</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-28">Sisa Anggaran</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-14">%</th>
              </tr>
            </thead>
            <tbody>
              {rabCategories.map((cat) => {
                const prev = monthlyData.rabPrev[cat.id] || 0;
                const curr = monthlyData.rabCurr[cat.id] || 0;
                const tot = prev + curr;
                const sisa = cat.paguAnggaran - tot;
                const pct =
                  cat.paguAnggaran > 0 ? Math.round((tot / cat.paguAnggaran) * 1000) / 10 : 0;
                const subs = showRabSubItems ? cat.subPekerjaan || [] : [];
                return (
                  <React.Fragment key={cat.id}>
                    <tr className={subs.length > 0 ? 'bg-slate-50/80 font-semibold' : ''}>
                      <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-num font-semibold">
                        {cat.kode}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 font-semibold">
                        {cat.nama}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                        {formatRupiah(cat.paguAnggaran)}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                        {formatRupiah(prev)}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                        {formatRupiah(curr)}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num font-semibold">
                        {formatRupiah(tot)}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                        {formatRupiah(sisa)}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                        {pct}%
                      </td>
                    </tr>
                    {subs.map((sub) => {
                      const sPrev = monthlyData.rabSubPrev[sub.id] || 0;
                      const sCurr = monthlyData.rabSubCurr[sub.id] || 0;
                      const sTot = sPrev + sCurr;
                      const sSisa = sub.paguAnggaran - sTot;
                      const sPct =
                        sub.paguAnggaran > 0
                          ? Math.round((sTot / sub.paguAnggaran) * 1000) / 10
                          : 0;
                      return (
                        <tr key={sub.id} className="text-[10px]">
                          <td className="border border-slate-800 px-2 py-1 text-center font-mono-num text-slate-700">
                            {sub.kode}
                          </td>
                          <td className="border border-slate-800 pl-5 pr-2 py-1 text-slate-800">
                            └ {sub.nama}
                          </td>
                          <td className="border border-slate-800 px-2 py-1 text-right font-mono-num text-slate-700">
                            {formatRupiah(sub.paguAnggaran)}
                          </td>
                          <td className="border border-slate-800 px-2 py-1 text-right font-mono-num text-slate-700">
                            {formatRupiah(sPrev)}
                          </td>
                          <td className="border border-slate-800 px-2 py-1 text-right font-mono-num text-slate-700">
                            {formatRupiah(sCurr)}
                          </td>
                          <td className="border border-slate-800 px-2 py-1 text-right font-mono-num font-medium">
                            {formatRupiah(sTot)}
                          </td>
                          <td className="border border-slate-800 px-2 py-1 text-right font-mono-num text-slate-700">
                            {formatRupiah(sSisa)}
                          </td>
                          <td className="border border-slate-800 px-2 py-1 text-right font-mono-num text-slate-700">
                            {sPct}%
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </tbody>
            <tfoot>
              {(() => {
                const totPagu = rabCategories.reduce((s, c) => s + c.paguAnggaran, 0);
                const totPrev = rabCategories.reduce((s, c) => s + (monthlyData.rabPrev[c.id] || 0), 0);
                const totCurr = rabCategories.reduce((s, c) => s + (monthlyData.rabCurr[c.id] || 0), 0);
                const totAll = totPrev + totCurr;
                const totSisa = totPagu - totAll;
                const totPct = totPagu > 0 ? Math.round((totAll / totPagu) * 1000) / 10 : 0;
                return (
                  <tr className="bg-slate-100 font-bold text-slate-950">
                    <td colSpan={2} className="border border-slate-800 px-2 py-2 text-right">
                      JUMLAH TOTAL ANGGARAN & REALISASI
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                      {formatRupiah(totPagu)}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                      {formatRupiah(totPrev)}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                      {formatRupiah(totCurr)}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                      {formatRupiah(totAll)}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                      {formatRupiah(totSisa)}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                      {totPct}%
                    </td>
                  </tr>
                );
              })()}
            </tfoot>
          </table>
        )}

        <PrintSignatureBlock settings={settings} tanggalDokumen={lastDayOfMonth} />
      </div>
    </div>
  );
};
