import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Server,
  Eye,
  EyeOff,
  LayoutTemplate,
  ImagePlus,
  Building2,
  Megaphone,
  Lock,
} from 'lucide-react';
import defaultPortalBackdrop from '../assets/images/school_architecture_portal_1796127848936.jpg';
import {
  ActiveTab,
  AppCustomization,
  CustomFieldDef,
  LoginPortalConfig,
  LoginPortalTheme,
  SchoolSettings,
} from '../types/lpj';
import { DEFAULT_LOGIN_PORTAL } from '../config/defaults';
import { APP_VERSION, APP_RELEASE_DATE } from '../config/version';
import { normalizeLoginPortal } from '../utils/migrations';
import { compressImageToDataUrl } from '../utils/formatters';
import { PORTAL_THEMES } from './LoginView';

interface AppEditorAdminViewProps {
  customization: AppCustomization;
  schoolSettings?: SchoolSettings;
  onSaveCustomization: (next: AppCustomization) => Promise<boolean>;
  transactionCount: number;
  rabCount: number;
}

const CUSTOMIZABLE_MENUS: { id: ActiveTab; defaultLabel: string; lockVisible?: boolean }[] = [
  { id: 'dashboard', defaultLabel: 'Ringkasan Anggaran', lockVisible: true },
  { id: 'transaksi', defaultLabel: 'Transaksi & Pajak', lockVisible: true },
  { id: 'bku', defaultLabel: 'Buku Kas Umum (BKU)' },
  { id: 'laporan-harian', defaultLabel: 'Buku Laporan Harian' },
  { id: 'laporan-mingguan', defaultLabel: 'Laporan Mingguan' },
  { id: 'laporan-bulanan', defaultLabel: 'Buku Laporan Bulanan' },
  { id: 'kwitansi', defaultLabel: 'Kwitansi Siap Cetak' },
  { id: 'surat-penerimaan', defaultLabel: 'Pesanan, BAST & Invoice' },
  { id: 'honor-tukang', defaultLabel: 'Daftar Honor Tukang' },
  { id: 'laporan-nota', defaultLabel: 'Laporan Nota' },
  { id: 'pengaturan', defaultLabel: 'Pengaturan & RAB' },
];

const THEME_PRESET_ORDER: LoginPortalTheme[] = [
  'SLATE_TEAL',
  'NAVY_GOLD',
  'FOREST_BRONZE',
  'CHARCOAL_INDIGO',
];

export const AppEditorAdminView: React.FC<AppEditorAdminViewProps> = ({
  customization,
  schoolSettings,
  onSaveCustomization,
  transactionCount,
  rabCount,
}) => {
  const [draft, setDraft] = useState<AppCustomization>(customization);
  const [newSatuan, setNewSatuan] = useState('');
  const [newJabatan, setNewJabatan] = useState('');
  const [newJenisTransaksi, setNewJenisTransaksi] = useState('');

  // New custom field draft
  const [fieldLabel, setFieldLabel] = useState('');
  const [fieldType, setFieldType] = useState<'text' | 'number' | 'date'>('text');
  const [fieldPlaceholder, setFieldPlaceholder] = useState('');
  const [fieldRequired, setFieldRequired] = useState(false);
  const [fieldShowInReceipt, setFieldShowInReceipt] = useState(true);

  // Highlight quick-add inside Login Portal editor
  const [newHighlightTitle, setNewHighlightTitle] = useState('');
  const [newHighlightDesc, setNewHighlightDesc] = useState('');
  const [uploadingBackdrop, setUploadingBackdrop] = useState(false);
  const [previewImgError, setPreviewImgError] = useState(false);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [healthInfo, setHealthInfo] = useState<{
    status: string;
    uptime: number;
    distBuilt: boolean;
  } | null>(null);

  useEffect(() => {
    setDraft(customization);
  }, [customization]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setHealthInfo(d);
      })
      .catch(() => {
        // Ignore
      });
  }, []);

  const portal = normalizeLoginPortal(draft.loginPortal);
  const activePortalTheme = PORTAL_THEMES[portal.themePreset] || PORTAL_THEMES.SLATE_TEAL;

  const updatePortal = (patch: Partial<LoginPortalConfig>) => {
    const current = normalizeLoginPortal(draft.loginPortal);
    setDraft({
      ...draft,
      loginPortal: {
        ...current,
        ...patch,
      },
    });
  };

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setErrorMsg('');
    setTimeout(() => setNotice(''), 3500);
  };

  const handleSaveAll = async (nextDraft: AppCustomization = draft) => {
    setSaving(true);
    setErrorMsg('');
    const ok = await onSaveCustomization(nextDraft);
    setSaving(false);
    if (ok) {
      flashNotice('Perubahan aplikasi dan tampilan dasbor login berhasil disimpan ke server.');
    } else {
      setErrorMsg('Gagal menyimpan konfigurasi aplikasi ke server.');
    }
  };

  const handleBackdropUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBackdrop(true);
    setErrorMsg('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 1280, false);
      setPreviewImgError(false);
      updatePortal({
        heroImageDataUrl: dataUrl,
        showBackdropPhoto: true,
      });
      flashNotice('Foto latar dasbor depan berhasil dimuat. Klik Simpan untuk menerapkan ke publik.');
    } catch {
      setErrorMsg('Gagal memproses gambar latar. Gunakan berkas JPG atau PNG.');
    } finally {
      setUploadingBackdrop(false);
      e.target.value = '';
    }
  };

  const handleUpdateHighlight = (
    idx: number,
    field: 'title' | 'description',
    value: string
  ) => {
    const nextHighlights = portal.highlights.map((item, i) =>
      i === idx ? { ...item, [field]: value } : item
    );
    updatePortal({ highlights: nextHighlights });
  };

  const handleRemoveHighlight = (idx: number) => {
    if (portal.highlights.length <= 1) {
      setErrorMsg('Minimal harus terdapat 1 poin keunggulan atau matikan opsi "Tampilkan Poin Keunggulan".');
      return;
    }
    updatePortal({
      highlights: portal.highlights.filter((_, i) => i !== idx),
    });
  };

  const handleAddHighlight = () => {
    const title = newHighlightTitle.trim();
    if (!title) return;
    if (portal.highlights.length >= 5) {
      setErrorMsg('Maksimal 5 poin keunggulan agar tampilan halaman login tetap elegan dan proporsional.');
      return;
    }
    const next = [
      ...portal.highlights,
      {
        id: `hl-${Date.now()}`,
        title,
        description: newHighlightDesc.trim(),
      },
    ];
    updatePortal({ highlights: next });
    setNewHighlightTitle('');
    setNewHighlightDesc('');
    setErrorMsg('');
  };

  const handleResetLoginPortal = () => {
    setPreviewImgError(false);
    updatePortal({
      ...DEFAULT_LOGIN_PORTAL,
      highlights: DEFAULT_LOGIN_PORTAL.highlights.map((h) => ({ ...h })),
    });
    flashNotice('Tampilan dasbor depan dikembalikan ke setelan elegan bawaan (klik Simpan untuk menerapkan).');
  };

  const handleAddSatuan = () => {
    const val = newSatuan.trim();
    if (!val) return;
    if (draft.extraSatuan.includes(val)) {
      setNewSatuan('');
      return;
    }
    const next = { ...draft, extraSatuan: [...draft.extraSatuan, val] };
    setDraft(next);
    setNewSatuan('');
  };

  const handleRemoveSatuan = (sat: string) => {
    setDraft({ ...draft, extraSatuan: draft.extraSatuan.filter((x) => x !== sat) });
  };

  const handleAddJabatan = () => {
    const val = newJabatan.trim();
    if (!val) return;
    if (draft.extraJabatanTukang.includes(val)) {
      setNewJabatan('');
      return;
    }
    const next = { ...draft, extraJabatanTukang: [...draft.extraJabatanTukang, val] };
    setDraft(next);
    setNewJabatan('');
  };

  const handleRemoveJabatan = (jab: string) => {
    setDraft({
      ...draft,
      extraJabatanTukang: draft.extraJabatanTukang.filter((x) => x !== jab),
    });
  };

  const handleAddJenisTransaksi = () => {
    const val = newJenisTransaksi.trim();
    if (!val) return;
    const current = draft.extraJenisTransaksi || [];
    if (current.includes(val)) {
      setNewJenisTransaksi('');
      return;
    }
    setDraft({ ...draft, extraJenisTransaksi: [...current, val] });
    setNewJenisTransaksi('');
  };

  const handleRemoveJenisTransaksi = (jenis: string) => {
    setDraft({
      ...draft,
      extraJenisTransaksi: (draft.extraJenisTransaksi || []).filter((x) => x !== jenis),
    });
  };

  const handleAddCustomField = () => {
    const label = fieldLabel.trim();
    if (!label) {
      setErrorMsg('Nama kolom tambahan wajib diisi.');
      return;
    }
    const slug = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const key = slug || `kolom_${Date.now()}`;
    if (draft.customFields.some((f) => f.key === key)) {
      setErrorMsg(`Kolom dengan kunci "${key}" sudah ada.`);
      return;
    }
    const def: CustomFieldDef = {
      id: `cf-${Date.now()}`,
      key,
      label,
      type: fieldType,
      placeholder: fieldPlaceholder.trim(),
      required: fieldRequired,
      showInReceipt: fieldShowInReceipt,
    };
    setDraft({ ...draft, customFields: [...draft.customFields, def] });
    setFieldLabel('');
    setFieldPlaceholder('');
    setFieldRequired(false);
    setFieldShowInReceipt(true);
    setErrorMsg('');
  };

  const handleRemoveCustomField = (id: string) => {
    setDraft({
      ...draft,
      customFields: draft.customFields.filter((f) => f.id !== id),
    });
  };

  const toggleMenuHidden = (tabId: ActiveTab) => {
    const exists = draft.hiddenMenusForNonAdmin.includes(tabId);
    const nextHidden = exists
      ? draft.hiddenMenusForNonAdmin.filter((x) => x !== tabId)
      : [...draft.hiddenMenusForNonAdmin, tabId];
    setDraft({ ...draft, hiddenMenusForNonAdmin: nextHidden });
  };

  const handleResetMenusAndTexts = () => {
    setPreviewImgError(false);
    setDraft({
      ...draft,
      appTitle: 'SIM-LPJ Revitalisasi SMKN Kiarapedes',
      appSubtitle:
        'Portal pelaporan keuangan, perhitungan pajak real-time (PPN, PPh 21, 22, 23), buku kas harian & bulanan, daftar honor tukang, serta kwitansi dan nota siap cetak Tahun Anggaran 2026.',
      footerCatatanCetak: '',
      menuLabels: {},
      hiddenMenusForNonAdmin: [],
      loginPortal: normalizeLoginPortal(null),
    });
  };

  const previewSchoolName = schoolSettings?.namaSekolah || 'SMK NEGERI KIARAPEDES';
  const previewNpsn = schoolSettings?.npsn || '20229754';
  const previewYear = schoolSettings?.tahunAnggaran || '2026';
  const previewHeroSrc =
    portal.heroImageDataUrl && portal.heroImageDataUrl.trim().length > 0
      ? portal.heroImageDataUrl
      : defaultPortalBackdrop;

  return (
    <div className="space-y-6">
      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Top Action Strip + Deployment Readiness Status */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-teal-50 text-teal-700 shrink-0">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900">
              Editor & Kustomisasi Aplikasi (Khusus Admin)
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Ubah tampilan dasbor depan login, tema warna, pengumuman portal, nama menu, kolom isian transaksi, hingga jenis transaksi tambahan tanpa mengubah kode.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetMenusAndTexts}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Label Bawaan</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveAll(draft)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan & Terapkan Perubahan'}</span>
          </button>
        </div>
      </div>

      {/* Server & Deployment Status Panel */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-50 flex items-center gap-1.5">
            <Server className="w-3.5 h-3.5 text-teal-700" />
            <span className="text-slate-500">Status Server & Penyimpanan</span>
          </div>
          <div className="text-sm font-bold text-emerald-700 mt-1">
            {healthInfo?.status === 'ok' ? 'Aktif & Siap Produksi' : 'Aktif'} · v{APP_VERSION}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {healthInfo?.distBuilt
              ? `Rilis ${APP_RELEASE_DATE} · Siap deploy`
              : `Rilis ${APP_RELEASE_DATE} · Mode dev`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Total Transaksi Tersimpan</div>
          <div className="text-lg font-display font-bold font-mono-num text-slate-900 mt-1">
            {transactionCount} berkas
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Tersimpan di JSON server</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Komponen RAB Aktif</div>
          <div className="text-lg font-display font-bold font-mono-num text-slate-900 mt-1">
            {rabCount} pos
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Dapat ditambah di menu RAB</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Kolom Tambahan Aktif</div>
          <div className="text-lg font-display font-bold font-mono-num text-slate-900 mt-1">
            {draft.customFields.length} kolom
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            +{draft.extraSatuan.length} satuan · +{draft.extraJabatanTukang.length} jabatan
          </div>
        </div>
      </div>

      {/* 1. Login Front Dashboard & Theme Editor + Live Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-lg bg-slate-100 text-slate-700 shrink-0">
              <LayoutTemplate className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-display font-bold text-slate-900">
                1. Editor Tampilan Dasbor Depan & Halaman Login
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur tema warna, foto latar kampus, judul utama, pengumuman penting, dan daftar keunggulan pada halaman awal sebelum login.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetLoginPortal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Tampilan Login Bawaan</span>
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Controls Column */}
          <div className="xl:col-span-7 space-y-5 text-xs">
            {/* Theme Selector */}
            <div className="space-y-2">
              <label className="block font-semibold text-slate-800">
                Tema Warna Portal Depan
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {THEME_PRESET_ORDER.map((presetKey) => {
                  const t = PORTAL_THEMES[presetKey];
                  const selected = portal.themePreset === presetKey;
                  return (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() => updatePortal({ themePreset: presetKey })}
                      className={`text-left p-3 rounded-xl border transition-all flex items-center gap-3 ${
                        selected
                          ? 'border-teal-700 bg-teal-50/70 ring-1 ring-teal-700/20'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-lg shrink-0 flex items-end justify-end p-1.5 ${t.swatchBg}`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${t.swatchAccent}`} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">{t.label}</div>
                        <div className="text-[11px] text-slate-500 leading-snug">
                          {t.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Backdrop Photo & Visibility Toggles */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-800">
                    Foto Latar Panel Kiri & Elemen Tampilan
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Bawaan menggunakan foto arsitektur sekolah modern. Anda dapat mengunggah foto gedung sekolah sendiri.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded-lg font-semibold cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-teal-700" />
                    <span>{uploadingBackdrop ? 'Memproses...' : 'Unggah Foto Latar'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleBackdropUpload}
                      disabled={uploadingBackdrop}
                      className="hidden"
                    />
                  </label>
                  {portal.heroImageDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewImgError(false);
                        updatePortal({ heroImageDataUrl: '' });
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg"
                    >
                      Pakai Foto Bawaan
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={portal.showBackdropPhoto}
                    onChange={(e) => updatePortal({ showBackdropPhoto: e.target.checked })}
                    className="rounded border-slate-300 text-teal-700"
                  />
                  <span className="font-medium text-slate-700">Tampilkan Foto Latar</span>
                </label>
                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={portal.showSchoolLogo}
                    onChange={(e) => updatePortal({ showSchoolLogo: e.target.checked })}
                    className="rounded border-slate-300 text-teal-700"
                  />
                  <span className="font-medium text-slate-700">Tampilkan Logo Sekolah</span>
                </label>
                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={portal.showHighlights}
                    onChange={(e) => updatePortal({ showHighlights: e.target.checked })}
                    className="rounded border-slate-300 text-teal-700"
                  />
                  <span className="font-medium text-slate-700">Tampilkan Poin Fitur</span>
                </label>
              </div>
            </div>

            {/* Hero & Form Copy Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Label Atas (Kicker)
                </label>
                <input
                  type="text"
                  value={portal.kickerText}
                  onChange={(e) => updatePortal({ kickerText: e.target.value })}
                  placeholder="Portal Keuangan & Pengadaan Resmi"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Judul Form Login (Panel Kanan)
                </label>
                <input
                  type="text"
                  value={portal.loginTitle}
                  onChange={(e) => updatePortal({ loginTitle: e.target.value })}
                  placeholder="Masuk Akun Terdaftar"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Judul Utama Dasbor Depan (Headline)
                </label>
                <input
                  type="text"
                  value={portal.headline}
                  onChange={(e) => updatePortal({ headline: e.target.value })}
                  placeholder="SIM-LPJ Revitalisasi SMK Negeri Kiarapedes"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Deskripsi Utama Panel Kiri
                </label>
                <textarea
                  rows={2}
                  value={portal.description}
                  onChange={(e) => updatePortal({ description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Subjudul Petunjuk Login (Panel Kanan)
                </label>
                <input
                  type="text"
                  value={portal.loginSubtitle}
                  onChange={(e) => updatePortal({ loginSubtitle: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Teks Footer Bawah Portal Login
                </label>
                <input
                  type="text"
                  value={portal.footerText}
                  onChange={(e) => updatePortal({ footerText: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            {/* Optional Announcement Box */}
            <div className="p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 font-semibold text-slate-800">
                <Megaphone className="w-3.5 h-3.5 text-teal-700" />
                <span>Pengumuman / Catatan Penting di Halaman Login (Opsional)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Judul Pengumuman
                  </label>
                  <input
                    type="text"
                    value={portal.announcementTitle || ''}
                    onChange={(e) => updatePortal({ announcementTitle: e.target.value })}
                    placeholder="Contoh: Jadwal Pelaporan Termin 1"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Isi Pengumuman (kosongkan jika tidak ingin ditampilkan)
                  </label>
                  <input
                    type="text"
                    value={portal.announcementText || ''}
                    onChange={(e) => updatePortal({ announcementText: e.target.value })}
                    placeholder="Contoh: Harap lampirkan foto dokumentasi dan invoice toko pada setiap pembelanjaan."
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Highlights Editor */}
            <div className="p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">
                  Poin Informasi & Keunggulan Portal ({portal.highlights.length}/5)
                </span>
              </div>

              <div className="space-y-2.5">
                {portal.highlights.map((item, idx) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-[11px] font-bold text-teal-700 shrink-0">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => handleUpdateHighlight(idx, 'title', e.target.value)}
                        placeholder="Judul poin keunggulan"
                        className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveHighlight(idx)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                        title="Hapus poin"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) =>
                        handleUpdateHighlight(idx, 'description', e.target.value)
                      }
                      placeholder="Penjelasan singkat poin ini"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-[11px]"
                    />
                  </div>
                ))}
              </div>

              {portal.highlights.length < 5 && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 items-end">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Judul Poin Baru
                    </label>
                    <input
                      type="text"
                      value={newHighlightTitle}
                      onChange={(e) => setNewHighlightTitle(e.target.value)}
                      placeholder="Contoh: Arsip Audit Terverifikasi"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Keterangan Singkat
                    </label>
                    <input
                      type="text"
                      value={newHighlightDesc}
                      onChange={(e) => setNewHighlightDesc(e.target.value)}
                      placeholder="Keterangan singkat di bawah judul"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddHighlight}
                      className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Mini Preview Column */}
          <div className="xl:col-span-5 space-y-3 xl:sticky xl:top-20">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                Pratinjau Langsung Dasbor Depan
              </span>
              <span className="text-[11px] text-slate-500">
                Tema: {activePortalTheme.label}
              </span>
            </div>

            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-[#f8fafc] shadow-sm grid grid-cols-1 sm:grid-cols-12 min-h-[420px]">
              {/* Left Showcase Preview */}
              <div
                className={`sm:col-span-6 relative overflow-hidden p-4 flex flex-col justify-between text-slate-100 ${activePortalTheme.fallbackBg}`}
              >
                {portal.showBackdropPhoto && !previewImgError && (
                  <img
                    src={previewHeroSrc}
                    alt="Pratinjau Latar Portal"
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewImgError(true)}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
                <div
                  className={`absolute inset-0 ${activePortalTheme.scrimClass}`}
                  aria-hidden="true"
                />

                <div className="relative z-10 flex items-center gap-2">
                  {portal.showSchoolLogo && schoolSettings?.logoSekolahDataUrl ? (
                    <div className="w-7 h-7 rounded bg-white/95 p-0.5 flex items-center justify-center shrink-0">
                      <img
                        src={schoolSettings.logoSekolahDataUrl}
                        alt="Logo"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="w-7 h-7 rounded border border-white/25 bg-white/10 flex items-center justify-center shrink-0">
                      <Building2 className={`w-3.5 h-3.5 ${activePortalTheme.accentText}`} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-200 truncate">
                      {previewSchoolName}
                    </div>
                    <div className="text-[8px] text-slate-300 font-mono-num">
                      NPSN {previewNpsn} · TA {previewYear}
                    </div>
                  </div>
                </div>

                <div className="relative z-10 my-4 space-y-2.5">
                  <div
                    className={`text-[8px] font-semibold uppercase tracking-[0.14em] ${activePortalTheme.accentText}`}
                  >
                    {portal.kickerText}
                  </div>
                  <div className="text-sm font-display font-bold text-white leading-snug">
                    {portal.headline}
                  </div>
                  {portal.description && (
                    <p className="text-[9px] text-slate-200/90 leading-relaxed line-clamp-3">
                      {portal.description}
                    </p>
                  )}

                  {(portal.announcementTitle?.trim() || portal.announcementText?.trim()) && (
                    <div className="rounded-lg border border-white/20 bg-white/10 p-2 space-y-0.5">
                      <div
                        className={`text-[9px] font-semibold flex items-center gap-1 ${activePortalTheme.accentText}`}
                      >
                        <Megaphone className="w-2.5 h-2.5" />
                        <span>{portal.announcementTitle || 'Pengumuman'}</span>
                      </div>
                      {portal.announcementText && (
                        <div className="text-[8px] text-slate-100 line-clamp-2">
                          {portal.announcementText}
                        </div>
                      )}
                    </div>
                  )}

                  {portal.showHighlights && portal.highlights.length > 0 && (
                    <div className="border-t border-white/15 pt-2.5 space-y-1.5">
                      {portal.highlights.slice(0, 3).map((hl, i) => (
                        <div key={hl.id} className="flex items-start gap-1.5">
                          <span
                            className={`font-mono-num text-[9px] font-semibold ${activePortalTheme.accentText}`}
                          >
                            {String(i + 1).padStart(2, '0')}.
                          </span>
                          <div className="text-[9px] font-semibold text-white leading-tight truncate">
                            {hl.title}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="relative z-10 border-t border-white/15 pt-2 text-[8px] text-slate-300 truncate">
                  {portal.footerText}
                </div>
              </div>

              {/* Right Mini Form Card Preview */}
              <div className="sm:col-span-6 p-4 flex items-center justify-center bg-[#f8fafc]">
                <div className="w-full bg-white border border-slate-200 rounded-xl p-3.5 space-y-3 shadow-xs">
                  <div>
                    <div className="text-[8px] uppercase tracking-wider text-slate-400">
                      Otentikasi Peran · TA {previewYear}
                    </div>
                    <div className="text-xs font-display font-bold text-slate-900 mt-0.5">
                      {portal.loginTitle}
                    </div>
                    <div className="text-[9px] text-slate-500 leading-snug mt-0.5 line-clamp-2">
                      {portal.loginSubtitle}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {['Bendahara', 'Kepala Sekolah', 'Ketua / PPK', 'Admin Sistem'].map(
                      (r, i) => (
                        <div
                          key={r}
                          className={`p-1.5 rounded-lg border text-[8px] font-semibold ${
                            i === 0
                              ? activePortalTheme.roleActiveCard + ' text-slate-900'
                              : 'border-slate-200 text-slate-500'
                          }`}
                        >
                          {r}
                        </div>
                      )
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-6 rounded border border-slate-200 bg-slate-50" />
                    <div className="h-6 rounded border border-slate-200 bg-slate-50" />
                  </div>
                  <div
                    className={`h-7 rounded-lg flex items-center justify-center gap-1 text-[9px] font-semibold text-white ${activePortalTheme.ctaBtn}`}
                  >
                    <Lock className="w-2.5 h-2.5" />
                    <span>Masuk Portal</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveAll(draft)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Tampilan Login'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Branding & Print Footer */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-sm font-display font-bold text-slate-900">
            2. Judul Aplikasi Sidebar & Catatan Kaki Kwitansi Cetak
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Nama / Judul Aplikasi di Sidebar
            </label>
            <input
              type="text"
              value={draft.appTitle}
              onChange={(e) => setDraft({ ...draft, appTitle: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Catatan Kaki Tambahan pada Kwitansi Cetak (Opsional)
            </label>
            <input
              type="text"
              value={draft.footerCatatanCetak}
              onChange={(e) => setDraft({ ...draft, footerCatatanCetak: e.target.value })}
              placeholder="Contoh: Dokumen ini sah dan dicetak melalui SIM-LPJ SMKN Kiarapedes 2026"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">
              Keterangan Ringkas Aplikasi (Metadata)
            </label>
            <textarea
              rows={2}
              value={draft.appSubtitle}
              onChange={(e) => setDraft({ ...draft, appSubtitle: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* 3. Custom Fields Builder */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-sm font-display font-bold text-slate-900">
            3. Tambah Kolom Isian Baru pada Transaksi & Kwitansi (Custom Fields)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tambahkan field ekstra sesuai kebutuhan pemeriksaan atau format LPJ sekolah (misal: Nomor SPK, Lokasi Gedung, Kode Akun).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="sm:col-span-4">
            <label className="block font-semibold text-slate-700 mb-1">Label Kolom Baru</label>
            <input
              type="text"
              value={fieldLabel}
              onChange={(e) => setFieldLabel(e.target.value)}
              placeholder="Contoh: Nomor SPK / Lokasi Ruang"
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Tipe Input</label>
            <select
              value={fieldType}
              onChange={(e) => setFieldType(e.target.value as 'text' | 'number' | 'date')}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
            >
              <option value="text">Teks</option>
              <option value="number">Angka</option>
              <option value="date">Tanggal</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block font-semibold text-slate-700 mb-1">Contoh Isian (Placeholder)</label>
            <input
              type="text"
              value={fieldPlaceholder}
              onChange={(e) => setFieldPlaceholder(e.target.value)}
              placeholder="Contoh: Ruang Praktik TKJ"
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-3 flex flex-col gap-1.5">
            <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={fieldShowInReceipt}
                onChange={(e) => setFieldShowInReceipt(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Tampilkan di Kwitansi Cetak</span>
            </label>
            <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={fieldRequired}
                onChange={(e) => setFieldRequired(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Wajib diisi Bendahara</span>
            </label>
            <button
              type="button"
              onClick={handleAddCustomField}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg mt-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Kolom</span>
            </button>
          </div>
        </div>

        {draft.customFields.length === 0 ? (
          <div className="text-xs text-slate-500 py-3">
            Belum ada kolom tambahan khusus. Gunakan form di atas jika memerlukan isian tambahan pada transaksi.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2 font-semibold">Label Kolom</th>
                  <th className="px-3 py-2 font-semibold">Tipe</th>
                  <th className="px-3 py-2 font-semibold">Wajib</th>
                  <th className="px-3 py-2 font-semibold">Tampil di Kwitansi</th>
                  <th className="px-3 py-2 font-semibold text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {draft.customFields.map((cf) => (
                  <tr key={cf.id}>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      {cf.label}
                      {cf.placeholder && (
                        <span className="block text-[11px] font-normal text-slate-500">
                          Contoh: {cf.placeholder}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono-num uppercase text-slate-700">{cf.type}</td>
                    <td className="px-3 py-2.5">{cf.required ? 'Ya' : 'Opsional'}</td>
                    <td className="px-3 py-2.5">{cf.showInReceipt ? 'Tercetak' : 'Internal saja'}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomField(cf.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                        title="Hapus kolom"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4, 5, 6. Extra Units, Worker Roles & Custom Transaction Types */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900">
              4. Satuan Material / Barang Tambahan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tambahkan satuan baru di luar pilihan bawaan (Sak, Batang, m³, Kg, Unit, HOK, dll.).
            </p>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newSatuan}
              onChange={(e) => setNewSatuan(e.target.value)}
              placeholder="Contoh: Rit, Pick-up, Truck, Koli"
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={handleAddSatuan}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
          </div>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
            {draft.extraSatuan.length === 0 ? (
              <div className="p-3 text-xs text-slate-500">Belum ada satuan tambahan.</div>
            ) : (
              draft.extraSatuan.map((sat) => (
                <div key={sat} className="px-3 py-2 flex items-center justify-between text-xs bg-white">
                  <span className="font-medium text-slate-800">{sat}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSatuan(sat)}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900">
              5. Jabatan Tukang / Pekerja Tambahan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tambahkan keahlian/jabatan baru untuk Daftar Penerimaan Honor Tukang.
            </p>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newJabatan}
              onChange={(e) => setNewJabatan(e.target.value)}
              placeholder="Contoh: Mandor Lapangan, Tukang Las"
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={handleAddJabatan}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
          </div>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
            {draft.extraJabatanTukang.length === 0 ? (
              <div className="p-3 text-xs text-slate-500">Belum ada jabatan tukang tambahan.</div>
            ) : (
              draft.extraJabatanTukang.map((jab) => (
                <div key={jab} className="px-3 py-2 flex items-center justify-between text-xs bg-white">
                  <span className="font-medium text-slate-800">{jab}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveJabatan(jab)}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900">
              6. Pilihan Jenis Transaksi Tambahan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tambahkan jenis transaksi kustom agar langsung muncul sebagai saran cepat saat Bendahara mencatat transaksi.
            </p>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newJenisTransaksi}
              onChange={(e) => setNewJenisTransaksi(e.target.value)}
              placeholder="Contoh: Konsumsi Rapat, Ongkos Angkut"
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={handleAddJenisTransaksi}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
          </div>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
            {(draft.extraJenisTransaksi || []).length === 0 ? (
              <div className="p-3 text-xs text-slate-500">Belum ada jenis transaksi tambahan.</div>
            ) : (
              (draft.extraJenisTransaksi || []).map((jenis) => (
                <div key={jenis} className="px-3 py-2 flex items-center justify-between text-xs bg-white">
                  <span className="font-medium text-slate-800">{jenis}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveJenisTransaksi(jenis)}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 7. Menu Labels & Visibility */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-sm font-display font-bold text-slate-900">
            7. Penyesuaian Nama Menu & Akses Modul Non-Admin
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ganti nama menu di sidebar atau sembunyikan modul sementara dari Bendahara, Kepala Sekolah, dan Ketua.
          </p>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Nama Bawaan</th>
                <th className="px-3 py-2.5 font-semibold">Label Kustom Sidebar</th>
                <th className="px-3 py-2.5 font-semibold text-right">Tampilan Non-Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {CUSTOMIZABLE_MENUS.map((m) => {
                const isHidden = draft.hiddenMenusForNonAdmin.includes(m.id);
                return (
                  <tr key={m.id}>
                    <td className="px-3 py-2.5 font-medium text-slate-700">{m.defaultLabel}</td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={draft.menuLabels[m.id] || ''}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            menuLabels: { ...draft.menuLabels, [m.id]: e.target.value },
                          })
                        }
                        placeholder={m.defaultLabel}
                        className="w-full max-w-xs px-2.5 py-1.5 border border-slate-300 rounded"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {m.lockVisible ? (
                        <span className="text-[11px] text-slate-400">Selalu Tampil</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleMenuHidden(m.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold ${
                            isHidden
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isHidden ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Disembunyikan</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Ditampilkan</span>
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveAll(draft)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Semua Perubahan Aplikasi'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
