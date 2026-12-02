import React from 'react';
import {
  LayoutDashboard,
  FileSpreadsheet,
  Landmark,
  CalendarDays,
  CalendarRange,
  BookOpenCheck,
  ReceiptText,
  PackageCheck,
  Users,
  FileCheck2,
  UserCog,
  Sliders,
  Settings,
  LogOut,
  KeyRound,
  X,
} from 'lucide-react';
import {
  ActiveTab,
  AppCustomization,
  AuthUser,
  SchoolSettings,
  UserRole,
} from '../types/lpj';
import { APP_VERSION } from '../config/version';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  settings: SchoolSettings;
  appCustomization: AppCustomization;
  currentUser: AuthUser;
  transactionCount: number;
  unpaidTaxCount: number;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onOpenChangePassword: () => void;
  onLogout: () => void;
}

const ROLE_DISPLAY: Record<UserRole, string> = {
  ADMIN: 'Admin Sistem',
  BENDAHARA: 'Bendahara',
  KEPALA_SEKOLAH: 'Kepala Sekolah',
  KETUA: 'Ketua / PPK',
};

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  roles?: UserRole[];
}[] = [
  { id: 'dashboard', label: 'Ringkasan Anggaran', icon: LayoutDashboard },
  { id: 'transaksi', label: 'Transaksi & Pajak', icon: FileSpreadsheet },
  { id: 'bku', label: 'Buku Kas Umum (BKU)', icon: Landmark },
  { id: 'laporan-harian', label: 'Buku Laporan Harian', icon: CalendarDays },
  { id: 'laporan-mingguan', label: 'Laporan Mingguan', icon: CalendarRange },
  { id: 'laporan-bulanan', label: 'Buku Laporan Bulanan', icon: BookOpenCheck },
  { id: 'kwitansi', label: 'Kwitansi Siap Cetak', icon: ReceiptText },
  { id: 'surat-penerimaan', label: 'Pesanan, BAST & Invoice', icon: PackageCheck },
  { id: 'honor-tukang', label: 'Daftar Honor Tukang', icon: Users },
  { id: 'laporan-nota', label: 'Laporan Nota', icon: FileCheck2 },
  {
    id: 'manajemen-akun',
    label: 'Manajemen Akun',
    icon: UserCog,
    roles: ['ADMIN'],
  },
  {
    id: 'editor-aplikasi',
    label: 'Edit & Tambah Fitur',
    icon: Sliders,
    roles: ['ADMIN'],
  },
  {
    id: 'pengaturan',
    label: 'Pengaturan & RAB',
    icon: Settings,
    roles: ['ADMIN'],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  settings,
  appCustomization,
  currentUser,
  transactionCount,
  unpaidTaxCount,
  isOpenMobile,
  onCloseMobile,
  onOpenChangePassword,
  onLogout,
}) => {
  const visibleItems = NAV_ITEMS.filter((item) => {
    if (item.roles && !item.roles.includes(currentUser.role)) return false;
    if (
      currentUser.role !== 'ADMIN' &&
      appCustomization.hiddenMenusForNonAdmin?.includes(item.id)
    ) {
      return false;
    }
    return true;
  });

  const content = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 w-[264px] shrink-0 select-none">
      {/* Brand Header */}
      <div className="px-5 py-5 border-b border-slate-800 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-display font-bold text-base tracking-tight text-white truncate">
            {appCustomization.appTitle || 'SIM-LPJ Revit 2026'}
          </div>
          <div className="text-xs text-slate-400 mt-1 truncate">
            {settings.namaSekolah}
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Menu Utama">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const label = appCustomization.menuLabels?.[item.id] || item.label;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </span>
              {item.id === 'transaksi' && (
                <span className="text-xs font-mono-num text-slate-300 shrink-0">
                  {transactionCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Info: Logged-in User & Logout */}
      <div className="px-5 py-4 border-t border-slate-800 text-xs text-slate-400 space-y-3">
        <div>
          <div className="text-slate-100 font-semibold truncate">{currentUser.namaLengkap}</div>
          <div className="font-mono-num text-[11px] text-teal-400 truncate mt-0.5">
            {ROLE_DISPLAY[currentUser.role]} · @{currentUser.username}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px]">
          <span>Pajak Belum Setor</span>
          <span className={`font-mono-num font-semibold ${unpaidTaxCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
            {unpaidTaxCount} berkas
          </span>
        </div>

        <div className="pt-2 border-t border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenChangePassword}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
          >
            <KeyRound className="w-3 h-3" />
            <span>Sandi</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-red-200 bg-slate-800 hover:bg-red-950 rounded-md transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3 h-3" />
            <span>Keluar</span>
          </button>
        </div>
        <div className="pt-1 text-[10px] font-mono-num text-slate-500 text-center">
          SIM-LPJ Versi {APP_VERSION}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex no-print h-screen sticky top-0">{content}</aside>

      {/* Mobile overlay drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
