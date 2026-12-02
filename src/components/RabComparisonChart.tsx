import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { RabCategory } from '../types/lpj';
import { formatRupiah } from '../utils/formatters';

interface RabComparisonChartProps {
  rabCategories: RabCategory[];
  rabSpent: Record<string, number>;
  rabSubSpent: Record<string, number>;
}

interface ChartDatum {
  uniqueKey: string;
  kode: string;
  nama: string;
  pagu: number;
  realisasi: number;
  sisa: number;
  persen: number;
  overBudget: boolean;
}

type ChartMode = 'CATEGORY' | 'SUB_ITEM';

function formatCompactIdr(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} M`;
  }
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')} Jt`;
  }
  if (abs >= 1_000) {
    return `${Math.round(value / 1_000)} Rb`;
  }
  return String(value);
}

interface TooltipPayloadEntry {
  payload?: ChartDatum;
}

const CustomTooltip: React.FC<{
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-slate-300 rounded-lg shadow-md p-3 text-xs max-w-xs">
      <div className="font-mono-num font-bold text-teal-800">{d.kode}</div>
      <div className="font-semibold text-slate-900 mt-0.5 mb-2 leading-snug">{d.nama}</div>
      <div className="space-y-1 border-t border-slate-200 pt-2">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Pagu RAB:</span>
          <span className="font-mono-num font-semibold text-slate-900">
            {formatRupiah(d.pagu)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Realisasi:</span>
          <span
            className={`font-mono-num font-semibold ${
              d.overBudget ? 'text-red-600' : 'text-teal-700'
            }`}
          >
            {formatRupiah(d.realisasi)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">{d.sisa >= 0 ? 'Sisa Pagu:' : 'Melebihi Pagu:'}</span>
          <span
            className={`font-mono-num font-medium ${
              d.sisa < 0 ? 'text-red-600' : 'text-slate-700'
            }`}
          >
            {formatRupiah(Math.abs(d.sisa))}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100">
          <span className="text-slate-600">Serapan:</span>
          <span
            className={`font-mono-num font-bold ${
              d.overBudget ? 'text-red-600' : d.persen > 0 ? 'text-teal-800' : 'text-slate-500'
            }`}
          >
            {d.persen}%
          </span>
        </div>
      </div>
    </div>
  );
};

export const RabComparisonChart: React.FC<RabComparisonChartProps> = ({
  rabCategories,
  rabSpent,
  rabSubSpent,
}) => {
  const categoriesWithSubs = useMemo(
    () => rabCategories.filter((c) => c.subPekerjaan && c.subPekerjaan.length > 0),
    [rabCategories]
  );

  const [mode, setMode] = useState<ChartMode>('CATEGORY');
  const [selectedCatId, setSelectedCatId] = useState<string>(
    categoriesWithSubs[0]?.id || rabCategories[0]?.id || ''
  );

  const activeCategory = useMemo(() => {
    return (
      categoriesWithSubs.find((c) => c.id === selectedCatId) ||
      categoriesWithSubs[0] ||
      null
    );
  }, [categoriesWithSubs, selectedCatId]);

  const chartData: ChartDatum[] = useMemo(() => {
    if (mode === 'SUB_ITEM' && activeCategory) {
      return (activeCategory.subPekerjaan || []).map((sub, idx) => {
        const pagu = Number(sub.paguAnggaran) || 0;
        const realisasi = rabSubSpent[sub.id] || 0;
        const persen = pagu > 0 ? Math.round((realisasi / pagu) * 1000) / 10 : 0;
        return {
          uniqueKey: `${sub.id || 'sub'}-${idx}`,
          kode: sub.kode,
          nama: sub.nama,
          pagu,
          realisasi,
          sisa: pagu - realisasi,
          persen,
          overBudget: realisasi > pagu && pagu >= 0 && realisasi > 0,
        };
      });
    }

    return rabCategories.map((cat, idx) => {
      const pagu = Number(cat.paguAnggaran) || 0;
      const realisasi = rabSpent[cat.id] || 0;
      const persen = pagu > 0 ? Math.round((realisasi / pagu) * 1000) / 10 : 0;
      return {
        uniqueKey: `${cat.id || 'cat'}-${idx}`,
        kode: cat.kode,
        nama: cat.nama,
        pagu,
        realisasi,
        sisa: pagu - realisasi,
        persen,
        overBudget: realisasi > pagu && pagu >= 0 && realisasi > 0,
      };
    });
  }, [mode, activeCategory, rabCategories, rabSpent, rabSubSpent]);

  const totals = useMemo(() => {
    const totalPagu = chartData.reduce((s, d) => s + d.pagu, 0);
    const totalRealisasi = chartData.reduce((s, d) => s + d.realisasi, 0);
    const pct = totalPagu > 0 ? Math.round((totalRealisasi / totalPagu) * 1000) / 10 : 0;
    const overCount = chartData.filter((d) => d.overBudget).length;
    return { totalPagu, totalRealisasi, pct, overCount };
  }, [chartData]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <BarChart3 className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900">
              Grafik Perbandingan Pagu RAB vs Realisasi Anggaran
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Visualisasi serapan belanja per{' '}
              {mode === 'SUB_ITEM' && activeCategory
                ? `sub-pekerjaan pada pos ${activeCategory.kode} — ${activeCategory.nama}`
                : 'kategori pekerjaan RAB Revitalisasi'}
              . Arahkan kursor ke batang grafik untuk rincian nominal.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex p-0.5 bg-slate-100 border border-slate-200 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setMode('CATEGORY')}
              className={`px-3 py-1.5 font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'CATEGORY'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per Kategori RAB
            </button>
            {categoriesWithSubs.length > 0 && (
              <button
                type="button"
                onClick={() => setMode('SUB_ITEM')}
                className={`px-3 py-1.5 font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'SUB_ITEM'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Detail Sub-Pekerjaan
              </button>
            )}
          </div>

          {mode === 'SUB_ITEM' && categoriesWithSubs.length > 0 && (
            <select
              value={activeCategory?.id || ''}
              onChange={(e) => setSelectedCatId(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-xs"
            >
              {categoriesWithSubs.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.kode} — {cat.nama}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-5">
          <div>
            <span className="text-slate-500">Total Pagu Ditampilkan:</span>{' '}
            <span className="font-mono-num font-bold text-slate-900">
              {formatRupiah(totals.totalPagu)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Total Realisasi:</span>{' '}
            <span className="font-mono-num font-bold text-teal-800">
              {formatRupiah(totals.totalRealisasi)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Serapan:</span>{' '}
            <span className="font-mono-num font-bold text-slate-900">{totals.pct}%</span>
          </div>
        </div>
        {totals.overCount > 0 && (
          <div className="text-xs font-semibold text-red-600">
            Perhatian: {totals.overCount} pos melebihi pagu (batang merah)
          </div>
        )}
      </div>

      {/* Chart Area */}
      <div className="p-4 sm:p-5">
        {chartData.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            Belum ada data kategori RAB untuk ditampilkan pada grafik.
          </div>
        ) : (
          <div className="w-full h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 12, right: 16, left: 8, bottom: 16 }}
                barGap={4}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="uniqueKey"
                  tickFormatter={(val) =>
                    chartData.find((d) => d.uniqueKey === String(val))?.kode || String(val)
                  }
                  tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatCompactIdr(Number(v) || 0)}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                />
                <Tooltip
                  content={<CustomTooltip />}
                  cursor={{ fill: 'rgba(241, 245, 249, 0.7)' }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                  iconType="square"
                />
                <Bar
                  dataKey="pagu"
                  name="Pagu Anggaran RAB"
                  fill="#94a3b8"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={38}
                />
                <Bar
                  dataKey="realisasi"
                  name="Realisasi Belanja"
                  fill="#0f766e"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={38}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.uniqueKey}
                      fill={entry.overBudget ? '#dc2626' : '#0f766e'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};
