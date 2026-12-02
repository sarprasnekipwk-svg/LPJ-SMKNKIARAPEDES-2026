import React, { useState, useEffect, useMemo } from 'react';
import {
  Save,
  Plus,
  Trash2,
  Upload,
  RotateCcw,
  CheckCircle2,
  ImagePlus,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  ChevronRight,
  ListTree,
  ShieldCheck,
  Laptop,
  Copy,
  Check,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  AppCustomization,
  RabCategory,
  RabSubItem,
  SchoolSettings,
  TransactionRecord,
} from '../types/lpj';
import { APP_VERSION } from '../config/version';
import { buildLpjSnapshotPayload } from '../utils/googleDriveSync';
import { GoogleDriveSyncPanel } from './GoogleDriveSyncPanel';
import {
  compressImageToDataUrl,
  formatRupiah,
  getTransactionBreakdown,
} from '../utils/formatters';

interface SettingsViewProps {
  settings: SchoolSettings;
  appCustomization: AppCustomization;
  rabCategories: RabCategory[];
  transactions: TransactionRecord[];
  driveUser: User | null;
  driveAccessToken: string | null;
  onDriveSignIn: () => Promise<void>;
  onDriveSignOut: () => Promise<void>;
  hasUnsyncedAdminChanges: boolean;
  lastDriveSyncAt: string | null;
  onDriveSyncCompleted: (syncedAtIso: string) => void;
  syncedByName?: string;
  onSaveSettings: (s: SchoolSettings) => void;
  onSaveRab: (rabs: RabCategory[]) => void;
  onRestoreBackup: (data: {
    settings?: SchoolSettings;
    appCustomization?: AppCustomization;
    rabCategories?: RabCategory[];
    transactions?: TransactionRecord[];
  }) => Promise<void> | void;
  onResetToSample: () => void;
  onClearAllTransactions: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  appCustomization,
  rabCategories,
  transactions,
  driveUser,
  driveAccessToken,
  onDriveSignIn,
  onDriveSignOut,
  hasUnsyncedAdminChanges,
  lastDriveSyncAt,
  onDriveSyncCompleted,
  syncedByName,
  onSaveSettings,
  onSaveRab,
  onRestoreBackup,
  onResetToSample,
  onClearAllTransactions,
}) => {
  const [formSettings, setFormSettings] = useState<SchoolSettings>(settings);
  const [formRab, setFormRab] = useState<RabCategory[]>(rabCategories);
  const [savedNotice, setSavedNotice] = useState('');

  // Quick-add RAB menu form state
  const [newRabKode, setNewRabKode] = useState('');
  const [newRabNama, setNewRabNama] = useState('');
  const [newRabPagu, setNewRabPagu] = useState('');

  // Expandable sub-pekerjaan state & quick-add drafts per RAB category
  const [expandedRabIds, setExpandedRabIds] = useState<Record<string, boolean>>({});
  const [subDrafts, setSubDrafts] = useState<
    Record<string, { kode: string; nama: string; pagu: string }>
  >({});
  const [localUrls, setLocalUrls] = useState<string[]>([]);
  const [copiedUrl, setCopiedUrl] = useState<string>('');

  useEffect(() => {
    setFormSettings(settings);
  }, [settings]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.localUrls)) {
          setLocalUrls(d.localUrls);
        }
      })
      .catch(() => {
        // Ignore
      });
  }, []);

  const handleCopyAccessUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      window.setTimeout(() => setCopiedUrl(''), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  useEffect(() => {
    setFormRab(rabCategories);
  }, [rabCategories]);

  const { rabRealisasiMap, subRealisasiMap } = useMemo(() => {
    const rabMap: Record<string, { spent: number; count: number }> = {};
    const subMap: Record<string, { spent: number; count: number }> = {};
    transactions.forEach((tx) => {
      if (tx.direction !== 'PENGELUARAN') return;
      const bd = getTransactionBreakdown(tx);
      if (!rabMap[tx.rabCategoryId]) {
        rabMap[tx.rabCategoryId] = { spent: 0, count: 0 };
      }
      rabMap[tx.rabCategoryId].spent += bd.bruto;
      rabMap[tx.rabCategoryId].count += 1;

      if (tx.rabSubItemId) {
        if (!subMap[tx.rabSubItemId]) {
          subMap[tx.rabSubItemId] = { spent: 0, count: 0 };
        }
        subMap[tx.rabSubItemId].spent += bd.bruto;
        subMap[tx.rabSubItemId].count += 1;
      }
    });
    return { rabRealisasiMap: rabMap, subRealisasiMap: subMap };
  }, [transactions]);

  const RAB_PRESETS = [
    { kode: 'A.1', nama: 'Renovasi RPS (Ruang Praktik Siswa)' },
    { kode: 'A.4', nama: 'Pemeliharaan Lingkungan & Halaman Sekolah' },
    { kode: 'A.3', nama: 'Pengecatan Gedung & Ruang Belajar' },
    { kode: 'A.2', nama: 'Renovasi Ruang Kelas' },
    { kode: 'A.6', nama: 'Perbaikan Sanitasi & Toilet Sekolah' },
    { kode: 'A.7', nama: 'Instalasi Listrik, Air & Jaringan' },
    { kode: 'A.8', nama: 'Pengadaan & Perbaikan Meubelair' },
    { kode: 'B.1', nama: 'Upah Tenaga Kerja & Tukang Konstruksi' },
    { kode: 'C.1', nama: 'Administrasi, ATK & Pelaporan LPJ' },
  ];

  const showNotice = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(''), 3500);
  };

  const handleSettingsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(formSettings);
    showNotice('Identitas sekolah, logo kop surat, penandatangan, dan tarif pajak default berhasil disimpan.');
  };

  const handleLogoUpload = async (
    field: 'logoDinasDataUrl' | 'logoSekolahDataUrl',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 360, true);
      const updated = { ...formSettings, [field]: dataUrl };
      setFormSettings(updated);
      onSaveSettings(updated);
      showNotice(
        field === 'logoDinasDataUrl'
          ? 'Logo Dinas berhasil diunggah dan diterapkan ke Kop Surat.'
          : 'Logo Sekolah berhasil diunggah dan diterapkan ke Kop Surat.'
      );
    } catch {
      showNotice('Gagal memproses gambar logo. Gunakan format PNG atau JPG.');
    }
  };

  const handleRemoveLogo = (field: 'logoDinasDataUrl' | 'logoSekolahDataUrl') => {
    const updated = { ...formSettings, [field]: '' };
    setFormSettings(updated);
    onSaveSettings(updated);
    showNotice('Logo berhasil dihapus dari Kop Surat.');
  };

  const handleRabSave = () => {
    onSaveRab(formRab);
    showNotice('Daftar menu & pagu anggaran RAB berhasil disimpan ke sistem.');
  };

  const handleAddNewRab = (e: React.FormEvent) => {
    e.preventDefault();
    const nama = newRabNama.trim();
    if (!nama) return;
    const kode = newRabKode.trim() || `D.${formRab.length + 1}`;
    const pagu = Math.max(0, parseFloat(newRabPagu) || 0);
    const newId = `rab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextList: RabCategory[] = [
      ...formRab,
      {
        id: newId,
        kode,
        nama,
        paguAnggaran: pagu,
        subPekerjaan: [],
      },
    ];
    setFormRab(nextList);
    onSaveRab(nextList);
    setExpandedRabIds((prev) => ({ ...prev, [newId]: true }));
    setNewRabKode('');
    setNewRabNama('');
    setNewRabPagu('');
    showNotice(`Menu RAB "${kode} — ${nama}" ditambahkan. Anda dapat menambahkan sub-pekerjaannya di bawah.`);
  };

  const handleAddPresetRab = (preset: { kode: string; nama: string }) => {
    const alreadyExists = formRab.some(
      (r) => r.nama.trim().toLowerCase() === preset.nama.trim().toLowerCase()
    );
    if (alreadyExists) {
      showNotice(`Menu "${preset.nama}" sudah ada di daftar RAB Anda.`);
      return;
    }
    const codeInUse = formRab.some(
      (r) => r.kode.trim().toLowerCase() === preset.kode.toLowerCase()
    );
    const assignedKode = codeInUse ? `D.${formRab.length + 1}` : preset.kode;
    const newId = `rab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextList: RabCategory[] = [
      ...formRab,
      {
        id: newId,
        kode: assignedKode,
        nama: preset.nama,
        paguAnggaran: 0,
        subPekerjaan: [],
      },
    ];
    setFormRab(nextList);
    onSaveRab(nextList);
    setExpandedRabIds((prev) => ({ ...prev, [newId]: true }));
    showNotice(`Menu "${assignedKode} — ${preset.nama}" ditambahkan. Silakan isi pagu dan sub-pekerjaannya.`);
  };

  const handleMoveRab = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= formRab.length) return;
    const next = [...formRab];
    const [item] = next.splice(index, 1);
    next.splice(targetIdx, 0, item);
    setFormRab(next);
  };

  const toggleExpandRab = (rabId: string) => {
    setExpandedRabIds((prev) => ({ ...prev, [rabId]: !prev[rabId] }));
  };

  const toggleExpandAllRab = () => {
    const anyCollapsed = formRab.some((r) => !expandedRabIds[r.id]);
    const next: Record<string, boolean> = {};
    formRab.forEach((r) => {
      next[r.id] = anyCollapsed;
    });
    setExpandedRabIds(next);
  };

  const updateSubDraft = (
    rabId: string,
    field: 'kode' | 'nama' | 'pagu',
    value: string
  ) => {
    setSubDrafts((prev) => ({
      ...prev,
      [rabId]: {
        kode: prev[rabId]?.kode || '',
        nama: prev[rabId]?.nama || '',
        pagu: prev[rabId]?.pagu || '',
        [field]: value,
      },
    }));
  };

  const handleAddSubItem = (rab: RabCategory) => {
    const draft = subDrafts[rab.id] || { kode: '', nama: '', pagu: '' };
    const nama = draft.nama.trim();
    if (!nama) return;
    const currentSubs = rab.subPekerjaan || [];
    const kode = draft.kode.trim() || `${rab.kode}.${currentSubs.length + 1}`;
    const pagu = Math.max(0, parseFloat(draft.pagu) || 0);
    const newSub: RabSubItem = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kode,
      nama,
      paguAnggaran: pagu,
    };
    const nextList = formRab.map((r) =>
      r.id === rab.id
        ? { ...r, subPekerjaan: [...(r.subPekerjaan || []), newSub] }
        : r
    );
    setFormRab(nextList);
    onSaveRab(nextList);
    setSubDrafts((prev) => ({ ...prev, [rab.id]: { kode: '', nama: '', pagu: '' } }));
    setExpandedRabIds((prev) => ({ ...prev, [rab.id]: true }));
    showNotice(`Sub-pekerjaan "${kode} — ${nama}" ditambahkan ke ${rab.kode}.`);
  };

  const handleUpdateSubItem = (
    rabId: string,
    subId: string,
    patch: Partial<RabSubItem>
  ) => {
    setFormRab((prev) =>
      prev.map((r) =>
        r.id === rabId
          ? {
              ...r,
              subPekerjaan: (r.subPekerjaan || []).map((s) =>
                s.id === subId ? { ...s, ...patch } : s
              ),
            }
          : r
      )
    );
  };

  const handleMoveSubItem = (rabId: string, subIndex: number, direction: -1 | 1) => {
    setFormRab((prev) =>
      prev.map((r) => {
        if (r.id !== rabId) return r;
        const subs = [...(r.subPekerjaan || [])];
        const targetIdx = subIndex + direction;
        if (targetIdx < 0 || targetIdx >= subs.length) return r;
        const [item] = subs.splice(subIndex, 1);
        subs.splice(targetIdx, 0, item);
        return { ...r, subPekerjaan: subs };
      })
    );
  };

  const handleDeleteSubItem = (rab: RabCategory, sub: RabSubItem) => {
    const nextList = formRab.map((r) =>
      r.id === rab.id
        ? {
            ...r,
            subPekerjaan: (r.subPekerjaan || []).filter((s) => s.id !== sub.id),
          }
        : r
    );
    setFormRab(nextList);
    onSaveRab(nextList);
    showNotice(`Sub-pekerjaan "${sub.kode} — ${sub.nama}" dihapus.`);
  };

  const handleSyncParentPaguFromSubs = (rabId: string) => {
    const nextList = formRab.map((r) => {
      if (r.id !== rabId) return r;
      const sumSubs = (r.subPekerjaan || []).reduce(
        (sum, s) => sum + (Number(s.paguAnggaran) || 0),
        0
      );
      return { ...r, paguAnggaran: sumSubs };
    });
    setFormRab(nextList);
    onSaveRab(nextList);
    showNotice('Pagu menu induk disesuaikan dengan total pagu sub-pekerjaan.');
  };

  const handleExportJson = () => {
    const payload = buildLpjSnapshotPayload({
      settings,
      appCustomization,
      rabCategories,
      transactions,
      syncedBy: syncedByName,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SIM-LPJ-SMKN-Kiarapedes-${settings.tahunAnggaran}-v${APP_VERSION}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportJsonFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}')) as Record<string, unknown>;
        const nextSettings = (parsed.schoolSettings || parsed.settings) as
          | SchoolSettings
          | undefined;
        const nextCustom = parsed.appCustomization as AppCustomization | undefined;
        const nextRab = Array.isArray(parsed.rabCategories)
          ? (parsed.rabCategories as RabCategory[])
          : undefined;
        const nextTx = Array.isArray(parsed.transactions)
          ? (parsed.transactions as TransactionRecord[])
          : undefined;
        if (!nextSettings && !nextCustom && !nextRab && !nextTx) {
          showNotice('File JSON tidak berisi data SIM-LPJ yang dikenali.');
          return;
        }
        await onRestoreBackup({
          settings: nextSettings,
          appCustomization: nextCustom,
          rabCategories: nextRab,
          transactions: nextTx,
        });
        if (nextSettings) setFormSettings(nextSettings);
        if (nextRab) setFormRab(nextRab);
        showNotice('Data backup LPJ lengkap (beserta tampilan & pengaturan) berhasil dipulihkan.');
      } catch {
        showNotice('File JSON backup tidak valid.');
      }
    };
    reader.readAsText(file);
  };

  const totalPagu = formRab.reduce((s, r) => s + (Number(r.paguAnggaran) || 0), 0);

  return (
    <div className="space-y-6">
      <div className="p-4 bg-slate-900 text-slate-100 rounded-xl flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed">
          <div className="font-display font-bold text-white">
            Pengaturan & Pagu RAB Terkunci Khusus Admin
          </div>
          <p className="text-slate-300 mt-0.5">
            Hanya akun dengan peran <span className="font-semibold text-white">Admin Sistem</span> yang dapat mengubah identitas sekolah, logo kop surat, pejabat penandatangan, menu RAB, maupun memulihkan data. Gunakan tautan resmi aplikasi agar pengaturan tersimpan konsisten di browser ini, dan unduh arsip <span className="font-mono-num text-teal-300">.JSON</span> di bagian bawah sebagai cadangan antar-perangkat.
          </p>
        </div>
      </div>

      {savedNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Identitas Sekolah & Pejabat Penandatangan */}
      <form
        onSubmit={handleSettingsSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900">
              Identitas Sekolah, Pejabat Penandatangan & Tarif Pajak Default
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Seluruh data di bawah ini otomatis muncul pada Kop Surat, Kwitansi, dan Laporan BKU siap cetak.
            </p>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>Simpan Pengaturan</span>
          </button>
        </div>

        {/* Upload Logo Dinas & Logo Sekolah untuk Kop Surat */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
          {/* Logo Dinas */}
          <div className="flex items-center gap-4 bg-white border border-slate-200 rounded-lg p-3">
            <div className="w-16 h-16 border border-slate-200 rounded-lg bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
              {formSettings.logoDinasDataUrl ? (
                <img
                  src={formSettings.logoDinasDataUrl}
                  alt="Preview Logo Dinas"
                  className="w-full h-full object-contain p-1"
                />
              ) : (
                <ImagePlus className="w-6 h-6 text-slate-400" />
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="text-xs font-bold text-slate-900">Logo Dinas / Pemda (Kop Kiri)</div>
              <p className="text-[11px] text-slate-500">
                Format PNG/JPG. Tampil di sisi kiri kop surat laporan & kwitansi.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded cursor-pointer">
                  <Upload className="w-3 h-3" />
                  <span>{formSettings.logoDinasDataUrl ? 'Ganti Logo Dinas' : 'Unggah Logo Dinas'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleLogoUpload('logoDinasDataUrl', e)}
                    className="hidden"
                  />
                </label>
                {formSettings.logoDinasDataUrl && (
                  <button
                    type="button"
                    onClick={() => handleRemoveLogo('logoDinasDataUrl')}
                    className="px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 rounded"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Logo Sekolah */}
          <div className="flex items-center gap-4 bg-white border border-slate-200 rounded-lg p-3">
            <div className="w-16 h-16 border border-slate-200 rounded-lg bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
              {formSettings.logoSekolahDataUrl ? (
                <img
                  src={formSettings.logoSekolahDataUrl}
                  alt="Preview Logo Sekolah"
                  className="w-full h-full object-contain p-1"
                />
              ) : (
                <ImagePlus className="w-6 h-6 text-slate-400" />
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="text-xs font-bold text-slate-900">Logo Sekolah (Kop Kanan)</div>
              <p className="text-[11px] text-slate-500">
                Logo {formSettings.namaSekolah}. Tampil di sisi kanan kop surat resmi.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded cursor-pointer">
                  <Upload className="w-3 h-3" />
                  <span>{formSettings.logoSekolahDataUrl ? 'Ganti Logo Sekolah' : 'Unggah Logo Sekolah'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleLogoUpload('logoSekolahDataUrl', e)}
                    className="hidden"
                  />
                </label>
                {formSettings.logoSekolahDataUrl && (
                  <button
                    type="button"
                    onClick={() => handleRemoveLogo('logoSekolahDataUrl')}
                    className="px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 rounded"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Nama Sekolah</label>
            <input
              type="text"
              value={formSettings.namaSekolah}
              onChange={(e) => setFormSettings({ ...formSettings, namaSekolah: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">NPSN</label>
            <input
              type="text"
              value={formSettings.npsn}
              onChange={(e) => setFormSettings({ ...formSettings, npsn: e.target.value })}
              className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tahun Anggaran</label>
            <input
              type="text"
              value={formSettings.tahunAnggaran}
              onChange={(e) => setFormSettings({ ...formSettings, tahunAnggaran: e.target.value })}
              className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Instansi Induk (Kop Surat)</label>
            <input
              type="text"
              value={formSettings.instansiInduk}
              onChange={(e) => setFormSettings({ ...formSettings, instansiInduk: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tempat Tanda Tangan</label>
            <input
              type="text"
              value={formSettings.tempatTandaTangan}
              onChange={(e) =>
                setFormSettings({ ...formSettings, tempatTandaTangan: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Alamat Lengkap Sekolah</label>
            <input
              type="text"
              value={formSettings.alamatSekolah}
              onChange={(e) => setFormSettings({ ...formSettings, alamatSekolah: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Telepon & Email</label>
            <input
              type="text"
              value={formSettings.teleponEmail}
              onChange={(e) => setFormSettings({ ...formSettings, teleponEmail: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Nama Program Revitalisasi</label>
            <input
              type="text"
              value={formSettings.namaProgram}
              onChange={(e) => setFormSettings({ ...formSettings, namaProgram: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Sumber Dana</label>
            <input
              type="text"
              value={formSettings.sumberDana}
              onChange={(e) => setFormSettings({ ...formSettings, sumberDana: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Nama Bank Penyalur</label>
            <input
              type="text"
              value={formSettings.namaBank}
              onChange={(e) => setFormSettings({ ...formSettings, namaBank: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Nomor Rekening Sekolah</label>
            <input
              type="text"
              value={formSettings.nomorRekeningSekolah}
              onChange={(e) =>
                setFormSettings({ ...formSettings, nomorRekeningSekolah: e.target.value })
              }
              className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        {/* Pejabat */}
        <div className="pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="font-bold text-slate-800">Kepala Sekolah (Penanggung Jawab)</div>
            <input
              type="text"
              value={formSettings.kepalaSekolahNama}
              onChange={(e) =>
                setFormSettings({ ...formSettings, kepalaSekolahNama: e.target.value })
              }
              placeholder="Nama & Gelar"
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
            />
            <input
              type="text"
              value={formSettings.kepalaSekolahNip}
              onChange={(e) =>
                setFormSettings({ ...formSettings, kepalaSekolahNip: e.target.value })
              }
              placeholder="NIP"
              className="w-full px-2.5 py-1.5 bg-white font-mono-num border border-slate-300 rounded"
            />
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="font-bold text-slate-800">Bendahara Pengeluaran Revit</div>
            <input
              type="text"
              value={formSettings.bendaharaNama}
              onChange={(e) => setFormSettings({ ...formSettings, bendaharaNama: e.target.value })}
              placeholder="Nama & Gelar"
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
            />
            <input
              type="text"
              value={formSettings.bendaharaNip}
              onChange={(e) => setFormSettings({ ...formSettings, bendaharaNip: e.target.value })}
              placeholder="NIP"
              className="w-full px-2.5 py-1.5 bg-white font-mono-num border border-slate-300 rounded"
            />
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="font-bold text-slate-800">Ketua Pelaksana / PPK</div>
            <input
              type="text"
              value={formSettings.ppkNama}
              onChange={(e) => setFormSettings({ ...formSettings, ppkNama: e.target.value })}
              placeholder="Nama & Gelar"
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
            />
            <input
              type="text"
              value={formSettings.ppkNip}
              onChange={(e) => setFormSettings({ ...formSettings, ppkNip: e.target.value })}
              placeholder="NIP"
              className="w-full px-2.5 py-1.5 bg-white font-mono-num border border-slate-300 rounded"
            />
          </div>
        </div>

        {/* Tarif Pajak Default */}
        <div className="pt-4 border-t border-slate-200">
          <div className="text-xs font-bold text-slate-800 mb-3">
            Tarif Pajak Default (%) untuk Input Transaksi Baru
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div>
              <label className="block text-slate-600 mb-1">PPN (%)</label>
              <input
                type="number"
                step="0.1"
                value={formSettings.defaultPpnRate}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, defaultPpnRate: parseFloat(e.target.value) || 0 })
                }
                className="w-full px-2.5 py-1.5 font-mono-num border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">PPh 21 (%)</label>
              <input
                type="number"
                step="0.5"
                value={formSettings.defaultPph21Rate}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, defaultPph21Rate: parseFloat(e.target.value) || 0 })
                }
                className="w-full px-2.5 py-1.5 font-mono-num border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">PPh 22 NPWP (%)</label>
              <input
                type="number"
                step="0.5"
                value={formSettings.defaultPph22NpwpRate}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    defaultPph22NpwpRate: parseFloat(e.target.value) || 0,
                  })
                }
                className="w-full px-2.5 py-1.5 font-mono-num border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">PPh 22 Non-NPWP (%)</label>
              <input
                type="number"
                step="0.5"
                value={formSettings.defaultPph22NonNpwpRate}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    defaultPph22NonNpwpRate: parseFloat(e.target.value) || 0,
                  })
                }
                className="w-full px-2.5 py-1.5 font-mono-num border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">PPh 23 NPWP (%)</label>
              <input
                type="number"
                step="0.5"
                value={formSettings.defaultPph23NpwpRate}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    defaultPph23NpwpRate: parseFloat(e.target.value) || 0,
                  })
                }
                className="w-full px-2.5 py-1.5 font-mono-num border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">PPh 23 Non-NPWP (%)</label>
              <input
                type="number"
                step="0.5"
                value={formSettings.defaultPph23NonNpwpRate}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    defaultPph23NonNpwpRate: parseFloat(e.target.value) || 0,
                  })
                }
                className="w-full px-2.5 py-1.5 font-mono-num border border-slate-300 rounded"
              />
            </div>
          </div>
        </div>
      </form>

      {/* RAB Budget Allocation & Menu Management */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900">
              Pengaturan Menu, Sub-Pekerjaan & Pagu RAB {settings.tahunAnggaran}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tambahkan menu utama RAB dan rincian sub-pekerjaannya agar pelaporan lebih terperinci. Total Pagu:{' '}
              <span className="font-mono-num font-bold text-slate-900">{formatRupiah(totalPagu)}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleExpandAllRab}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <ListTree className="w-3.5 h-3.5" />
              <span>
                {formRab.some((r) => !expandedRabIds[r.id])
                  ? 'Buka Semua Sub-Pekerjaan'
                  : 'Tutup Semua Sub-Pekerjaan'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleRabSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Semua Perubahan RAB</span>
            </button>
          </div>
        </div>

        {/* Form Tambah Menu RAB Baru */}
        <form
          onSubmit={handleAddNewRab}
          className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
        >
          <div className="text-xs font-bold text-slate-900">
            Tambah Menu / Pos Pekerjaan RAB Baru
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end">
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Kode Pos</label>
              <input
                type="text"
                value={newRabKode}
                onChange={(e) => setNewRabKode(e.target.value)}
                placeholder={`D.${formRab.length + 1}`}
                className="w-full px-3 py-2 bg-white font-mono-num border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="block font-medium text-slate-700 mb-1">
                Nama Menu / Pekerjaan RAB
              </label>
              <input
                type="text"
                value={newRabNama}
                onChange={(e) => setNewRabNama(e.target.value)}
                required
                placeholder="Misal: Renovasi RPS, Pemeliharaan Lingkungan, Pengecatan"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block font-medium text-slate-700 mb-1">Pagu Anggaran (Rp)</label>
              <input
                type="number"
                min="0"
                step="10000"
                value={newRabPagu}
                onChange={(e) => setNewRabPagu(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 bg-white text-right font-mono-num border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Menu</span>
              </button>
            </div>
          </div>

          {/* 1-Click School Work Presets */}
          <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
            <div className="text-[11px] font-medium text-slate-600">
              Tambah Cepat Menu Umum Sekolah (1 Klik):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {RAB_PRESETS.map((preset) => {
                const exists = formRab.some(
                  (r) => r.nama.trim().toLowerCase() === preset.nama.trim().toLowerCase()
                );
                return (
                  <button
                    key={preset.nama}
                    type="button"
                    disabled={exists}
                    onClick={() => handleAddPresetRab(preset)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                      exists
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-default'
                        : 'bg-white text-teal-800 border-teal-300 hover:bg-teal-50'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>{preset.nama}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </form>

        {/* Tabel Daftar Menu RAB + Sub-Pekerjaan */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-2 py-2.5 w-24 text-center">Sub / Urut</th>
                <th className="px-3 py-2.5 w-24">Kode</th>
                <th className="px-3 py-2.5">Nama Menu & Sub-Pekerjaan RAB</th>
                <th className="px-3 py-2.5 w-44 text-right">Pagu Anggaran (Rp)</th>
                <th className="px-3 py-2.5 w-36 text-right">Terpakai</th>
                <th className="px-3 py-2.5 w-12 text-center">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {formRab.map((rab, idx) => {
                const usage = rabRealisasiMap[rab.id];
                const hasTx = Boolean(usage && usage.count > 0);
                const subs = rab.subPekerjaan || [];
                const isExpanded = Boolean(expandedRabIds[rab.id]);
                const sumSubsPagu = subs.reduce(
                  (sum, s) => sum + (Number(s.paguAnggaran) || 0),
                  0
                );
                const draft = subDrafts[rab.id] || { kode: '', nama: '', pagu: '' };

                return (
                  <React.Fragment key={rab.id}>
                    <tr className="hover:bg-slate-50/60 bg-white">
                      <td className="px-2 py-2 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => toggleExpandRab(rab.id)}
                            className={`p-1 rounded transition-colors ${
                              isExpanded
                                ? 'bg-teal-50 text-teal-800'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                            title={
                              isExpanded
                                ? 'Tutup rincian sub-pekerjaan'
                                : 'Buka & kelola sub-pekerjaan'
                            }
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveRab(idx, -1)}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 rounded"
                            title="Geser ke atas"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === formRab.length - 1}
                            onClick={() => handleMoveRab(idx, 1)}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 rounded"
                            title="Geser ke bawah"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={rab.kode}
                          onChange={(e) =>
                            setFormRab((prev) =>
                              prev.map((r) => (r.id === rab.id ? { ...r, kode: e.target.value } : r))
                            )
                          }
                          className="w-full px-2.5 py-1.5 font-mono-num font-semibold border border-slate-300 rounded"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={rab.nama}
                          onChange={(e) =>
                            setFormRab((prev) =>
                              prev.map((r) => (r.id === rab.id ? { ...r, nama: e.target.value } : r))
                            )
                          }
                          className="w-full px-2.5 py-1.5 font-semibold text-slate-900 border border-slate-300 rounded"
                        />
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => toggleExpandRab(rab.id)}
                            className="font-medium text-teal-700 hover:text-teal-800 hover:underline"
                          >
                            {isExpanded
                              ? `Sembunyikan Sub-Pekerjaan (${subs.length})`
                              : subs.length > 0
                                ? `Kelola ${subs.length} Sub-Pekerjaan`
                                : '+ Tambah Sub-Pekerjaan'}
                          </button>
                          {subs.length > 0 && sumSubsPagu !== rab.paguAnggaran && (
                            <span className="text-amber-700">
                              · Total sub: {formatRupiah(sumSubsPagu)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input
                          type="number"
                          min="0"
                          step="10000"
                          value={rab.paguAnggaran}
                          onChange={(e) =>
                            setFormRab((prev) =>
                              prev.map((r) =>
                                r.id === rab.id
                                  ? { ...r, paguAnggaran: parseFloat(e.target.value) || 0 }
                                  : r
                              )
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-right font-mono-num font-semibold border border-slate-300 rounded"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num text-slate-700 whitespace-nowrap align-top">
                        {hasTx ? (
                          <div>
                            <div className="font-semibold text-slate-900">
                              {formatRupiah(usage.spent)}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {usage.count} transaksi
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">Rp 0</span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-center align-top">
                        <button
                          type="button"
                          disabled={formRab.length <= 1 || hasTx}
                          onClick={() => {
                            const next = formRab.filter((r) => r.id !== rab.id);
                            setFormRab(next);
                            onSaveRab(next);
                            showNotice(`Menu RAB "${rab.kode} — ${rab.nama}" dihapus.`);
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded"
                          title={
                            hasTx
                              ? 'Tidak dapat dihapus karena sudah digunakan pada transaksi'
                              : 'Hapus menu RAB'
                          }
                          aria-label="Hapus pos RAB"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-slate-50/90">
                        <td colSpan={6} className="px-4 py-3 border-t border-slate-200">
                          <div className="pl-3 sm:pl-6 border-l-2 border-teal-600 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="text-[11px] font-bold text-slate-800">
                                Sub-Pekerjaan Menu: {rab.kode} — {rab.nama} ({subs.length} item)
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="text-slate-600">
                                  Total Pagu Sub:{' '}
                                  <strong className="font-mono-num text-slate-900">
                                    {formatRupiah(sumSubsPagu)}
                                  </strong>{' '}
                                  / Induk:{' '}
                                  <strong className="font-mono-num text-slate-900">
                                    {formatRupiah(rab.paguAnggaran)}
                                  </strong>
                                </span>
                                {subs.length > 0 && sumSubsPagu !== rab.paguAnggaran && (
                                  <button
                                    type="button"
                                    onClick={() => handleSyncParentPaguFromSubs(rab.id)}
                                    className="px-2 py-0.5 font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded"
                                  >
                                    Samakan Pagu Induk = Total Sub
                                  </button>
                                )}
                              </div>
                            </div>

                            {subs.length > 0 && (
                              <div className="overflow-x-auto bg-white border border-slate-200 rounded-lg">
                                <table className="w-full text-xs text-left">
                                  <thead className="bg-slate-100/80 text-slate-600 border-b border-slate-200">
                                    <tr>
                                      <th className="px-2 py-1.5 w-14 text-center">Urut</th>
                                      <th className="px-2 py-1.5 w-24">Kode Sub</th>
                                      <th className="px-2 py-1.5">Nama Sub-Pekerjaan</th>
                                      <th className="px-2 py-1.5 w-40 text-right">Pagu Sub (Rp)</th>
                                      <th className="px-2 py-1.5 w-32 text-right">Terpakai</th>
                                      <th className="px-2 py-1.5 w-10 text-center">Hapus</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-200">
                                    {subs.map((sub, subIdx) => {
                                      const subUsage = subRealisasiMap[sub.id];
                                      const hasSubTx = Boolean(subUsage && subUsage.count > 0);
                                      return (
                                        <tr key={sub.id} className="hover:bg-slate-50/70">
                                          <td className="px-1.5 py-1.5 text-center whitespace-nowrap">
                                            <div className="inline-flex items-center gap-0.5">
                                              <button
                                                type="button"
                                                disabled={subIdx === 0}
                                                onClick={() => handleMoveSubItem(rab.id, subIdx, -1)}
                                                className="p-0.5 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                                                title="Geser sub ke atas"
                                              >
                                                <ArrowUp className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                disabled={subIdx === subs.length - 1}
                                                onClick={() => handleMoveSubItem(rab.id, subIdx, 1)}
                                                className="p-0.5 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                                                title="Geser sub ke bawah"
                                              >
                                                <ArrowDown className="w-3 h-3" />
                                              </button>
                                            </div>
                                          </td>
                                          <td className="px-1.5 py-1.5">
                                            <input
                                              type="text"
                                              value={sub.kode}
                                              onChange={(e) =>
                                                handleUpdateSubItem(rab.id, sub.id, {
                                                  kode: e.target.value,
                                                })
                                              }
                                              className="w-full px-2 py-1 font-mono-num border border-slate-300 rounded text-xs"
                                            />
                                          </td>
                                          <td className="px-1.5 py-1.5">
                                            <input
                                              type="text"
                                              value={sub.nama}
                                              onChange={(e) =>
                                                handleUpdateSubItem(rab.id, sub.id, {
                                                  nama: e.target.value,
                                                })
                                              }
                                              className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                                            />
                                          </td>
                                          <td className="px-1.5 py-1.5">
                                            <input
                                              type="number"
                                              min="0"
                                              step="10000"
                                              value={sub.paguAnggaran}
                                              onChange={(e) =>
                                                handleUpdateSubItem(rab.id, sub.id, {
                                                  paguAnggaran: parseFloat(e.target.value) || 0,
                                                })
                                              }
                                              className="w-full px-2 py-1 text-right font-mono-num border border-slate-300 rounded text-xs"
                                            />
                                          </td>
                                          <td className="px-2 py-1.5 text-right font-mono-num whitespace-nowrap">
                                            {hasSubTx ? (
                                              <div>
                                                <div className="font-semibold text-slate-900">
                                                  {formatRupiah(subUsage.spent)}
                                                </div>
                                                <div className="text-[10px] text-slate-500">
                                                  {subUsage.count} tx
                                                </div>
                                              </div>
                                            ) : (
                                              <span className="text-slate-400">Rp 0</span>
                                            )}
                                          </td>
                                          <td className="px-1.5 py-1.5 text-center">
                                            <button
                                              type="button"
                                              disabled={hasSubTx}
                                              onClick={() => handleDeleteSubItem(rab, sub)}
                                              className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded"
                                              title={
                                                hasSubTx
                                                  ? 'Tidak dapat dihapus karena sudah dipakai pada transaksi'
                                                  : 'Hapus sub-pekerjaan'
                                              }
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {/* Inline Tambah Sub-Pekerjaan */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end bg-white p-2.5 border border-slate-200 rounded-lg">
                              <div className="sm:col-span-2">
                                <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                                  Kode Sub
                                </label>
                                <input
                                  type="text"
                                  value={draft.kode}
                                  onChange={(e) => updateSubDraft(rab.id, 'kode', e.target.value)}
                                  placeholder={`${rab.kode}.${subs.length + 1}`}
                                  className="w-full px-2 py-1.5 text-xs font-mono-num border border-slate-300 rounded"
                                />
                              </div>
                              <div className="sm:col-span-5">
                                <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                                  Nama Sub-Pekerjaan Baru
                                </label>
                                <input
                                  type="text"
                                  value={draft.nama}
                                  onChange={(e) => updateSubDraft(rab.id, 'nama', e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddSubItem(rab);
                                    }
                                  }}
                                  placeholder={`Contoh: Rincian pekerjaan ${rab.nama}`}
                                  className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                                  Pagu Sub (Rp)
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  step="10000"
                                  value={draft.pagu}
                                  onChange={(e) => updateSubDraft(rab.id, 'pagu', e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddSubItem(rab);
                                    }
                                  }}
                                  placeholder="0"
                                  className="w-full px-2 py-1.5 text-xs text-right font-mono-num border border-slate-300 rounded"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <button
                                  type="button"
                                  onClick={() => handleAddSubItem(rab)}
                                  disabled={!draft.nama.trim()}
                                  className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 disabled:opacity-40 border border-teal-300 rounded whitespace-nowrap"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Tambah Sub</span>
                                </button>
                              </div>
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
      </div>

      {/* Google Drive Primary Storage & Backup Management */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <GoogleDriveSyncPanel
          driveUser={driveUser}
          driveAccessToken={driveAccessToken}
          onDriveSignIn={onDriveSignIn}
          onDriveSignOut={onDriveSignOut}
          settings={settings}
          appCustomization={appCustomization}
          rabCategories={rabCategories}
          transactions={transactions}
          syncedByName={syncedByName}
          hasUnsyncedAdminChanges={hasUnsyncedAdminChanges}
          lastSyncedAt={lastDriveSyncAt}
          onSyncCompleted={onDriveSyncCompleted}
          onRestoreBackup={onRestoreBackup}
          onExportLocalJson={handleExportJson}
          onImportLocalJsonFile={handleImportJsonFile}
        />

        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onResetToSample}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Pengaturan & RAB Bawaan</span>
          </button>

          <button
            type="button"
            onClick={onClearAllTransactions}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Kosongkan Semua Transaksi (Mulai Baru)</span>
          </button>
        </div>
      </div>

      {/* 1-Click Localhost Server & LAN Team Access */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-slate-100 text-slate-700 shrink-0">
            <Laptop className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-display font-bold text-slate-900">
              Server Lokal Laptop (1-Klik) & Berbagi Link Tim Wi-Fi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Siapa pun yang memiliki alamat link aplikasi ini dapat langsung membuka portal dan masuk memakai akun resminya. Untuk menjalankan server permanen gratis di laptop sekolah tanpa coding, cukup klik 2x file <span className="font-mono-num font-semibold text-slate-800">MULAI-SERVER-LOKAL.bat</span> (Windows) atau <span className="font-mono-num font-semibold text-slate-800">MULAI-SERVER-LOKAL.command</span> (Mac) di dalam folder aplikasi.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="font-semibold text-slate-800">
              Link Akses Saat Ini (Bagikan ke Tim)
            </div>
            <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
              <span className="font-mono-num text-[11px] text-slate-700 truncate">
                {typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}
              </span>
              <button
                type="button"
                onClick={() =>
                  handleCopyAccessUrl(
                    typeof window !== 'undefined'
                      ? window.location.origin
                      : 'http://localhost:3000'
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 rounded shrink-0"
              >
                {copiedUrl === (typeof window !== 'undefined' ? window.location.origin : '') ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>Salin</span>
              </button>
            </div>
            {localUrls.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-semibold text-emerald-800">
                  Link Tim Satu Wi-Fi / LAN Terdeteksi:
                </div>
                {localUrls.map((lanUrl) => (
                  <div
                    key={lanUrl}
                    className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-3 py-1.5"
                  >
                    <span className="font-mono-num text-[11px] text-emerald-900 truncate">
                      {lanUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyAccessUrl(lanUrl)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded shrink-0"
                    >
                      {copiedUrl === lanUrl ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>Salin</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-[11px] text-slate-600 leading-relaxed">
            <div className="text-xs font-semibold text-slate-800">
              3 Langkah Pakai di Laptop Sekolah:
            </div>
            <div>
              <strong className="text-slate-800">1.</strong> Unduh kode aplikasi (Download ZIP) lalu ekstrak ke satu folder di laptop.
            </div>
            <div>
              <strong className="text-slate-800">2.</strong> Instal <strong>Node.js LTS</strong> (gratis di nodejs.org) cukup sekali saja.
            </div>
            <div>
              <strong className="text-slate-800">3.</strong> Klik 2x file <span className="font-mono-num font-semibold text-slate-800">MULAI-SERVER-LOKAL.bat</span> — aplikasi langsung memasang komponen otomatis dan membuka <span className="font-mono-num font-semibold text-slate-800">http://localhost:3000</span> di browser.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
