import React, { useState, useMemo } from 'react';
import { Printer, Download, Plus, Pencil, Users } from 'lucide-react';
import { RabCategory, SchoolSettings, TransactionRecord } from '../types/lpj';
import {
  exportToCsv,
  formatDateID,
  formatNumber,
  formatRupiah,
  getRabLabelInfo,
  getTransactionBreakdown,
  terbilangRupiah,
} from '../utils/formatters';
import { PrintHeader, PrintSignatureBlock } from './PrintHeader';

interface HonorTukangViewProps {
  transactions: TransactionRecord[];
  rabCategories: RabCategory[];
  settings: SchoolSettings;
  canEdit?: boolean;
  onAddHonorTransaction: () => void;
  onEditTransaction: (tx: TransactionRecord) => void;
}

export const HonorTukangView: React.FC<HonorTukangViewProps> = ({
  transactions,
  rabCategories,
  settings,
  canEdit = true,
  onAddHonorTransaction,
  onEditTransaction,
}) => {
  const upahList = useMemo(() => {
    return [...transactions]
      .filter((t) => t.jenisBelanja === 'UPAH')
      .sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1));
  }, [transactions]);

  const [selectedId, setSelectedId] = useState<string>(upahList[0]?.id || '');

  const activeTx = useMemo(() => {
    return upahList.find((t) => t.id === selectedId) || upahList[0] || null;
  }, [upahList, selectedId]);

  const workerRows = useMemo(() => {
    if (!activeTx) return [];
    const pphRate = activeTx.taxConfig.pph21Enabled
      ? Number(activeTx.taxConfig.pph21Rate) || 0
      : 0;

    if (activeTx.upahRecipients && activeTx.upahRecipients.length > 0) {
      return activeTx.upahRecipients.map((w) => {
        const bruto = Math.round((Number(w.jumlahHari) || 0) * (Number(w.upahHarian) || 0));
        const pph21 = Math.floor((bruto * pphRate) / 100);
        const netto = Math.max(0, bruto - pph21);
        return {
          id: w.id,
          nama: w.nama,
          jabatan: w.jabatan,
          jumlahHari: w.jumlahHari,
          upahHarian: w.upahHarian,
          bruto,
          pph21,
          netto,
          keterangan: w.keterangan || '',
        };
      });
    }

    // Fallback jika belum dipecah per orang
    return activeTx.items.map((it) => {
      const bruto = Math.round((Number(it.volume) || 0) * (Number(it.hargaSatuan) || 0));
      const pph21 = Math.floor((bruto * pphRate) / 100);
      const netto = Math.max(0, bruto - pph21);
      return {
        id: it.id,
        nama: it.namaBarang,
        jabatan: it.spesifikasi || 'Tenaga Kerja',
        jumlahHari: it.volume,
        upahHarian: it.hargaSatuan,
        bruto,
        pph21,
        netto,
        keterangan: '',
      };
    });
  }, [activeTx]);

  const totals = useMemo(() => {
    return {
      totalHari: workerRows.reduce((s, r) => s + (Number(r.jumlahHari) || 0), 0),
      totalBruto: workerRows.reduce((s, r) => s + r.bruto, 0),
      totalPph21: workerRows.reduce((s, r) => s + r.pph21, 0),
      totalNetto: workerRows.reduce((s, r) => s + r.netto, 0),
    };
  }, [workerRows]);

  const handleExportCsv = () => {
    if (!activeTx) return;
    exportToCsv(
      `daftar-honor-tukang-${activeTx.noBukti}.csv`,
      [
        'No',
        'Nama Pekerja / Tukang',
        'Jabatan',
        'Hari Kerja (HOK)',
        'Upah Harian',
        'Jumlah Bruto',
        'Potongan PPh 21',
        'Jumlah Diterima (Netto)',
        'Keterangan',
      ],
      workerRows.map((r, i) => [
        i + 1,
        r.nama,
        r.jabatan,
        r.jumlahHari,
        r.upahHarian,
        r.bruto,
        r.pph21,
        r.netto,
        r.keterangan,
      ])
    );
  };

  return (
    <div className="space-y-4">
      {/* Control Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 no-print space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900">
              Daftar Penerimaan Honor / Upah Tukang (Siap Cetak)
            </h1>
            <p className="text-xs text-slate-500">
              Dokumen tanda terima upah harian dan borongan pekerja konstruksi lengkap dengan potongan PPh Pasal 21 dan kolom tanda tangan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canEdit && (
              <button
                type="button"
                onClick={onAddHonorTransaction}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Input Honor Tukang</span>
              </button>
            )}
            {activeTx && (
              <>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onEditTransaction(activeTx)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Daftar Tukang</span>
                  </button>
                )}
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
                  <span>Cetak Daftar Honor (A4)</span>
                </button>
              </>
            )}
          </div>
        </div>

        {upahList.length > 0 && (
          <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="text-xs font-semibold text-slate-700 shrink-0">
              Pilih Pembayaran Upah:
            </label>
            <select
              value={activeTx?.id || ''}
              onChange={(e) => setSelectedId(e.target.value)}
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              {upahList.map((tx) => {
                const bd = getTransactionBreakdown(tx);
                return (
                  <option key={tx.id} value={tx.id}>
                    {tx.noBukti} — {formatDateID(tx.tanggal)} — {tx.uraian} ({formatRupiah(bd.bruto)})
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {/* Printable Document */}
      {!activeTx ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <Users className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-700">
            Belum ada transaksi pengeluaran Honor / Upah Tukang yang tercatat.
          </p>
          <p className="text-xs text-slate-500">
            Tambahkan transaksi dengan jenis "Upah Tukang / Tenaga Kerja" dan isi daftar nama tukangnya.
          </p>
          <button
            type="button"
            onClick={onAddHonorTransaction}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Honor Tukang Baru</span>
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-8 print-document text-slate-950">
          <PrintHeader
            settings={settings}
            documentTitle="DAFTAR PENERIMAAN HONOR / UPAH TENAGA KERJA KONSTRUKSI"
            documentSubtitle={activeTx.uraian}
          />

          {/* Metadata Header */}
          <div className="grid grid-cols-2 gap-4 text-[11px] mb-4 border border-slate-800 p-3 bg-slate-50">
            <div className="space-y-1">
              <div>
                <span className="text-slate-600 inline-block w-32">Nomor Bukti / BKU</span>:{' '}
                <span className="font-mono-num font-bold">{activeTx.noBukti}</span>
              </div>
              <div>
                <span className="text-slate-600 inline-block w-32">Nomor Kwitansi</span>:{' '}
                <span className="font-mono-num font-semibold">{activeTx.noKwitansi}</span>
              </div>
              <div>
                <span className="text-slate-600 inline-block w-32">Komponen RAB</span>:{' '}
                <span className="font-semibold">
                  {getRabLabelInfo(rabCategories, activeTx.rabCategoryId, activeTx.rabSubItemId).fullLabel}
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <div>
                <span className="text-slate-600 inline-block w-32">Tanggal Pembayaran</span>:{' '}
                <span className="font-semibold">{formatDateID(activeTx.tanggal)}</span>
              </div>
              <div>
                <span className="text-slate-600 inline-block w-32">Koordinator / Mandor</span>:{' '}
                <span className="font-semibold">{activeTx.rekananNama}</span>
              </div>
              <div>
                <span className="text-slate-600 inline-block w-32">Tarif PPh Pasal 21</span>:{' '}
                <span className="font-mono-num font-semibold">
                  {activeTx.taxConfig.pph21Enabled
                    ? `${activeTx.taxConfig.pph21Rate}% (${activeTx.taxConfig.statusSetor === 'SUDAH_SETOR' ? 'Sudah Setor' : 'Belum Setor'})`
                    : '0% (Bebas PPh 21)'}
                </span>
              </div>
            </div>
          </div>

          {/* Worker Payroll Table with Signature Column */}
          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-800 px-2 py-2 w-8 text-center">No</th>
                <th className="border border-slate-800 px-2 py-2 text-left">Nama Tukang / Pekerja</th>
                <th className="border border-slate-800 px-2 py-2 text-left w-32">Jabatan / Keahlian</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-16">HOK</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-24">Upah / Hari</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-28">Jumlah Bruto</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-24">Pot. PPh 21</th>
                <th className="border border-slate-800 px-2 py-2 text-right w-28">Diterima (Netto)</th>
                <th className="border border-slate-800 px-2 py-2 text-center w-32">Tanda Tangan</th>
              </tr>
            </thead>
            <tbody>
              {workerRows.map((w, idx) => (
                <tr key={w.id} className="print-break-inside-avoid">
                  <td className="border border-slate-800 px-2 py-2.5 text-center font-mono-num">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-800 px-2 py-2.5 font-semibold text-slate-950">
                    {w.nama}
                    {w.keterangan && (
                      <div className="text-[9px] font-normal text-slate-600">{w.keterangan}</div>
                    )}
                  </td>
                  <td className="border border-slate-800 px-2 py-2.5">{w.jabatan}</td>
                  <td className="border border-slate-800 px-2 py-2.5 text-right font-mono-num">
                    {formatNumber(w.jumlahHari)}
                  </td>
                  <td className="border border-slate-800 px-2 py-2.5 text-right font-mono-num">
                    {formatRupiah(w.upahHarian)}
                  </td>
                  <td className="border border-slate-800 px-2 py-2.5 text-right font-mono-num">
                    {formatRupiah(w.bruto)}
                  </td>
                  <td className="border border-slate-800 px-2 py-2.5 text-right font-mono-num">
                    {w.pph21 > 0 ? formatRupiah(w.pph21) : '-'}
                  </td>
                  <td className="border border-slate-800 px-2 py-2.5 text-right font-mono-num font-bold">
                    {formatRupiah(w.netto)}
                  </td>
                  <td className="border border-slate-800 px-2 py-2.5 text-[10px] text-slate-500">
                    <div className={idx % 2 === 0 ? 'text-left' : 'text-right'}>
                      {idx + 1}. ................
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-950">
                <td colSpan={3} className="border border-slate-800 px-2 py-2 text-right">
                  JUMLAH TOTAL ({workerRows.length} Pekerja)
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatNumber(totals.totalHari)}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right">-</td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(totals.totalBruto)}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(totals.totalPph21)}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right font-mono-num">
                  {formatRupiah(totals.totalNetto)}
                </td>
                <td className="border border-slate-800 px-2 py-2" />
              </tr>
            </tfoot>
          </table>

          <div className="mt-3 p-2.5 border border-slate-800 bg-slate-50 text-[11px] space-y-1 print-break-inside-avoid">
            <div>
              <span className="font-semibold">Terbilang Bruto:</span>{' '}
              <span className="italic">{terbilangRupiah(totals.totalBruto)}</span>
            </div>
            <div>
              <span className="font-semibold">Terbilang Netto Diterima Pekerja:</span>{' '}
              <span className="italic">{terbilangRupiah(totals.totalNetto)}</span>
            </div>
          </div>

          <PrintSignatureBlock settings={settings} tanggalDokumen={activeTx.tanggal} />
        </div>
      )}
    </div>
  );
};
