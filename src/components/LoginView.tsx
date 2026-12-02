import React, { useState } from 'react';
import {
  ShieldCheck,
  Calculator,
  Award,
  ClipboardCheck,
  Eye,
  EyeOff,
  Lock,
  AlertCircle,
  DatabaseBackup,
  Upload,
  X,
  Building2,
  Megaphone,
  Check,
  Cloud,
  FileJson,
} from 'lucide-react';
import defaultPortalBackdrop from '../assets/images/school_architecture_portal_1796127848936.jpg';
import {
  AppCustomization,
  AuthUser,
  LoginPortalConfig,
  LoginPortalTheme,
  RabCategory,
  SchoolSettings,
  TransactionRecord,
  UserRole,
} from '../types/lpj';
import { APP_VERSION } from '../config/version';
import { normalizeLoginPortal } from '../utils/migrations';
import {
  DriveFileSummary,
  googleDriveSignIn,
  listLpjDriveFiles,
  readLpjDriveFile,
} from '../utils/googleDriveSync';
import { GoogleSignInButton } from './GoogleSignInButton';
import type { LocalVaultSnapshot } from '../utils/localVault';

export interface LoginBranding {
  appTitle?: string;
  appSubtitle?: string;
  appVersion?: string;
  namaSekolah?: string;
  npsn?: string;
  tahunAnggaran?: string;
  kabupatenKota?: string;
  namaProgram?: string;
  logoDinasDataUrl?: string;
  logoSekolahDataUrl?: string;
  loginPortal?: LoginPortalConfig;
}

export interface PortalThemeStyle {
  id: LoginPortalTheme;
  label: string;
  description: string;
  swatchBg: string;
  swatchAccent: string;
  fallbackBg: string;
  scrimClass: string;
  accentText: string;
  ctaBtn: string;
  roleActiveCard: string;
  roleActiveIconWrap: string;
  inputFocus: string;
}

export const PORTAL_THEMES: Record<LoginPortalTheme, PortalThemeStyle> = {
  SLATE_TEAL: {
    id: 'SLATE_TEAL',
    label: 'Slate Teal',
    description: 'Elegan institusional dengan aksen teal modern',
    swatchBg: 'bg-slate-900',
    swatchAccent: 'bg-teal-400',
    fallbackBg: 'bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950',
    scrimClass:
      'bg-gradient-to-b from-slate-950/92 via-slate-900/86 to-teal-950/94',
    accentText: 'text-teal-300',
    ctaBtn: 'bg-teal-700 hover:bg-teal-800 focus-visible:ring-teal-600',
    roleActiveCard: 'border-teal-700 bg-teal-50/75 ring-1 ring-teal-700/20',
    roleActiveIconWrap: 'bg-teal-700 text-white',
    inputFocus: 'focus:border-teal-700 focus:ring-2 focus:ring-teal-600/20',
  },
  NAVY_GOLD: {
    id: 'NAVY_GOLD',
    label: 'Navy Emas',
    description: 'Eksekutif pemerintahan dengan aksen emas hangat',
    swatchBg: 'bg-[#0c1b36]',
    swatchAccent: 'bg-amber-400',
    fallbackBg: 'bg-gradient-to-br from-[#071022] via-[#0c1b36] to-[#172b52]',
    scrimClass:
      'bg-gradient-to-b from-[#071022]/94 via-[#0c1b36]/88 to-[#132546]/95',
    accentText: 'text-amber-300',
    ctaBtn: 'bg-[#122a54] hover:bg-[#0d2041] focus-visible:ring-amber-500',
    roleActiveCard: 'border-[#122a54] bg-amber-50/60 ring-1 ring-[#122a54]/20',
    roleActiveIconWrap: 'bg-[#122a54] text-amber-200',
    inputFocus: 'focus:border-[#122a54] focus:ring-2 focus:ring-amber-500/25',
  },
  FOREST_BRONZE: {
    id: 'FOREST_BRONZE',
    label: 'Forest Emerald',
    description: 'Tenang & berwibawa dengan nuansa hijau zamrud',
    swatchBg: 'bg-[#0a251d]',
    swatchAccent: 'bg-emerald-300',
    fallbackBg: 'bg-gradient-to-br from-[#061813] via-[#0b271e] to-[#12392d]',
    scrimClass:
      'bg-gradient-to-b from-[#051410]/94 via-[#0a251d]/86 to-[#103429]/94',
    accentText: 'text-emerald-300',
    ctaBtn: 'bg-emerald-800 hover:bg-emerald-900 focus-visible:ring-emerald-600',
    roleActiveCard: 'border-emerald-700 bg-emerald-50/70 ring-1 ring-emerald-700/20',
    roleActiveIconWrap: 'bg-emerald-800 text-white',
    inputFocus: 'focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20',
  },
  CHARCOAL_INDIGO: {
    id: 'CHARCOAL_INDIGO',
    label: 'Charcoal Indigo',
    description: 'Minimalis arsitektural bernuansa indigo gelap',
    swatchBg: 'bg-[#141729]',
    swatchAccent: 'bg-indigo-300',
    fallbackBg: 'bg-gradient-to-br from-zinc-950 via-[#141729] to-[#1e2340]',
    scrimClass:
      'bg-gradient-to-b from-zinc-950/94 via-[#141729]/88 to-[#1c213d]/95',
    accentText: 'text-indigo-300',
    ctaBtn: 'bg-indigo-700 hover:bg-indigo-800 focus-visible:ring-indigo-600',
    roleActiveCard: 'border-indigo-700 bg-indigo-50/70 ring-1 ring-indigo-700/20',
    roleActiveIconWrap: 'bg-indigo-700 text-white',
    inputFocus: 'focus:border-indigo-700 focus:ring-2 focus:ring-indigo-600/20',
  },
};

interface LoginViewProps {
  needsAdminSetup: boolean;
  rolesActive: Record<UserRole, boolean>;
  branding?: LoginBranding;
  localVault?: LocalVaultSnapshot | null;
  onLoginSuccess: (token: string, user: AuthUser) => void;
}

interface RestoreSnapshotPayload {
  settings?: SchoolSettings;
  appCustomization?: AppCustomization;
  rabCategories?: RabCategory[];
  transactions?: TransactionRecord[];
}

const ROLE_OPTIONS: {
  role: UserRole;
  title: string;
  subtitle: string;
  defaultUsername: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    role: 'BENDAHARA',
    title: 'Bendahara',
    subtitle: 'Input belanja, pajak, BKU & cetak laporan',
    defaultUsername: 'bendahara',
    icon: Calculator,
  },
  {
    role: 'KEPALA_SEKOLAH',
    title: 'Kepala Sekolah',
    subtitle: 'Monitoring anggaran & persetujuan LPJ',
    defaultUsername: 'kepalasekolah',
    icon: Award,
  },
  {
    role: 'KETUA',
    title: 'Ketua / PPK',
    subtitle: 'Verifikasi material, BAPB & honor tukang',
    defaultUsername: 'ketua',
    icon: ClipboardCheck,
  },
  {
    role: 'ADMIN',
    title: 'Admin Sistem',
    subtitle: 'Kelola akun, pengaturan sekolah, RAB & fitur',
    defaultUsername: 'admin',
    icon: ShieldCheck,
  },
];

export const LoginView: React.FC<LoginViewProps> = ({
  needsAdminSetup,
  rolesActive,
  branding,
  localVault,
  onLoginSuccess,
}) => {
  // Login state
  const [selectedRole, setSelectedRole] = useState<UserRole>('BENDAHARA');
  const [username, setUsername] = useState('bendahara');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run bootstrap state
  const [adminUsername, setAdminUsername] = useState('admin');
  const [adminNama, setAdminNama] = useState('Administrator SMKN Kiarapedes');
  const [adminPassword, setAdminPassword] = useState('');
  const [setupTeamToo, setSetupTeamToo] = useState(true);
  const [bendaharaPassword, setBendaharaPassword] = useState('');
  const [kepalaSekolahPassword, setKepalaSekolahPassword] = useState('');
  const [ketuaPassword, setKetuaPassword] = useState('');
  const [importedBackup, setImportedBackup] = useState<RestoreSnapshotPayload | null>(null);
  const [importedFileName, setImportedFileName] = useState('');
  const [skipLocalVault, setSkipLocalVault] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [heroImageError, setHeroImageError] = useState(false);

  // Google Drive bootstrap restore state
  const [driveBootstrapToken, setDriveBootstrapToken] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFileSummary[]>([]);
  const [driveBusy, setDriveBusy] = useState(false);

  const portal = normalizeLoginPortal(branding?.loginPortal);
  const theme = PORTAL_THEMES[portal.themePreset] || PORTAL_THEMES.SLATE_TEAL;
  const namaSekolah = branding?.namaSekolah || 'SMK NEGERI KIARAPEDES';
  const npsn = branding?.npsn || '20229754';
  const tahunAnggaran = branding?.tahunAnggaran || '2026';
  const kabupatenKota = branding?.kabupatenKota || 'Kabupaten Purwakarta';
  const namaProgram = branding?.namaProgram || 'Program Revitalisasi SMK';

  const heroImageSrc =
    portal.heroImageDataUrl && portal.heroImageDataUrl.trim().length > 0
      ? portal.heroImageDataUrl
      : defaultPortalBackdrop;

  const hasSavedLocalVault = Boolean(
    localVault && (localVault.transactions.length > 0 || localVault.hasCustomState)
  );

  const effectiveRestoreSnapshot: RestoreSnapshotPayload | null = importedBackup
    ? importedBackup
    : !skipLocalVault && hasSavedLocalVault && localVault
      ? {
          settings: localVault.settings,
          appCustomization: localVault.appCustomization,
          rabCategories: localVault.rabCategories,
          transactions: localVault.transactions,
        }
      : null;

  const handleSelectRole = (role: UserRole, defaultUname: string) => {
    setSelectedRole(role);
    setUsername(defaultUname);
    setErrorMsg('');
  };

  const handleConnectDriveForRestore = async () => {
    setErrorMsg('');
    setDriveBusy(true);
    try {
      const authRes = await googleDriveSignIn();
      if (!authRes) return;
      setDriveBootstrapToken(authRes.accessToken);
      const files = await listLpjDriveFiles(authRes.accessToken);
      setDriveFiles(files);
      if (files.length === 0) {
        setErrorMsg(
          'Akun Google Drive terhubung, tetapi belum ditemukan file SIM-LPJ*.json. Anda tetap dapat mengunggah file .json dari laptop.'
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghubungkan Google Drive.'
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const handlePickDriveRestoreFile = async (file: DriveFileSummary) => {
    if (!driveBootstrapToken) return;
    setErrorMsg('');
    setDriveBusy(true);
    try {
      const snap = await readLpjDriveFile(driveBootstrapToken, file.id);
      setImportedBackup({
        settings: snap.schoolSettings,
        appCustomization: snap.appCustomization,
        rabCategories: snap.rabCategories,
        transactions: snap.transactions,
      });
      setImportedFileName(`Google Drive: ${file.name}`);
      setSkipLocalVault(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat file database dari Google Drive.'
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: selectedRole,
          username: username.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal masuk ke sistem.');
        return;
      }
      onLoginSuccess(data.token, data.user);
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server autentikasi.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleImportJsonBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}')) as Record<string, unknown>;
        const nextSnap: RestoreSnapshotPayload = {};
        if (parsed.schoolSettings && typeof parsed.schoolSettings === 'object') {
          nextSnap.settings = parsed.schoolSettings as SchoolSettings;
        } else if (parsed.settings && typeof parsed.settings === 'object') {
          nextSnap.settings = parsed.settings as SchoolSettings;
        }
        if (parsed.appCustomization && typeof parsed.appCustomization === 'object') {
          nextSnap.appCustomization = parsed.appCustomization as AppCustomization;
        }
        if (Array.isArray(parsed.rabCategories)) {
          nextSnap.rabCategories = parsed.rabCategories as RabCategory[];
        }
        if (Array.isArray(parsed.transactions)) {
          nextSnap.transactions = parsed.transactions as TransactionRecord[];
        }
        if (
          !nextSnap.settings &&
          !nextSnap.rabCategories &&
          !nextSnap.transactions &&
          !nextSnap.appCustomization
        ) {
          setErrorMsg('File JSON tidak berisi data LPJ yang dikenali.');
          return;
        }
        setImportedBackup(nextSnap);
        setImportedFileName(file.name);
        setSkipLocalVault(false);
      } catch {
        setErrorMsg('File JSON backup tidak valid atau rusak.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (adminPassword.length < 6) {
      setErrorMsg('Kata sandi Admin minimal 6 karakter.');
      return;
    }
    setIsLoading(true);
    try {
      const payload: Record<string, unknown> = {
        adminUsername: adminUsername.trim(),
        adminNama: adminNama.trim(),
        adminPassword,
      };
      if (setupTeamToo) {
        if (bendaharaPassword) payload.bendaharaPassword = bendaharaPassword;
        if (kepalaSekolahPassword) payload.kepalaSekolahPassword = kepalaSekolahPassword;
        if (ketuaPassword) payload.ketuaPassword = ketuaPassword;
      }
      if (effectiveRestoreSnapshot) {
        payload.restoreSnapshot = effectiveRestoreSnapshot;
      }
      const res = await fetch('/api/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal melakukan aktivasi awal.');
        return;
      }
      onLoginSuccess(data.token, data.user);
    } catch {
      setErrorMsg('Gagal terhubung ke server untuk aktivasi akun.');
    } finally {
      setIsLoading(false);
    }
  };

  const selectedRoleOption = ROLE_OPTIONS.find((r) => r.role === selectedRole);
  const selectedRoleReady = rolesActive[selectedRole];
  const hasAnnouncement = Boolean(
    portal.announcementTitle?.trim() || portal.announcementText?.trim()
  );

  return (
    <div className="min-h-screen w-full bg-[#f8fafc] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Executive Showcase Column */}
      <aside
        className={`lg:col-span-5 xl:col-span-5 relative overflow-hidden flex flex-col justify-between p-7 sm:p-10 xl:p-12 text-slate-100 ${theme.fallbackBg}`}
      >
        {/* Architectural Backdrop Photo + High-Contrast Directional Scrim */}
        {portal.showBackdropPhoto && !heroImageError && (
          <img
            src={heroImageSrc}
            alt={`Kampus ${namaSekolah}`}
            referrerPolicy="no-referrer"
            onError={() => setHeroImageError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        )}
        <div className={`absolute inset-0 ${theme.scrimClass}`} aria-hidden="true" />
        {/* Subtle hairline architectural framing */}
        <div
          className="absolute inset-0 pointer-events-none border-b lg:border-b-0 lg:border-r border-white/10"
          aria-hidden="true"
        />

        {/* Top Institutional Lockup */}
        <header className="relative z-10 flex items-center gap-3.5">
          {portal.showSchoolLogo &&
          (branding?.logoSekolahDataUrl || branding?.logoDinasDataUrl) ? (
            <div className="flex items-center gap-2 shrink-0">
              {branding?.logoDinasDataUrl && (
                <div className="w-10 h-10 rounded-lg bg-white/95 border border-white/20 p-1 flex items-center justify-center overflow-hidden">
                  <img
                    src={branding.logoDinasDataUrl}
                    alt="Logo Dinas Pendidikan"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
              {branding?.logoSekolahDataUrl && (
                <div className="w-10 h-10 rounded-lg bg-white/95 border border-white/20 p-1 flex items-center justify-center overflow-hidden">
                  <img
                    src={branding.logoSekolahDataUrl}
                    alt={`Logo ${namaSekolah}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="w-10 h-10 rounded-lg border border-white/20 bg-white/10 flex items-center justify-center shrink-0">
              <Building2 className={`w-5 h-5 ${theme.accentText}`} />
            </div>
          )}

          <div className="min-w-0">
            <div className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-200 truncate">
              {namaSekolah}
            </div>
            <div className="text-[11px] text-slate-300/90 font-mono-num tracking-wide mt-0.5">
              NPSN {npsn} · {kabupatenKota} · TA {tahunAnggaran}
            </div>
          </div>
        </header>

        {/* Central Editorial Copy & Highlights */}
        <div className="relative z-10 my-8 lg:my-10 space-y-6">
          <div className="space-y-3">
            <div
              className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${theme.accentText}`}
            >
              {portal.kickerText}
            </div>
            <h1 className="text-2xl sm:text-3xl xl:text-[32px] font-display font-bold text-white leading-[1.16] tracking-tight [text-wrap:balance]">
              {portal.headline || branding?.appTitle || 'SIM-LPJ Revitalisasi SMK Negeri Kiarapedes'}
            </h1>
            {portal.description && (
              <p className="text-xs sm:text-[13px] text-slate-200/90 leading-relaxed max-w-lg">
                {portal.description}
              </p>
            )}
          </div>

          {/* Optional Admin Announcement Notice */}
          {hasAnnouncement && (
            <div className="rounded-xl border border-white/20 bg-white/[0.08] backdrop-blur-sm px-4 py-3.5 space-y-1">
              <div className={`flex items-center gap-2 text-xs font-semibold ${theme.accentText}`}>
                <Megaphone className="w-3.5 h-3.5 shrink-0" />
                <span>{portal.announcementTitle || 'Pengumuman Pengelola'}</span>
              </div>
              {portal.announcementText && (
                <p className="text-xs text-slate-100/90 leading-relaxed">
                  {portal.announcementText}
                </p>
              )}
            </div>
          )}

          {/* Numbered Institutional Highlights */}
          {portal.showHighlights && portal.highlights.length > 0 && (
            <div className="border-t border-white/15 pt-5 space-y-3.5">
              {portal.highlights.map((item, idx) => (
                <div key={item.id} className="flex items-start gap-3">
                  <span
                    className={`font-mono-num text-xs font-semibold pt-0.5 shrink-0 ${theme.accentText}`}
                  >
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-[13px] font-semibold text-white leading-snug">
                      {item.title}
                    </div>
                    {item.description && (
                      <p className="text-xs text-slate-300/90 leading-relaxed mt-0.5">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Metadata */}
        <footer className="relative z-10 border-t border-white/15 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px] text-slate-300/85">
          <span>{portal.footerText}</span>
          <span className="text-slate-300/80 font-mono-num truncate">
            {namaProgram} · Versi {branding?.appVersion || APP_VERSION}
          </span>
        </footer>
      </aside>

      {/* Right Authentication Workspace */}
      <main className="lg:col-span-7 xl:col-span-7 flex flex-col justify-center items-center px-4 py-8 sm:px-8 lg:px-12 xl:px-16">
        <div className="w-full max-w-[540px] bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-9 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_14px_34px_-10px_rgba(15,23,42,0.07)]">
          {needsAdminSetup ? (
            <form onSubmit={handleBootstrapSubmit} className="space-y-5">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                  Aktivasi Awal · {namaSekolah}
                </div>
                <h2 className="text-xl font-display font-bold text-slate-900 mt-1">
                  Aktivasi Resmi Pertama Kali
                </h2>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Belum ada akun pengelola yang terdaftar di sistem. Daftarkan akun Admin utama (dan akun Bendahara, Kepala Sekolah, serta Ketua / PPK) untuk mengunci akses khusus pengelola resmi.
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Pemulihan Otomatis dari Penyimpanan Perangkat atau File JSON Backup */}
              <div className="p-3.5 rounded-xl border border-teal-200 bg-teal-50/70 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <DatabaseBackup className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      {effectiveRestoreSnapshot ? (
                        <>
                          <div className="font-bold text-teal-950">
                            {importedBackup
                              ? `Siap Pulihkan Backup: ${importedFileName}`
                              : 'Data Tersimpan di Browser Ini Terdeteksi'}
                          </div>
                          <p className="text-[11px] text-teal-800 mt-0.5 leading-relaxed">
                            <span className="font-semibold font-mono-num">
                              {effectiveRestoreSnapshot.transactions?.length || 0} transaksi
                            </span>{' '}
                            dan{' '}
                            <span className="font-semibold font-mono-num">
                              {effectiveRestoreSnapshot.rabCategories?.length || 0} menu RAB
                            </span>{' '}
                            {localVault?.updatedAt && !importedBackup
                              ? `(terakhir disimpan ${new Date(localVault.updatedAt).toLocaleString('id-ID')})`
                              : ''}{' '}
                            akan otomatis dipulihkan begitu Anda menekan tombol aktivasi.
                          </p>
                        </>
                      ) : (
                        <>
                          <div className="font-bold text-slate-900">
                            Penyimpanan Otomatis Browser Aktif
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                            Semua data yang Anda input otomatis tersimpan aman di browser ini. Jika Anda memiliki berkas backup <span className="font-mono-num">.json</span> dari perangkat lain, muat sekarang.
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                  {(importedBackup || (hasSavedLocalVault && !skipLocalVault)) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (importedBackup) {
                          setImportedBackup(null);
                          setImportedFileName('');
                        } else {
                          setSkipLocalVault(true);
                        }
                      }}
                      className="p-1 text-slate-500 hover:text-slate-800 shrink-0"
                      title="Mulai kosong tanpa memulihkan data ini"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-teal-300 hover:bg-teal-50 text-teal-900 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {importedBackup ? 'Ganti File Backup (.json)' : 'Pulihkan dari File .JSON'}
                    </span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleImportJsonBackup}
                      className="hidden"
                    />
                  </label>
                  {!driveBootstrapToken && (
                    <GoogleSignInButton
                      onClick={handleConnectDriveForRestore}
                      disabled={driveBusy}
                      label={driveBusy ? 'Memuat Drive...' : 'Pulihkan dari Google Drive'}
                    />
                  )}
                  {skipLocalVault && hasSavedLocalVault && !importedBackup && (
                    <button
                      type="button"
                      onClick={() => setSkipLocalVault(false)}
                      className="text-[11px] font-semibold text-teal-700 hover:underline"
                    >
                      Gunakan lagi data browser ({localVault?.transactions.length || 0} transaksi)
                    </button>
                  )}
                </div>

                {driveBootstrapToken && driveFiles.length > 0 && (
                  <div className="pt-2 border-t border-teal-200/70 space-y-1.5">
                    <div className="text-[11px] font-semibold text-teal-950 flex items-center gap-1.5">
                      <Cloud className="w-3.5 h-3.5 text-teal-700" />
                      <span>Pilih Database dari Google Drive untuk Dipulihkan:</span>
                    </div>
                    <div className="space-y-1 max-h-32 overflow-y-auto">
                      {driveFiles.map((df) => (
                        <button
                          key={df.id}
                          type="button"
                          disabled={driveBusy}
                          onClick={() => handlePickDriveRestoreFile(df)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white border border-teal-200 hover:bg-teal-50 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 truncate">
                            <FileJson className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                            <span className="truncate">{df.name}</span>
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono-num shrink-0">
                            {df.modifiedTime
                              ? new Date(df.modifiedTime).toLocaleDateString('id-ID')
                              : 'Pilih'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-teal-700" />
                  <span>1. Akun Admin Utama (Wajib)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Username Admin</label>
                    <input
                      type="text"
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      required
                      className="w-full min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Nama Lengkap Admin</label>
                    <input
                      type="text"
                      value={adminNama}
                      onChange={(e) => setAdminNama(e.target.value)}
                      required
                      className="w-full min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div className="text-xs">
                  <label className="block font-medium text-slate-700 mb-1">
                    Kata Sandi Admin (Minimal 6 karakter)
                  </label>
                  <input
                    type="password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Masukkan kata sandi baru untuk Admin"
                    className="w-full min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 space-y-3">
                <label className="flex items-center justify-between text-xs font-bold text-slate-800 cursor-pointer">
                  <span>2. Daftarkan Sekaligus Akun Bendahara, Kepala Sekolah & Ketua</span>
                  <input
                    type="checkbox"
                    checked={setupTeamToo}
                    onChange={(e) => setSetupTeamToo(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700"
                  />
                </label>

                {setupTeamToo && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Sandi Bendahara
                      </label>
                      <input
                        type="password"
                        value={bendaharaPassword}
                        onChange={(e) => setBendaharaPassword(e.target.value)}
                        placeholder="Min. 6 karakter"
                        className="w-full min-h-[40px] px-2.5 py-2 border border-slate-300 rounded-lg"
                      />
                      <span className="text-[10px] text-slate-500 font-mono-num">
                        User: bendahara
                      </span>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Sandi Kepala Sekolah
                      </label>
                      <input
                        type="password"
                        value={kepalaSekolahPassword}
                        onChange={(e) => setKepalaSekolahPassword(e.target.value)}
                        placeholder="Min. 6 karakter"
                        className="w-full min-h-[40px] px-2.5 py-2 border border-slate-300 rounded-lg"
                      />
                      <span className="text-[10px] text-slate-500 font-mono-num">
                        User: kepalasekolah
                      </span>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Sandi Ketua / PPK
                      </label>
                      <input
                        type="password"
                        value={ketuaPassword}
                        onChange={(e) => setKetuaPassword(e.target.value)}
                        placeholder="Min. 6 karakter"
                        className="w-full min-h-[40px] px-2.5 py-2 border border-slate-300 rounded-lg"
                      />
                      <span className="text-[10px] text-slate-500 font-mono-num">
                        User: ketua
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className={`w-full min-h-[46px] py-2.5 px-4 text-sm font-semibold text-white disabled:opacity-60 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${theme.ctaBtn}`}
              >
                {isLoading ? 'Menyimpan & Mengaktifkan...' : 'Aktifkan Sistem & Masuk'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-6">
              {/* Header & Unboxed Status Metadata */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
                  <span className="uppercase tracking-[0.1em]">
                    Otentikasi Peran · TA {tahunAnggaran}
                  </span>
                  <span
                    className={`font-semibold ${
                      selectedRoleReady ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {selectedRoleOption?.title}: {selectedRoleReady ? 'Akun Aktif' : 'Belum Aktif'}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 tracking-tight mt-1.5">
                  {portal.loginTitle}
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-500 mt-1 leading-relaxed">
                  {portal.loginSubtitle}
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* 4 Role Selector Cards */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">Pilih Jabatan Pengelola</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ROLE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = selectedRole === opt.role;
                    const isReady = rolesActive[opt.role];
                    return (
                      <button
                        key={opt.role}
                        type="button"
                        onClick={() => handleSelectRole(opt.role, opt.defaultUsername)}
                        className={`text-left p-3.5 rounded-xl border transition-all min-h-[88px] flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 ${
                          active
                            ? theme.roleActiveCard
                            : 'border-slate-200 bg-white hover:bg-slate-50/90 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span className="inline-flex items-center gap-2.5 font-display font-bold text-xs text-slate-900">
                            <span
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                active
                                  ? theme.roleActiveIconWrap
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            <span>{opt.title}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-2 leading-snug">
                          {opt.subtitle}
                        </div>
                        <div
                          className={`text-[10px] mt-1.5 font-semibold ${
                            isReady ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {isReady ? 'Terdaftar & aktif' : 'Belum didaftarkan Admin'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Credentials Input */}
              <div className="space-y-3.5 text-xs">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block font-semibold text-slate-700 mb-1.5"
                  >
                    Username Akun
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    autoComplete="username"
                    placeholder="Masukkan username terdaftar"
                    className={`w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono-num bg-white border border-slate-300 rounded-xl focus:outline-none transition-colors ${theme.inputFocus}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block font-semibold text-slate-700 mb-1.5"
                  >
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                      placeholder="Masukkan kata sandi akun"
                      className={`w-full min-h-[44px] px-3.5 py-2.5 pr-11 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none transition-colors ${theme.inputFocus}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                      aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white disabled:opacity-60 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${theme.ctaBtn}`}
              >
                <Lock className="w-4 h-4" />
                <span>
                  {isLoading
                    ? 'Memverifikasi Akses...'
                    : `Masuk sebagai ${selectedRoleOption?.title || 'Pengelola'}`}
                </span>
              </button>

              <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                Akses portal terbatas bagi pengelola resmi {namaSekolah}. Perubahan kata sandi atau pendaftaran akun baru dikelola melalui menu Admin.
              </p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
