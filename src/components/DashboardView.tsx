import React, { useMemo, useState } from 'react';
import {
  Plus,
  ReceiptText,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ClipboardCheck,
  UserCog,
  ChevronDown,
  ChevronRight,
  Landmark,
  CalendarRange,
  AlertTriangle,
} from 'lucide-react';
import {
  ActiveTab,
  ApprovalStatus,
  AuthUser,
  RabCategory,
  SchoolSettings,
  TransactionRecord,
} from '../types/lpj';
import { formatDateID, formatRupiah, getTransactionBreakdown } from '../utils/formatters';
import { RabComparisonChart } from './RabComparisonChart';

interface DashboardViewProps {
  transactions: TransactionRecord[];
  rabCategories: RabCategory[];
  settings: SchoolSettings;
  currentUser: AuthUser;
  onAddTransaction: () => void;
  onAddDanaMasuk: () => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onOpenReceipt: (txId: string) => void;
  onApproveTransaction: (txId: string, status: ApprovalStatus) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  transactions,
  rabCategories,
  settings,
  currentUser,
  onAddTransaction,
  onAddDanaMasuk,
  onNavigateTab,
  onOpenReceipt,
  onApproveTransaction,
}) => {
  const summary = useMemo(() => {
    let totalPagu = rabCategories.reduce((s, r) => s + r.paguAnggaran, 0);
    let totalPenerimaan = 0;
    let totalBelanjaBruto = 0;
    let totalNettoKeluar = 0;

    let ppnTotal = 0;
    let ppnSetor = 0;
    let pph21Total = 0;
    let pph21Setor = 0;
    let pph22Total = 0;
    let pph22Setor = 0;
    let pph23Total = 0;
    let pph23Setor = 0;

    let saldoTunai = 0;
    let saldoBank = 0;

    const rabSpent: Record<string, number> = {};
    const rabSubSpent: Record<string, number> = {};

    for (const tx of transactions) {
      const bd = getTransactionBreakdown(tx);
      if (tx.direction === 'PENERIMAAN') {
        totalPenerimaan += bd.bruto;
        if (tx.metodeBayar === 'TUNAI') saldoTunai += bd.bruto;
        else saldoBank += bd.bruto;
      } else {
        totalBelanjaBruto += bd.bruto;
        totalNettoKeluar += bd.nettoDibayar;
        rabSpent[tx.rabCategoryId] = (rabSpent[tx.rabCategoryId] || 0) + bd.bruto;
        if (tx.rabSubItemId) {
          rabSubSpent[tx.rabSubItemId] = (rabSubSpent[tx.rabSubItemId] || 0) + bd.bruto;
        }

        // Arus kas: jika pajak sudah disetor maka kas keluar sebesar bruto; jika belum disetor maka kas keluar sebesar netto (sisa pajak masih dititipkan di kas)
        const kasKeluar =
          tx.taxConfig.statusSetor === 'SUDAH_SETOR' ? bd.bruto : bd.nettoDibayar;
        if (tx.metodeBayar === 'TUNAI') saldoTunai -= kasKeluar;
        else saldoBank -= kasKeluar;

        const isSetor = tx.taxConfig.statusSetor === 'SUDAH_SETOR';
        ppnTotal += bd.ppnAmount;
        if (isSetor) ppnSetor += bd.ppnAmount;

        pph21Total += bd.pph21Amount;
        if (isSetor) pph21Setor += bd.pph21Amount;

        pph22Total += bd.pph22Amount;
        if (isSetor) pph22Setor += bd.pph22Amount;

        pph23Total += bd.pph23Amount;
        if (isSetor) pph23Setor += bd.pph23Amount;
      }
    }

    const totalPajak = ppnTotal + pph21Total + pph22Total + pph23Total;
    const totalPajakSetor = ppnSetor + pph21Setor + pph22Setor + pph23Setor;
    const totalPajakBelumSetor = totalPajak - totalPajakSetor;
    const sisaKasRiil = totalPenerimaan - totalNettoKeluar - totalPajakSetor;
    const sisaAnggaran = totalPagu - totalBelanjaBruto;

    return {
      totalPagu,
      totalPenerimaan,
      totalBelanjaBruto,
      totalNettoKeluar,
      sisaAnggaran,
      sisaKasRiil,
      saldoTunai,
      saldoBank,
      totalPajak,
      totalPajakSetor,
      totalPajakBelumSetor,
      taxes: [
        { name: 'PPN (Pajak Pertambahan Nilai)', total: ppnTotal, setor: ppnSetor },
        { name: 'PPh Pasal 21 (Upah & Jasa OP)', total: pph21Total, setor: pph21Setor },
        { name: 'PPh Pasal 22 (Belanja Material/Barang)', total: pph22Total, setor: pph22Setor },
        { name: 'PPh Pasal 23 (Sewa Alat & Jasa Badan)', total: pph23Total, setor: pph23Setor },
      ],
      rabSpent,
      rabSubSpent,
    };
  }, [transactions, rabCategories]);

  const [expandedRabIds, setExpandedRabIds] = useState<Record<string, boolean>>({});
  const toggleRabExpand = (id: string) => {
    setExpandedRabIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const recentTx = useMemo(() => {
    return [...transactions]
      .sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1))
      .slice(0, 6);
  }, [transactions]);

  const serapanPersen =
    summary.totalPagu > 0
      ? Math.min(100, Math.round((summary.totalBelanjaBruto / summary.totalPagu) * 1000) / 10)
      : 0;

  const pendingForRole = useMemo(() => {
    if (currentUser.role === 'KEPALA_SEKOLAH') {
      return transactions.filter(
        (t) =>
          t.direction === 'PENGELUARAN' &&
          (!t.approvalKepalaSekolah || t.approvalKepalaSekolah.status !== 'DISETUJUI')
      );
    }
    if (currentUser.role === 'KETUA') {
      return transactions.filter(
        (t) =>
          t.direction === 'PENGELUARAN' &&
          (!t.approvalKetua || t.approvalKetua.status !== 'DISETUJUI')
      );
    }
    return [];
  }, [transactions, currentUser.role]);

  const canMutateFinance =
    currentUser.role === 'BENDAHARA' || currentUser.role === 'ADMIN';

  const roleHeadingMap = {
    BENDAHARA: 'Portal Bendahara Pengeluaran',
    KEPALA_SEKOLAH: 'Portal Kepala Sekolah — Monitoring & Persetujuan LPJ',
    KETUA: 'Portal Ketua Pelaksana / PPK — Verifikasi Material & Upah',
    ADMIN: 'Portal Administrator Sistem LPJ',
  };

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-teal-800">
            {roleHeadingMap[currentUser.role]} · {settings.namaSekolah}
          </div>
          <h1 className="text-xl font-display font-bold text-slate-900 mt-0.5">
            {settings.namaProgram}
          </h1>
          <div className="text-xs text-slate-600 mt-1">
            Pengguna: <span className="font-semibold text-slate-800">{currentUser.namaLengkap}</span>
            <span className="mx-2 text-slate-300">·</span>
            Rekening: <span className="font-mono-num">{settings.namaBank} ({settings.nomorRekeningSekolah})</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateTab('bku')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Landmark className="w-3.5 h-3.5 text-teal-700" />
            <span>Buka Buku Kas Umum (BKU)</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('laporan-mingguan')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <CalendarRange className="w-3.5 h-3.5 text-teal-700" />
            <span>Laporan Mingguan</span>
          </button>
          {currentUser.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => onNavigateTab('manajemen-akun')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <UserCog className="w-4 h-4" />
              <span>Kelola Akun</span>
            </button>
          )}
          {canMutateFinance && (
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

      {summary.sisaKasRiil < 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-red-900">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              <strong>Peringatan Saldo Kas Minus ({formatRupiah(summary.sisaKasRiil)}):</strong> Total pengeluaran melebihi dana masuk yang tercatat. Segera catat pengambilan dana dari bank atau pencairan termin agar BKU seimbang.
            </span>
          </div>
          {canMutateFinance && (
            <button
              type="button"
              onClick={onAddDanaMasuk}
              className="px-3 py-1.5 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
            >
              + Catat Pengambilan Bank
            </button>
          )}
        </div>
      )}

      {/* Role-Specific Verification Queue for Kepala Sekolah & Ketua */}
      {(currentUser.role === 'KEPALA_SEKOLAH' || currentUser.role === 'KETUA') && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
            <div className="flex items-center gap-2.5">
              {currentUser.role === 'KEPALA_SEKOLAH' ? (
                <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" />
              ) : (
                <ClipboardCheck className="w-5 h-5 text-teal-700 shrink-0" />
              )}
              <div>
                <h2 className="text-sm font-display font-bold text-slate-900">
                  {currentUser.role === 'KEPALA_SEKOLAH'
                    ? `Antrean Persetujuan Kepala Sekolah (${pendingForRole.length} Berkas)`
                    : `Antrean Verifikasi Teknis Ketua / PPK (${pendingForRole.length} Berkas)`}
                </h2>
                <p className="text-xs text-slate-500">
                  Periksa rincian nota/kwitansi lalu berikan status persetujuan atau permintaan revisi ke Bendahara.
                </p>
              </div>
            </div>
          </div>

          {pendingForRole.length === 0 ? (
            <div className="px-5 py-6 text-xs text-emerald-700 font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>Seluruh berkas transaksi pengeluaran sudah Anda verifikasi dan setujui.</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Tanggal & Bukti</th>
                    <th className="px-4 py-2.5 font-semibold">Uraian & Rekanan</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Nilai Bruto</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Total Pajak</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Verifikasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pendingForRole.map((tx) => {
                    const bd = getTransactionBreakdown(tx);
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono-num whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{tx.noBukti}</div>
                          <div className="text-[11px] text-slate-500">{formatDateID(tx.tanggal)}</div>
                        </td>
                        <td className="px-4 py-3 max-w-md">
                          <div className="font-medium text-slate-900">{tx.uraian}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {tx.rekananNama} · {tx.items.length} item
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                          {formatRupiah(bd.bruto)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-slate-700 whitespace-nowrap">
                          {formatRupiah(bd.totalPajak)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenReceipt(tx.id)}
                              className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded"
                            >
                              Periksa
                            </button>
                            <button
                              type="button"
                              onClick={() => onApproveTransaction(tx.id, 'REVISI')}
                              className="px-2.5 py-1 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded"
                            >
                              Revisi
                            </button>
                            <button
                              type="button"
                              onClick={() => onApproveTransaction(tx.id, 'DISETUJUI')}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded"
                            >
                              Setujui
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 4-Column KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Total Pagu Anggaran 2026</div>
          <div className="text-xl font-display font-bold font-mono-num text-slate-900 mt-1.5">
            {formatRupiah(summary.totalPagu)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Sisa pagu: <span className="font-mono-num font-medium text-slate-700">{formatRupiah(summary.sisaAnggaran)}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Realisasi Belanja (Bruto)</div>
          <div className="text-xl font-display font-bold font-mono-num text-slate-900 mt-1.5">
            {formatRupiah(summary.totalBelanjaBruto)}
          </div>
          <div className="text-xs text-slate-500 mt-2 flex items-center justify-between">
            <span>Serapan RAB</span>
            <span className="font-mono-num font-semibold text-teal-700">{serapanPersen}%</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-medium text-slate-500">Sisa Saldo Kas (Bank & Tunai)</div>
            <button
              type="button"
              onClick={() => onNavigateTab('bku')}
              className="text-[11px] font-semibold text-teal-700 hover:underline"
            >
              BKU →
            </button>
          </div>
          <div
            className={`text-xl font-display font-bold font-mono-num mt-1.5 ${
              summary.sisaKasRiil < 0 ? 'text-red-700' : 'text-teal-800'
            }`}
          >
            {formatRupiah(summary.sisaKasRiil)}
          </div>
          <div className="text-[11px] text-slate-500 mt-2 space-y-0.5">
            <div className="flex justify-between">
              <span>Dana Masuk:</span>
              <span className="font-mono-num font-medium text-emerald-700">
                {formatRupiah(summary.totalPenerimaan)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Tunai / Bank:</span>
              <span className="font-mono-num text-slate-700">
                {formatRupiah(summary.saldoTunai)} / {formatRupiah(summary.saldoBank)}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Total Pajak (PPN + PPh 21/22/23)</div>
          <div className="text-xl font-display font-bold font-mono-num text-slate-900 mt-1.5">
            {formatRupiah(summary.totalPajak)}
          </div>
          <div className="text-xs mt-2 flex items-center justify-between">
            <span className="text-emerald-700 font-medium">
              Setor: <span className="font-mono-num">{formatRupiah(summary.totalPajakSetor)}</span>
            </span>
            <span className={summary.totalPajakBelumSetor > 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
              Sisa: <span className="font-mono-num">{formatRupiah(summary.totalPajakBelumSetor)}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Recharts Visualisasi Perbandingan Pagu vs Realisasi RAB */}
      <RabComparisonChart
        rabCategories={rabCategories}
        rabSpent={summary.rabSpent}
        rabSubSpent={summary.rabSubSpent}
      />

      {/* Main Content Split: Tax Breakdown + RAB Realization */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Real-Time Tax Table */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-display font-bold text-slate-900">
                Rekapitulasi Pajak Real-Time 2026
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Akumulasi PPN, PPh Pasal 21, 22, dan 23 seluruh transaksi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('laporan-bulanan')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              Buku Pajak →
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Jenis Pajak</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Terhutang</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Disetor</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Belum Setor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {summary.taxes.map((t) => {
                  const sisa = t.total - t.setor;
                  return (
                    <tr key={t.name} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-800">{t.name}</td>
                      <td className="px-4 py-3 text-right font-mono-num text-slate-900">
                        {formatRupiah(t.total)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-emerald-700">
                        {formatRupiah(t.setor)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono-num font-semibold ${
                          sisa > 0 ? 'text-amber-700' : 'text-slate-400'
                        }`}
                      >
                        {formatRupiah(sisa)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                <tr>
                  <td className="px-4 py-3">Total Pajak</td>
                  <td className="px-4 py-3 text-right font-mono-num">{formatRupiah(summary.totalPajak)}</td>
                  <td className="px-4 py-3 text-right font-mono-num text-emerald-700">
                    {formatRupiah(summary.totalPajakSetor)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num text-amber-700">
                    {formatRupiah(summary.totalPajakBelumSetor)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Right: Realisasi RAB Table */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-display font-bold text-slate-900">
                Realisasi Anggaran per Komponen RAB
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan pagu Revitalisasi 2026 terhadap belanja bruto tercatat.
              </p>
            </div>
            {currentUser.role === 'ADMIN' ? (
              <button
                type="button"
                onClick={() => onNavigateTab('pengaturan')}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                Atur Pagu RAB →
              </button>
            ) : (
              <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                Pagu Terkunci (Admin)
              </span>
            )}
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold w-14">Kode</th>
                  <th className="px-4 py-2.5 font-semibold">Uraian Komponen Pekerjaan</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Pagu</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Realisasi</th>
                  <th className="px-4 py-2.5 font-semibold text-right w-16">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rabCategories.map((cat) => {
                  const spent = summary.rabSpent[cat.id] || 0;
                  const pct =
                    cat.paguAnggaran > 0
                      ? Math.round((spent / cat.paguAnggaran) * 1000) / 10
                      : 0;
                  const subs = cat.subPekerjaan || [];
                  const isExpanded = Boolean(expandedRabIds[cat.id]);
                  return (
                    <React.Fragment key={cat.id}>
                      <tr className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono-num font-semibold text-slate-600 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {subs.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleRabExpand(cat.id)}
                                className="p-0.5 text-slate-500 hover:text-slate-900 rounded"
                                title={
                                  isExpanded ? 'Tutup sub-pekerjaan' : 'Lihat sub-pekerjaan'
                                }
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                            <span>{cat.kode}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-800 font-medium">
                          <div>{cat.nama}</div>
                          {subs.length > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleRabExpand(cat.id)}
                              className="text-[11px] font-medium text-teal-700 hover:underline"
                            >
                              {isExpanded
                                ? `Sembunyikan ${subs.length} sub-pekerjaan`
                                : `${subs.length} sub-pekerjaan`}
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num text-slate-600">
                          {formatRupiah(cat.paguAnggaran)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900">
                          {formatRupiah(spent)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono-num font-semibold ${
                            pct > 100 ? 'text-red-600' : pct > 0 ? 'text-teal-700' : 'text-slate-400'
                          }`}
                        >
                          {pct}%
                        </td>
                      </tr>
                      {isExpanded &&
                        subs.map((sub) => {
                          const subSpent = summary.rabSubSpent[sub.id] || 0;
                          const subPct =
                            sub.paguAnggaran > 0
                              ? Math.round((subSpent / sub.paguAnggaran) * 1000) / 10
                              : 0;
                          return (
                            <tr key={sub.id} className="bg-slate-50/70">
                              <td className="pl-8 pr-3 py-2 font-mono-num text-[11px] text-slate-500">
                                {sub.kode}
                              </td>
                              <td className="pl-6 pr-4 py-2 text-[11px] text-slate-700">
                                └ {sub.nama}
                              </td>
                              <td className="px-4 py-2 text-right font-mono-num text-[11px] text-slate-500">
                                {formatRupiah(sub.paguAnggaran)}
                              </td>
                              <td className="px-4 py-2 text-right font-mono-num text-[11px] font-medium text-slate-800">
                                {formatRupiah(subSpent)}
                              </td>
                              <td
                                className={`px-4 py-2 text-right font-mono-num text-[11px] font-medium ${
                                  subPct > 100
                                    ? 'text-red-600'
                                    : subPct > 0
                                      ? 'text-teal-700'
                                      : 'text-slate-400'
                                }`}
                              >
                                {subPct}%
                              </td>
                            </tr>
                          );
                        })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900">
              Transaksi & Pembelian Material Terbaru
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik "Kwitansi" untuk pratinjau dokumen pembayaran siap cetak beserta rincian barang.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('transaksi')}
            className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
          >
            Lihat Semua Transaksi →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Tanggal</th>
                <th className="px-4 py-2.5 font-semibold">No. Bukti / Kwitansi</th>
                <th className="px-4 py-2.5 font-semibold">Uraian & Rekanan</th>
                <th className="px-4 py-2.5 font-semibold text-right">Nilai Bruto</th>
                <th className="px-4 py-2.5 font-semibold text-right">Total Pajak</th>
                <th className="px-4 py-2.5 font-semibold">Status Pajak</th>
                <th className="px-4 py-2.5 font-semibold text-right">Cetak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {recentTx.map((tx) => {
                const bd = getTransactionBreakdown(tx);
                const isMasuk = tx.direction === 'PENERIMAAN';
                return (
                  <tr key={tx.id} className={isMasuk ? 'bg-emerald-50/40 hover:bg-emerald-50/70' : 'hover:bg-slate-50/70'}>
                    <td className="px-4 py-3 font-mono-num text-slate-700 whitespace-nowrap">
                      {formatDateID(tx.tanggal)}
                    </td>
                    <td className="px-4 py-3 font-mono-num whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{tx.noBukti}</div>
                      <div className="text-[11px] text-slate-500">{tx.noKwitansi}</div>
                    </td>
                    <td className="px-4 py-3 max-w-md">
                      <div className="flex items-center gap-1.5 font-medium text-slate-900">
                        {isMasuk ? (
                          <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span className="truncate">{tx.uraian}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {isMasuk ? (
                          <span className="text-emerald-800 font-medium">
                            {tx.danaMasukInfo?.jenisDanaMasuk === 'PENGAMBILAN_BANK'
                              ? 'Dana Masuk · Pengambilan Bank'
                              : 'Dana Masuk'}
                            {tx.danaMasukInfo?.namaBank ? ` · ${tx.danaMasukInfo.namaBank}` : ''}
                            {tx.danaMasukInfo?.nomorSlipCek ? ` · Slip ${tx.danaMasukInfo.nomorSlipCek}` : ''}
                            {tx.danaMasukInfo?.namaPengambil ? ` · Pengambil: ${tx.danaMasukInfo.namaPengambil}` : ''}
                          </span>
                        ) : (
                          <>
                            {tx.rekananNama} · {tx.items.length} item rincian
                          </>
                        )}
                      </div>
                    </td>
                    <td className={`px-4 py-3 text-right font-mono-num font-semibold whitespace-nowrap ${isMasuk ? 'text-emerald-700' : 'text-slate-900'}`}>
                      {isMasuk ? `+ ${formatRupiah(bd.bruto)}` : formatRupiah(bd.bruto)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-slate-700 whitespace-nowrap">
                      {isMasuk ? '-' : formatRupiah(bd.totalPajak)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {tx.taxConfig.statusSetor === 'SUDAH_SETOR' && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Sudah Setor</span>
                        </span>
                      )}
                      {tx.taxConfig.statusSetor === 'BELUM_SETOR' && (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Belum Setor</span>
                        </span>
                      )}
                      {tx.taxConfig.statusSetor === 'TIDAK_KENA_PAJAK' && (
                        <span className="text-slate-500">Bebas Pajak</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(tx.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded transition-colors"
                      >
                        <ReceiptText className="w-3.5 h-3.5" />
                        <span>Kwitansi</span>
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
  );
};
