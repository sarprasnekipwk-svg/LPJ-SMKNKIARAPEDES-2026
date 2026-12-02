import React, { useState, useMemo } from 'react';
import { Printer, Layers } from 'lucide-react';
import {
  AppCustomization,
  RabCategory,
  SchoolSettings,
  TransactionRecord,
} from '../types/lpj';
import {
  formatDateID,
  formatNumber,
  formatRupiah,
  getRabLabelInfo,
  getTransactionBreakdown,
  getTransactionNotaPhotos,
  terbilangRupiah,
} from '../utils/formatters';
import {
  extractSeqNumber,
  formatOfficialDocNumber,
} from '../utils/numbering';

interface ReceiptPrintViewProps {
  transactions: TransactionRecord[];
  rabCategories: RabCategory[];
  settings: SchoolSettings;
  appCustomization?: AppCustomization;
  selectedTxId: string | null;
  onSelectTxId: (id: string) => void;
}

export const ReceiptPrintView: React.FC<ReceiptPrintViewProps> = ({
  transactions,
  rabCategories,
  settings,
  appCustomization,
  selectedTxId,
  onSelectTxId,
}) => {
  const allSortedList = useMemo(() => {
    return [...transactions].sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1));
  }, [transactions]);

  const pengeluaranList = useMemo(() => {
    return allSortedList.filter((t) => t.direction === 'PENGELUARAN');
  }, [allSortedList]);

  const [printAllMode, setPrintAllMode] = useState(false);

  const activeTx = useMemo(() => {
    if (selectedTxId) {
      const found = transactions.find((t) => t.id === selectedTxId);
      if (found) return found;
    }
    return pengeluaranList[0] || transactions[0] || null;
  }, [transactions, pengeluaranList, selectedTxId]);

  const renderSingleReceipt = (tx: TransactionRecord, isBatch: boolean) => {
    const bd = getTransactionBreakdown(tx);
    const rabInfo = getRabLabelInfo(rabCategories, tx.rabCategoryId, tx.rabSubItemId);
    const rab = rabInfo.category;
    const isMasuk = tx.direction === 'PENERIMAAN';
    const dm = tx.danaMasukInfo;
    const isProcurement = !isMasuk && tx.jenisBelanja !== 'UPAH';
    const fallbackSeq =
      extractSeqNumber(tx.noKwitansi, settings.tahunAnggaran) ||
      extractSeqNumber(tx.noBukti, settings.tahunAnggaran) ||
      1;
    const tanggalSp = tx.pemesanan?.tanggalPesanan || tx.tanggal;
    const nomorSp =
      tx.pemesanan?.nomorPesanan?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'SP', settings, tanggalSp);
    const tanggalBast =
      tx.bast?.tanggalBast || tx.suratPenerimaan?.tanggalTerima || tx.tanggal;
    const nomorBast =
      tx.bast?.nomorBast?.trim() ||
      formatOfficialDocNumber(fallbackSeq, 'BAST', settings, tanggalBast);
    const needsMaterai = !isMasuk && bd.bruto > 5_000_000;

    return (
      <div
        key={tx.id}
        className={`bg-white border border-slate-300 rounded-xl p-8 print-document text-slate-950 ${
          isBatch ? 'mb-8 print-page-break first:break-before-auto' : ''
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
          <div className="text-right text-[11px] font-mono-num space-y-0.5 shrink-0">
            <div>
              <span className="text-slate-600">Tahun Anggaran:</span>{' '}
              <span className="font-bold">{settings.tahunAnggaran}</span>
            </div>
            <div>
              <span className="text-slate-600">No. Bukti BKU:</span>{' '}
              <span className="font-bold">{tx.noBukti}</span>
            </div>
            {isProcurement && (
              <>
                <div>
                  <span className="text-slate-600">Ref. SP:</span>{' '}
                  <span className="font-bold">{nomorSp}</span>
                </div>
                <div>
                  <span className="text-slate-600">Ref. BAST:</span>{' '}
                  <span className="font-bold">{nomorBast}</span>
                </div>
              </>
            )}
            <div>
              <span className="text-slate-600">Pos RAB:</span>{' '}
              <span className="font-bold">{rabInfo.kodeLabel}</span>
            </div>
          </div>
        </div>

        {/* Judul Kwitansi */}
        <div className="text-center mb-4">
          <h3 className="text-base font-bold uppercase tracking-widest underline underline-offset-4">
            {isMasuk
              ? dm?.jenisDanaMasuk === 'PENGAMBILAN_BANK'
                ? 'BUKTI PENERIMAAN KAS / PENGAMBILAN DANA DI BANK'
                : 'BUKTI PENERIMAAN KAS (DANA MASUK)'
              : 'KUITANSI / BUKTI PEMBAYARAN'}
          </h3>
          <p className="text-xs font-mono-num font-semibold mt-1">Nomor: {tx.noKwitansi}</p>
        </div>

        {/* Informasi Utama Kwitansi */}
        <table className="w-full text-xs mb-4">
          <tbody>
            <tr className="align-top">
              <td className="py-1 w-44 font-semibold text-slate-800">
                {isMasuk ? 'Sumber / Bank Penarikan' : 'Sudah Terima Dari'}
              </td>
              <td className="py-1 w-4">:</td>
              <td className="py-1 font-medium">
                {isMasuk
                  ? `${dm?.namaBank || tx.rekananNama}${dm?.nomorRekening ? ` (No. Rek: ${dm.nomorRekening})` : ''}`
                  : `Bendahara Pengeluaran ${settings.namaProgram} — ${settings.namaSekolah}`}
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
              <td className="py-1 font-semibold text-slate-800">
                {isMasuk ? 'Keperluan / Keterangan' : 'Untuk Pembayaran'}
              </td>
              <td className="py-1">:</td>
              <td className="py-1 font-medium">
                {tx.uraian}
                {isProcurement && (
                  <span className="block text-[11px] text-slate-700 mt-0.5">
                    Sesuai Surat Pemesanan (SP) No.{' '}
                    <span className="font-mono-num font-semibold">{nomorSp}</span> ({formatDateID(tanggalSp)}) &amp; BAST No.{' '}
                    <span className="font-mono-num font-semibold">{nomorBast}</span> ({formatDateID(tanggalBast)})
                  </span>
                )}
                {!isMasuk && rab && (
                  <span className="block text-[11px] text-slate-600 mt-0.5">
                    Komponen RAB: {rabInfo.fullLabel}
                  </span>
                )}
              </td>
            </tr>
            {isMasuk ? (
              <tr className="align-top">
                <td className="py-1 font-semibold text-slate-800">Rincian Pengambilan Bank</td>
                <td className="py-1">:</td>
                <td className="py-1">
                  <div className="font-semibold">
                    {dm?.jenisDanaMasuk === 'PENGAMBILAN_BANK'
                      ? 'Pengambilan Tunai / Cek dari Rekening Bank'
                      : dm?.jenisDanaMasuk === 'PENCAIRAN_TERMIN'
                        ? 'Pencairan Dana Bantuan / Termin Bank'
                        : 'Penerimaan Dana Masuk BKU'}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-700 mt-0.5">
                    {dm?.nomorSlipCek ? `No. Slip / Cek / SP2D: ${dm.nomorSlipCek}` : 'Tanpa No. Slip'}
                    {dm?.namaPengambil ? ` · Pengambil: ${dm.namaPengambil}` : ''}
                    {dm?.nipPengambil ? ` (NIP. ${dm.nipPengambil})` : ''}
                    {` · Masuk Ke: ${tx.metodeBayar === 'TUNAI' ? 'Kas Tunai Bendahara' : 'Rekening Bank Sekolah'}`}
                  </div>
                </td>
              </tr>
            ) : (
              <tr className="align-top">
                <td className="py-1 font-semibold text-slate-800">Toko / Rekanan Penerima</td>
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
            )}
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

        {/* Tabel Rincian Barang / Material atau Rincian Penerimaan Bank */}
        <div className="mb-4">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-800 mb-1.5">
            {isMasuk
              ? 'Rincian Penerimaan / Pengambilan Dana Bank'
              : 'Rincian Pembelian Material / Item Pekerjaan'}
          </div>
          <table className="w-full text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-800 px-2 py-1.5 w-8 text-center">No</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">
                  {isMasuk ? 'Uraian Penerimaan / Pengambilan' : 'Nama Barang / Uraian'}
                </th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">
                  {isMasuk ? 'Keterangan / No. Slip' : 'Spesifikasi'}
                </th>
                <th className="border border-slate-800 px-2 py-1.5 text-right w-16">Volume</th>
                <th className="border border-slate-800 px-2 py-1.5 text-center w-16">Satuan</th>
                <th className="border border-slate-800 px-2 py-1.5 text-right w-24">Nominal</th>
                <th className="border border-slate-800 px-2 py-1.5 text-right w-28">Jumlah Total</th>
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
                    {formatRupiah(it.volume * it.hargaSatuan)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-bold">
                <td colSpan={6} className="border border-slate-800 px-2 py-1.5 text-right">
                  {isMasuk
                    ? 'JUMLAH DANA MASUK DICATAT KE BUKU KAS UMUM (DEBET)'
                    : `JUMLAH HARGA NOTA (${tx.taxConfig.priceMode === 'INCLUDING_PPN' ? 'Termasuk PPN' : 'Sebelum PPN'})`}
                </td>
                <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-num">
                  {formatRupiah(bd.subtotalItems)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Nominal & Perhitungan Pajak */}
        {isMasuk ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6 print-break-inside-avoid">
            <div className="flex flex-col justify-between border border-slate-800 p-3 bg-slate-50">
              <div>
                <div className="text-[11px] font-semibold text-slate-700 uppercase">
                  Total Dana Masuk (Debet BKU)
                </div>
                <div className="text-xl font-bold font-mono-num text-emerald-800 mt-1">
                  {formatRupiah(bd.bruto)}
                </div>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-300 text-[10px] text-slate-700">
                <div>
                  Posisi Kas Tujuan:{' '}
                  <span className="font-bold text-slate-950">
                    {tx.metodeBayar === 'TUNAI'
                      ? 'Kas Tunai (Brankas Bendahara)'
                      : 'Rekening Bank Sekolah'}
                  </span>
                </div>
                {tx.catatan && <div className="mt-1 italic">Catatan: {tx.catatan}</div>}
              </div>
            </div>

            <table className="w-full text-[11px] border-collapse border border-slate-800">
              <thead>
                <tr className="bg-slate-100">
                  <th colSpan={2} className="border border-slate-800 px-2 py-1 text-left font-bold">
                    Identitas Pengambilan / Pencairan Bank
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-800 px-2 py-1">Bank Penyalur / Sumber</td>
                  <td className="border border-slate-800 px-2 py-1 text-right font-medium">
                    {dm?.namaBank || tx.rekananNama}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-800 px-2 py-1">Nomor Rekening</td>
                  <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                    {dm?.nomorRekening || '-'}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-800 px-2 py-1">No. Slip Penarikan / Cek</td>
                  <td className="border border-slate-800 px-2 py-1 text-right font-mono-num">
                    {dm?.nomorSlipCek || tx.noNotaToko || '-'}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-800 px-2 py-1">Petugas Pengambil</td>
                  <td className="border border-slate-800 px-2 py-1 text-right font-medium">
                    {dm?.namaPengambil || settings.bendaharaNama}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6 print-break-inside-avoid">
            {/* Kotak Jumlah Bruto */}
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
                  Netto Diterima Rekanan:{' '}
                  <span className="font-mono-num font-bold text-slate-950">
                    {formatRupiah(bd.nettoDibayar)}
                  </span>
                </div>
                {tx.catatan && <div className="mt-1 italic">Catatan: {tx.catatan}</div>}
              </div>
            </div>

            {/* Tabel Potongan Pajak */}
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
        )}

        {/* Blok Tanda Tangan Resmi 3 Kolom + Materai */}
        <div className="print-break-inside-avoid">
          <div className="flex justify-end mb-2">
            <p className="text-xs">
              {settings.tempatTandaTangan}, {formatDateID(tx.tanggal)}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-6 text-center text-xs">
            <div>
              <p>{isMasuk ? 'Mengetahui / Menyetujui,' : 'Setuju Dibayar,'}</p>
              <p className="text-slate-700">Kepala {settings.namaSekolah}</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{settings.kepalaSekolahNama}</p>
              <p className="text-[10px] font-mono-num">NIP. {settings.kepalaSekolahNip}</p>
            </div>

            <div>
              <p>{isMasuk ? `Diterima ke Kas ${formatDateID(tx.tanggal)},` : `Lunas Dibayar Tanggal ${formatDateID(tx.tanggal)},`}</p>
              <p className="text-slate-700">Bendahara Pengeluaran</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{settings.bendaharaNama}</p>
              <p className="text-[10px] font-mono-num">NIP. {settings.bendaharaNip}</p>
            </div>

            <div>
              <p>{isMasuk ? 'Yang Mengambil di Bank,' : 'Yang Menerima,'}</p>
              <p className="text-slate-700 truncate">
                {isMasuk ? dm?.namaPengambil || settings.bendaharaNama : tx.rekananNama}
              </p>
              <div className="h-16 flex items-center justify-center">
                {needsMaterai && (
                  <div className="border border-dashed border-slate-400 px-2.5 py-1 text-[9px] text-slate-500">
                    Materai Rp 10.000
                  </div>
                )}
              </div>
              <p className="font-bold underline underline-offset-2">
                {isMasuk
                  ? dm?.namaPengambil || settings.bendaharaNama
                  : tx.bast?.namaPihakPertama?.trim() || '...........................................'}
              </p>
              <p className="text-[10px] text-slate-600">
                {isMasuk
                  ? dm?.nipPengambil
                    ? `NIP. ${dm.nipPengambil}`
                    : 'Tanda Tangan Pengambil'
                  : 'Nama Terang & Cap Toko'}
              </p>
            </div>
          </div>
        </div>

        {/* Lampiran Foto / Scan Nota Toko atau Slip Bank jika ada */}
        {(() => {
          const notaPhotos = getTransactionNotaPhotos(tx);
          if (notaPhotos.length === 0) return null;
          return (
            <div className="mt-6 pt-4 border-t border-dashed border-slate-400 print-break-inside-avoid">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-800 mb-2">
                {isMasuk
                  ? `Lampiran Slip Penarikan / Bukti Transfer Bank (${dm?.nomorSlipCek || tx.noKwitansi} · ${notaPhotos.length} Berkas)`
                  : `Lampiran Bukti Nota / Faktur Asli (${tx.noNotaToko || tx.noKwitansi} · ${notaPhotos.length} Berkas)`}
              </div>
              <div
                className={`grid gap-3 ${
                  notaPhotos.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                }`}
              >
                {notaPhotos.map((ph, idx) => (
                  <div
                    key={ph.id}
                    className="border border-slate-300 p-2 bg-slate-50 inline-block max-w-full print-break-inside-avoid"
                  >
                    <img
                      src={ph.dataUrl}
                      alt={ph.caption || `Lampiran Nota ${tx.noKwitansi} (${idx + 1})`}
                      className="max-h-72 object-contain mx-auto"
                    />
                    {notaPhotos.length > 1 && ph.caption && (
                      <div className="mt-1 text-[10px] text-slate-700 text-center">
                        {ph.caption}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {appCustomization?.footerCatatanCetak && (
          <div className="mt-5 pt-2 border-t border-slate-300 text-[10px] text-slate-600 italic text-center">
            {appCustomization.footerCatatanCetak}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 no-print space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900">
              Kwitansi Pembelian Barang & Nota Terperinci Siap Cetak
            </h1>
            <p className="text-xs text-slate-500">
              Format kuitansi resmi lengkap dengan terbilang otomatis, rincian item material, dan kotak pajak PPN/PPh 21/22/23.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPrintAllMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                printAllMode
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>
                {printAllMode
                  ? `Mode Semua Bukti (${allSortedList.length})`
                  : 'Mode 1 Bukti'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Kwitansi (A4)</span>
            </button>
          </div>
        </div>

        {!printAllMode && transactions.length > 0 && (
          <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="text-xs font-semibold text-slate-700 shrink-0">
              Pilih Transaksi Kwitansi:
            </label>
            <select
              value={activeTx?.id || ''}
              onChange={(e) => onSelectTxId(e.target.value)}
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              {allSortedList.map((tx) => {
                const bd = getTransactionBreakdown(tx);
                const prefix = tx.direction === 'PENERIMAAN' ? '[DANA MASUK] ' : '';
                return (
                  <option key={tx.id} value={tx.id}>
                    {prefix}
                    {tx.noKwitansi} — {formatDateID(tx.tanggal)} — {tx.rekananNama} ({formatRupiah(bd.bruto)})
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {/* Document Render Area */}
      {transactions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
          Belum ada transaksi tercatat untuk dicetak kwitansinya.
        </div>
      ) : printAllMode ? (
        <div>{allSortedList.map((tx) => renderSingleReceipt(tx, true))}</div>
      ) : activeTx ? (
        renderSingleReceipt(activeTx, false)
      ) : null}
    </div>
  );
};
