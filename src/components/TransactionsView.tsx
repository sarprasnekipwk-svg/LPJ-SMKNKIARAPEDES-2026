import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ReceiptText,
  PackageCheck,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Clock,
  Download,
  ArrowDownLeft,
  ArrowUpRight,
  ListOrdered,
} from 'lucide-react';
import {
  AppCustomization,
  ApprovalStatus,
  AuthUser,
  RabCategory,
  TransactionRecord,
} from '../types/lpj';
import {
  exportToCsv,
  formatDateShortID,
  formatNumber,
  formatRupiah,
  getMonthNameID,
  getRabLabelInfo,
  getTransactionBreakdown,
  getTransactionJenisLabel,
} from '../utils/formatters';

interface TransactionsViewProps {
  transactions: TransactionRecord[];
  rabCategories: RabCategory[];
  currentUser: AuthUser;
  appCustomization?: AppCustomization;
  onAddTransaction: () => void;
  onAddDanaMasuk: () => void;
  onEditTransaction: (tx: TransactionRecord) => void;
  onDeleteTransaction: (txId: string) => void;
  onToggleTaxSetor: (txId: string) => void;
  onOpenReceipt: (txId: string) => void;
  onOpenSuratPenerimaan: (txId: string) => void;
  onApproveTransaction: (txId: string, status: ApprovalStatus) => void;
  onRenumberTransactions?: () => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  rabCategories,
  currentUser,
  appCustomization,
  onAddTransaction,
  onAddDanaMasuk,
  onEditTransaction,
  onDeleteTransaction,
  onToggleTaxSetor,
  onOpenReceipt,
  onOpenSuratPenerimaan,
  onApproveTransaction,
  onRenumberTransactions,
}) => {
  const canMutate = currentUser.role === 'BENDAHARA' || currentUser.role === 'ADMIN';
  const canApprove = currentUser.role === 'KEPALA_SEKOLAH' || currentUser.role === 'KETUA';
  const [search, setSearch] = useState('');
  const [filterMonth, setFilterMonth] = useState<string>('ALL');
  const [filterDirection, setFilterDirection] = useState<string>('ALL');
  const [filterJenis, setFilterJenis] = useState<string>('ALL');
  const [filterTaxStatus, setFilterTaxStatus] = useState<string>('ALL');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const cashSummary = useMemo(() => {
    let masuk = 0;
    let ambilBank = 0;
    let keluar = 0;
    for (const tx of transactions) {
      const bd = getTransactionBreakdown(tx);
      if (tx.direction === 'PENERIMAAN') {
        masuk += bd.bruto;
        if (tx.danaMasukInfo?.jenisDanaMasuk === 'PENGAMBILAN_BANK') {
          ambilBank += bd.bruto;
        }
      } else {
        keluar += bd.bruto;
      }
    }
    return { masuk, ambilBank, keluar, saldo: masuk - keluar };
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...transactions]
      .filter((tx) => {
        if (filterMonth !== 'ALL' && tx.tanggal.slice(5, 7) !== filterMonth) return false;
        if (filterDirection === 'PENERIMAAN' && tx.direction !== 'PENERIMAAN') return false;
        if (filterDirection === 'PENGELUARAN' && tx.direction !== 'PENGELUARAN') return false;
        if (
          filterDirection === 'AMBIL_BANK' &&
          !(tx.direction === 'PENERIMAAN' && tx.danaMasukInfo?.jenisDanaMasuk === 'PENGAMBILAN_BANK')
        ) {
          return false;
        }
        if (filterJenis !== 'ALL' && tx.jenisBelanja !== filterJenis) return false;
        if (filterTaxStatus !== 'ALL' && tx.taxConfig.statusSetor !== filterTaxStatus) return false;
        if (q) {
          const matchMain =
            tx.uraian.toLowerCase().includes(q) ||
            tx.rekananNama.toLowerCase().includes(q) ||
            tx.noBukti.toLowerCase().includes(q) ||
            tx.noKwitansi.toLowerCase().includes(q) ||
            getTransactionJenisLabel(tx).toLowerCase().includes(q) ||
            (tx.danaMasukInfo?.nomorSlipCek || '').toLowerCase().includes(q) ||
            (tx.danaMasukInfo?.namaBank || '').toLowerCase().includes(q) ||
            (tx.danaMasukInfo?.namaPengambil || '').toLowerCase().includes(q);
          const matchItem = tx.items.some((it) => it.namaBarang.toLowerCase().includes(q));
          if (!matchMain && !matchItem) return false;
        }
        return true;
      })
      .sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1));
  }, [transactions, search, filterMonth, filterDirection, filterJenis, filterTaxStatus]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleExportCsv = () => {
    const headers = [
      'Tanggal',
      'No Bukti BKU',
      'No Kwitansi',
      'Jenis',
      'Pos RAB',
      'Uraian',
      'Toko / Rekanan',
      'NPWP',
      'DPP',
      'PPN',
      'PPh 21',
      'PPh 22',
      'PPh 23',
      'Total Bruto',
      'Netto Dibayar',
      'Status Pajak',
      'NTPN',
    ];
    const rows = filtered.map((tx) => {
      const bd = getTransactionBreakdown(tx);
      const rabInfo = getRabLabelInfo(rabCategories, tx.rabCategoryId, tx.rabSubItemId);
      return [
        tx.tanggal,
        tx.noBukti,
        tx.noKwitansi,
        getTransactionJenisLabel(tx),
        rabInfo.fullLabel,
        tx.uraian,
        tx.rekananNama,
        tx.rekananHasNpwp ? tx.rekananNpwp || 'Ber-NPWP' : 'Non-NPWP',
        bd.dpp,
        bd.ppnAmount,
        bd.pph21Amount,
        bd.pph22Amount,
        bd.pph23Amount,
        bd.bruto,
        bd.nettoDibayar,
        tx.taxConfig.statusSetor,
        tx.taxConfig.ntpn || '',
      ];
    });
    exportToCsv('daftar-transaksi-pajak-revit-2026.csv', headers, rows);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900">
              Daftar Transaksi, Pembelian Material & Pajak
            </h1>
            <p className="text-xs text-slate-500">
              Klik baris panah di kiri untuk memeriksa rincian item material dan rincian potongan PPN, PPh 21, 22, 23.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canMutate && transactions.length > 0 && onRenumberTransactions && (
              <button
                type="button"
                onClick={onRenumberTransactions}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap"
                title="Rapikan & urutkan nomor bukti BKU, kwitansi, SP, BAPB, dan BAST sesuai tanggal"
              >
                <ListOrdered className="w-3.5 h-3.5" />
                <span>Rapikan Nomor Urut</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV</span>
            </button>
            {canMutate && (
              <>
                <button
                  type="button"
                  onClick={onAddDanaMasuk}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  <ArrowDownLeft className="w-4 h-4" />
                  <span>Catat Dana Masuk (Bank)</span>
                </button>
                <button
                  type="button"
                  onClick={onAddTransaction}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Catat Pengeluaran</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Summary Detection Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 text-xs">
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-2">
            <div className="text-[11px] text-emerald-800">Total Dana Masuk (Debet)</div>
            <div className="font-mono-num font-bold text-emerald-900 mt-0.5">
              {formatRupiah(cashSummary.masuk)}
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <div className="text-[11px] text-slate-600">Pengambilan Bank</div>
            <div className="font-mono-num font-bold text-slate-900 mt-0.5">
              {formatRupiah(cashSummary.ambilBank)}
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <div className="text-[11px] text-slate-600">Total Uang Keluar (Kredit)</div>
            <div className="font-mono-num font-bold text-slate-900 mt-0.5">
              {formatRupiah(cashSummary.keluar)}
            </div>
          </div>
          <div className={`border rounded-lg px-3 py-2 ${cashSummary.saldo < 0 ? 'bg-red-50 border-red-200' : 'bg-teal-50/70 border-teal-200'}`}>
            <div className={`text-[11px] ${cashSummary.saldo < 0 ? 'text-red-800' : 'text-teal-800'}`}>
              Saldo Kas Terdeteksi
            </div>
            <div className={`font-mono-num font-bold mt-0.5 ${cashSummary.saldo < 0 ? 'text-red-800' : 'text-teal-900'}`}>
              {formatRupiah(cashSummary.saldo)}
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari uraian, bank, slip, toko, no. bukti..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <select
            value={filterDirection}
            onChange={(e) => setFilterDirection(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="ALL">Semua Arus Kas (Masuk & Keluar)</option>
            <option value="PENERIMAAN">Dana Masuk (Debet)</option>
            <option value="AMBIL_BANK">Pengambilan Dana di Bank</option>
            <option value="PENGELUARAN">Uang Keluar / Belanja (Kredit)</option>
          </select>

          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="ALL">Semua Bulan (Jan–Des 2026)</option>
            {Array.from({ length: 12 }, (_, i) => {
              const m = String(i + 1).padStart(2, '0');
              return (
                <option key={m} value={m}>
                  {getMonthNameID(i + 1)} 2026
                </option>
              );
            })}
          </select>

          <select
            value={filterJenis}
            onChange={(e) => setFilterJenis(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="ALL">Semua Jenis Transaksi</option>
            <option value="MATERIAL">Material Bangunan</option>
            <option value="UPAH">Upah Tenaga Kerja</option>
            <option value="JASA_SEWA">Sewa Alat / Jasa</option>
            <option value="OPERASIONAL">Operasional / ATK</option>
            <option value="PENCAIRAN_DANA">Dana Masuk / Bank</option>
          </select>

          <select
            value={filterTaxStatus}
            onChange={(e) => setFilterTaxStatus(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="ALL">Semua Status Pajak</option>
            <option value="BELUM_SETOR">Belum Disetor</option>
            <option value="SUDAH_SETOR">Sudah Disetor</option>
            <option value="TIDAK_KENA_PAJAK">Tidak Kena Pajak</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              Tidak ada transaksi yang sesuai dengan kriteria pencarian.
            </p>
            <p className="text-xs text-slate-500">
              Tambahkan transaksi pembelian material, upah pekerja, atau pencairan dana baru untuk dicatat ke LPJ.
            </p>
            <button
              type="button"
              onClick={onAddTransaction}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Transaksi Pertama</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-3 w-8" />
                  <th className="px-3 py-3 font-semibold">Tanggal</th>
                  <th className="px-3 py-3 font-semibold">No. Bukti & Kwitansi</th>
                  <th className="px-3 py-3 font-semibold">Uraian & Toko Rekanan</th>
                  <th className="px-3 py-3 font-semibold text-right">Bruto</th>
                  <th className="px-3 py-3 font-semibold text-right">PPN</th>
                  <th className="px-3 py-3 font-semibold text-right">PPh 21/22/23</th>
                  <th className="px-3 py-3 font-semibold text-right">Netto Bayar</th>
                  <th className="px-3 py-3 font-semibold">Setoran Pajak</th>
                  <th className="px-3 py-3 font-semibold">Persetujuan</th>
                  <th className="px-3 py-3 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((tx) => {
                  const bd = getTransactionBreakdown(tx);
                  const totalPph = bd.pph21Amount + bd.pph22Amount + bd.pph23Amount;
                  const isExpanded = !!expandedIds[tx.id];
                  const rabInfo = getRabLabelInfo(rabCategories, tx.rabCategoryId, tx.rabSubItemId);
                  const isMasuk = tx.direction === 'PENERIMAAN';
                  return (
                    <React.Fragment key={tx.id}>
                      <tr className={`align-top ${isMasuk ? 'bg-emerald-50/40 hover:bg-emerald-50/70' : 'hover:bg-slate-50/70'}`}>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => toggleExpand(tx.id)}
                            className="p-1 text-slate-500 hover:text-slate-900 rounded"
                            aria-label="Lihat rincian material"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        <td className="px-3 py-3 font-mono-num text-slate-700 whitespace-nowrap">
                          {formatDateShortID(tx.tanggal)}
                        </td>
                        <td className="px-3 py-3 font-mono-num whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{tx.noBukti}</div>
                          <div className="text-[11px] text-slate-500">{tx.noKwitansi}</div>
                        </td>
                        <td className="px-3 py-3 max-w-sm">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                            {isMasuk ? (
                              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span>{tx.uraian}</span>
                          </div>
                          {isMasuk ? (
                            <div className="text-[11px] text-emerald-800 font-medium mt-0.5">
                              {tx.danaMasukInfo?.jenisDanaMasuk === 'PENGAMBILAN_BANK'
                                ? 'DANA MASUK · PENGAMBILAN BANK'
                                : tx.danaMasukInfo?.jenisDanaMasuk === 'PENCAIRAN_TERMIN'
                                  ? 'DANA MASUK · PENCAIRAN TERMIN'
                                  : 'DANA MASUK'}
                              {tx.danaMasukInfo?.namaBank ? ` · ${tx.danaMasukInfo.namaBank}` : ''}
                              {tx.danaMasukInfo?.nomorSlipCek ? ` · Slip/Cek: ${tx.danaMasukInfo.nomorSlipCek}` : ''}
                              {tx.danaMasukInfo?.namaPengambil ? ` · Pengambil: ${tx.danaMasukInfo.namaPengambil}` : ''}
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {tx.rekananNama} · {getTransactionJenisLabel(tx)}
                              {rabInfo.category
                                ? ` · ${rabInfo.subItem ? `${rabInfo.subItem.kode} (${rabInfo.subItem.nama})` : rabInfo.category.kode}`
                                : ''}
                            </div>
                          )}
                        </td>
                        <td className={`px-3 py-3 text-right font-mono-num font-semibold whitespace-nowrap ${isMasuk ? 'text-emerald-700' : 'text-slate-900'}`}>
                          {isMasuk ? `+ ${formatRupiah(bd.bruto)}` : formatRupiah(bd.bruto)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono-num text-slate-700 whitespace-nowrap">
                          {!isMasuk && bd.ppnAmount > 0 ? formatRupiah(bd.ppnAmount) : '-'}
                        </td>
                        <td className="px-3 py-3 text-right font-mono-num text-slate-700 whitespace-nowrap">
                          {!isMasuk && totalPph > 0 ? formatRupiah(totalPph) : '-'}
                        </td>
                        <td className={`px-3 py-3 text-right font-mono-num font-bold whitespace-nowrap ${isMasuk ? 'text-emerald-800' : 'text-teal-800'}`}>
                          {formatRupiah(bd.nettoDibayar)}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {tx.taxConfig.statusSetor === 'TIDAK_KENA_PAJAK' ? (
                            <span className="text-slate-500">Bebas Pajak</span>
                          ) : canMutate ? (
                            <button
                              type="button"
                              onClick={() => onToggleTaxSetor(tx.id)}
                              title="Klik untuk ubah status setoran pajak"
                              className={`inline-flex items-center gap-1 text-xs font-medium underline-offset-2 hover:underline ${
                                tx.taxConfig.statusSetor === 'SUDAH_SETOR'
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {tx.taxConfig.statusSetor === 'SUDAH_SETOR' ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Sudah Setor</span>
                                </>
                              ) : (
                                <>
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>Belum Setor</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-medium ${
                                tx.taxConfig.statusSetor === 'SUDAH_SETOR'
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {tx.taxConfig.statusSetor === 'SUDAH_SETOR' ? 'Sudah Setor' : 'Belum Setor'}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-[11px]">
                          {tx.direction === 'PENERIMAAN' ? (
                            <span className="text-slate-400">Kas Masuk</span>
                          ) : (
                            <div className="space-y-0.5">
                              <div className={tx.approvalKetua?.status === 'DISETUJUI' ? 'text-emerald-700 font-medium' : tx.approvalKetua?.status === 'REVISI' ? 'text-red-600 font-medium' : 'text-slate-500'}>
                                Ketua: {tx.approvalKetua?.status === 'DISETUJUI' ? 'Disetujui' : tx.approvalKetua?.status === 'REVISI' ? 'Revisi' : 'Menunggu'}
                              </div>
                              <div className={tx.approvalKepalaSekolah?.status === 'DISETUJUI' ? 'text-emerald-700 font-medium' : tx.approvalKepalaSekolah?.status === 'REVISI' ? 'text-red-600 font-medium' : 'text-slate-500'}>
                                KS: {tx.approvalKepalaSekolah?.status === 'DISETUJUI' ? 'Disetujui' : tx.approvalKepalaSekolah?.status === 'REVISI' ? 'Revisi' : 'Menunggu'}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenReceipt(tx.id)}
                              className="p-1.5 text-teal-700 hover:bg-teal-50 rounded"
                              title="Cetak Kwitansi"
                            >
                              <ReceiptText className="w-4 h-4" />
                            </button>
                            {tx.direction === 'PENGELUARAN' && tx.jenisBelanja !== 'UPAH' && (
                              <button
                                type="button"
                                onClick={() => onOpenSuratPenerimaan(tx.id)}
                                className="p-1.5 text-slate-700 hover:bg-slate-100 rounded"
                                title="Form Pemesanan, BAPB & BAST Siap Cetak"
                              >
                                <PackageCheck className="w-4 h-4" />
                              </button>
                            )}
                            {canApprove && tx.direction === 'PENGELUARAN' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onApproveTransaction(tx.id, 'DISETUJUI')}
                                  className="px-2 py-1 text-[11px] font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded"
                                >
                                  Setujui
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onApproveTransaction(tx.id, 'REVISI')}
                                  className="px-2 py-1 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded"
                                >
                                  Revisi
                                </button>
                              </>
                            )}
                            {canMutate && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onEditTransaction(tx)}
                                  className="p-1.5 text-slate-600 hover:bg-slate-100 rounded"
                                  title="Edit Transaksi"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTransaction(tx.id)}
                                  className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded"
                                  title="Hapus Transaksi"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={11} className="px-6 py-4">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                              <div className="lg:col-span-2">
                                <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wide mb-2">
                                  Rincian Item Material / Pekerjaan ({tx.items.length} baris)
                                </div>
                                <table className="w-full text-xs border border-slate-200 bg-white">
                                  <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                                    <tr>
                                      <th className="px-2.5 py-1.5">Nama Item</th>
                                      <th className="px-2.5 py-1.5">Spesifikasi</th>
                                      <th className="px-2.5 py-1.5 text-right">Volume</th>
                                      <th className="px-2.5 py-1.5">Satuan</th>
                                      <th className="px-2.5 py-1.5 text-right">Harga Satuan</th>
                                      <th className="px-2.5 py-1.5 text-right">Total</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-200">
                                    {tx.items.map((it) => (
                                      <tr key={it.id}>
                                        <td className="px-2.5 py-1.5 font-medium text-slate-900">
                                          {it.namaBarang}
                                        </td>
                                        <td className="px-2.5 py-1.5 text-slate-500">
                                          {it.spesifikasi || '-'}
                                        </td>
                                        <td className="px-2.5 py-1.5 text-right font-mono-num">
                                          {formatNumber(it.volume)}
                                        </td>
                                        <td className="px-2.5 py-1.5">{it.satuan}</td>
                                        <td className="px-2.5 py-1.5 text-right font-mono-num">
                                          {formatRupiah(it.hargaSatuan)}
                                        </td>
                                        <td className="px-2.5 py-1.5 text-right font-mono-num font-semibold">
                                          {formatRupiah(it.volume * it.hargaSatuan)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>

                              <div className="bg-white border border-slate-200 p-3 space-y-1.5 text-xs">
                                {tx.direction === 'PENERIMAAN' ? (
                                  <>
                                    <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide pb-1 border-b border-slate-200">
                                      Rincian Pengambilan / Penerimaan Bank
                                    </div>
                                    <div className="flex justify-between gap-2">
                                      <span className="text-slate-600">Bank Sumber</span>
                                      <span className="font-medium text-slate-900 text-right">
                                        {tx.danaMasukInfo?.namaBank || tx.rekananNama}
                                      </span>
                                    </div>
                                    {tx.danaMasukInfo?.nomorRekening && (
                                      <div className="flex justify-between gap-2">
                                        <span className="text-slate-600">No. Rekening</span>
                                        <span className="font-mono-num text-slate-900">
                                          {tx.danaMasukInfo.nomorRekening}
                                        </span>
                                      </div>
                                    )}
                                    {tx.danaMasukInfo?.nomorSlipCek && (
                                      <div className="flex justify-between gap-2">
                                        <span className="text-slate-600">No. Slip / Cek / SP2D</span>
                                        <span className="font-mono-num text-slate-900">
                                          {tx.danaMasukInfo.nomorSlipCek}
                                        </span>
                                      </div>
                                    )}
                                    {tx.danaMasukInfo?.namaPengambil && (
                                      <div className="flex justify-between gap-2">
                                        <span className="text-slate-600">Pengambil Dana</span>
                                        <span className="font-medium text-slate-900 text-right">
                                          {tx.danaMasukInfo.namaPengambil}
                                        </span>
                                      </div>
                                    )}
                                    <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-emerald-800">
                                      <span>Total Masuk BKU</span>
                                      <span className="font-mono-num">{formatRupiah(bd.bruto)}</span>
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wide pb-1 border-b border-slate-200">
                                      Rincian Perhitungan Pajak
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-slate-600">DPP</span>
                                      <span className="font-mono-num">{formatRupiah(bd.dpp)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-slate-600">
                                        PPN ({tx.taxConfig.ppnEnabled ? `${tx.taxConfig.ppnRate}%` : 'Non-PPN'})
                                      </span>
                                      <span className="font-mono-num">{formatRupiah(bd.ppnAmount)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-slate-600">
                                        PPh 21 ({tx.taxConfig.pph21Enabled ? `${tx.taxConfig.pph21Rate}%` : '0%'})
                                      </span>
                                      <span className="font-mono-num">{formatRupiah(bd.pph21Amount)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-slate-600">
                                        PPh 22 ({tx.taxConfig.pph22Enabled ? `${tx.taxConfig.pph22Rate}%` : '0%'})
                                      </span>
                                      <span className="font-mono-num">{formatRupiah(bd.pph22Amount)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-slate-600">
                                        PPh 23 ({tx.taxConfig.pph23Enabled ? `${tx.taxConfig.pph23Rate}%` : '0%'})
                                      </span>
                                      <span className="font-mono-num">{formatRupiah(bd.pph23Amount)}</span>
                                    </div>
                                    <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-slate-900">
                                      <span>Netto Dibayar</span>
                                      <span className="font-mono-num">{formatRupiah(bd.nettoDibayar)}</span>
                                    </div>
                                    {tx.taxConfig.ntpn && (
                                      <div className="pt-1 text-[11px] text-emerald-700 font-mono-num">
                                        NTPN: {tx.taxConfig.ntpn} ({formatDateShortID(tx.taxConfig.tanggalSetor || '')})
                                      </div>
                                    )}
                                  </>
                                )}
                                {appCustomization?.customFields
                                  ?.filter((cf) => tx.customValues?.[cf.key])
                                  .map((cf) => (
                                    <div key={cf.id} className="flex justify-between pt-1 text-[11px] text-slate-600">
                                      <span>{cf.label}</span>
                                      <span className="font-medium text-slate-900">
                                        {tx.customValues?.[cf.key]}
                                      </span>
                                    </div>
                                  ))}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
