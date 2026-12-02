import React, { useState, useEffect, useCallback } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  RefreshCw,
  UploadCloud,
  DownloadCloud,
  Trash2,
  CheckCircle2,
  AlertCircle,
  LogOut,
  FileJson,
  Download,
  Upload,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  AppCustomization,
  RabCategory,
  SchoolSettings,
  TransactionRecord,
} from '../types/lpj';
import { APP_VERSION, APP_RELEASE_DATE } from '../config/version';
import {
  buildLpjSnapshotPayload,
  createLpjDriveFile,
  DEFAULT_DRIVE_DB_FILENAME,
  deleteLpjDriveFile,
  DriveFilePreference,
  DriveFileSummary,
  listLpjDriveFiles,
  loadDriveFilePreference,
  readLpjDriveFile,
  saveDriveFilePreference,
  updateLpjDriveFile,
} from '../utils/googleDriveSync';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleDriveSyncPanelProps {
  driveUser: User | null;
  driveAccessToken: string | null;
  onDriveSignIn: () => Promise<void>;
  onDriveSignOut: () => Promise<void>;
  settings: SchoolSettings;
  appCustomization: AppCustomization;
  rabCategories: RabCategory[];
  transactions: TransactionRecord[];
  syncedByName?: string;
  hasUnsyncedAdminChanges: boolean;
  lastSyncedAt: string | null;
  onSyncCompleted: (syncedAtIso: string) => void;
  onRestoreBackup: (data: {
    settings?: SchoolSettings;
    appCustomization?: AppCustomization;
    rabCategories?: RabCategory[];
    transactions?: TransactionRecord[];
  }) => Promise<void> | void;
  onExportLocalJson: () => void;
  onImportLocalJsonFile: (file: File) => void;
}

type PendingDriveConfirm =
  | {
      kind: 'CREATE_PRIMARY';
      title: string;
      message: string;
      fileName: string;
    }
  | {
      kind: 'UPDATE_EXISTING';
      title: string;
      message: string;
      file: DriveFileSummary;
    }
  | {
      kind: 'RESTORE_FROM_DRIVE';
      title: string;
      message: string;
      file: DriveFileSummary;
    }
  | {
      kind: 'DELETE_DRIVE_FILE';
      title: string;
      message: string;
      file: DriveFileSummary;
    };

function formatBytes(raw?: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return '-';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export const GoogleDriveSyncPanel: React.FC<GoogleDriveSyncPanelProps> = ({
  driveUser,
  driveAccessToken,
  onDriveSignIn,
  onDriveSignOut,
  settings,
  appCustomization,
  rabCategories,
  transactions,
  syncedByName,
  hasUnsyncedAdminChanges,
  lastSyncedAt,
  onSyncCompleted,
  onRestoreBackup,
  onExportLocalJson,
  onImportLocalJsonFile,
}) => {
  const [driveFiles, setDriveFiles] = useState<DriveFileSummary[]>([]);
  const [selectedPref, setSelectedPref] = useState<DriveFilePreference | null>(() =>
    loadDriveFilePreference()
  );
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmState, setConfirmState] = useState<PendingDriveConfirm | null>(null);

  const flashSuccess = (msg: string) => {
    setStatusMsg(msg);
    setErrorMsg('');
    window.setTimeout(() => setStatusMsg(''), 4500);
  };

  const refreshFiles = useCallback(async () => {
    if (!driveAccessToken) {
      setDriveFiles([]);
      return;
    }
    setLoadingFiles(true);
    setErrorMsg('');
    try {
      const files = await listLpjDriveFiles(driveAccessToken);
      setDriveFiles(files);
      if (files.length > 0) {
        const currentPref = loadDriveFilePreference();
        const matchingPref =
          currentPref && files.find((f) => f.id === currentPref.fileId);
        if (!matchingPref) {
          const defaultFile =
            files.find((f) => f.name === DEFAULT_DRIVE_DB_FILENAME) || files[0];
          const nextPref: DriveFilePreference = {
            fileId: defaultFile.id,
            fileName: defaultFile.name,
            lastSyncedAt: defaultFile.modifiedTime,
          };
          saveDriveFilePreference(nextPref);
          setSelectedPref(nextPref);
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membaca daftar file dari Google Drive.'
      );
    } finally {
      setLoadingFiles(false);
    }
  }, [driveAccessToken]);

  useEffect(() => {
    if (driveAccessToken) {
      refreshFiles();
    } else {
      setDriveFiles([]);
    }
  }, [driveAccessToken, refreshFiles]);

  const primaryDriveFile =
    driveFiles.find((f) => f.id === selectedPref?.fileId) || driveFiles[0] || null;

  const handleConnectClick = async () => {
    setSigningIn(true);
    setErrorMsg('');
    try {
      await onDriveSignIn();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghubungkan akun Google Drive.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleConfirmExecute = async () => {
    if (!confirmState || !driveAccessToken) return;
    setBusyAction(true);
    setErrorMsg('');
    try {
      if (confirmState.kind === 'CREATE_PRIMARY') {
        const snapshot = buildLpjSnapshotPayload({
          settings,
          appCustomization,
          rabCategories,
          transactions,
          syncedBy: syncedByName,
        });
        const created = await createLpjDriveFile(
          driveAccessToken,
          snapshot,
          confirmState.fileName
        );
        const nowIso = new Date().toISOString();
        const nextPref: DriveFilePreference = {
          fileId: created.id,
          fileName: created.name,
          lastSyncedAt: nowIso,
        };
        saveDriveFilePreference(nextPref);
        setSelectedPref(nextPref);
        onSyncCompleted(nowIso);
        await refreshFiles();
        flashSuccess(
          `Database "${created.name}" (Versi ${APP_VERSION}) berhasil disimpan ke Google Drive.`
        );
      } else if (confirmState.kind === 'UPDATE_EXISTING') {
        const snapshot = buildLpjSnapshotPayload({
          settings,
          appCustomization,
          rabCategories,
          transactions,
          syncedBy: syncedByName,
        });
        const updated = await updateLpjDriveFile(
          driveAccessToken,
          confirmState.file.id,
          snapshot
        );
        const nowIso = new Date().toISOString();
        const nextPref: DriveFilePreference = {
          fileId: updated.id,
          fileName: updated.name,
          lastSyncedAt: nowIso,
        };
        saveDriveFilePreference(nextPref);
        setSelectedPref(nextPref);
        onSyncCompleted(nowIso);
        await refreshFiles();
        flashSuccess(
          `Pembaruan Admin berhasil disinkronkan ke file "${updated.name}" di Google Drive.`
        );
      } else if (confirmState.kind === 'RESTORE_FROM_DRIVE') {
        const snapshot = await readLpjDriveFile(driveAccessToken, confirmState.file.id);
        await onRestoreBackup({
          settings: snapshot.schoolSettings,
          appCustomization: snapshot.appCustomization,
          rabCategories: snapshot.rabCategories,
          transactions: snapshot.transactions,
        });
        const nextPref: DriveFilePreference = {
          fileId: confirmState.file.id,
          fileName: confirmState.file.name,
          lastSyncedAt: snapshot.exportedAt,
        };
        saveDriveFilePreference(nextPref);
        setSelectedPref(nextPref);
        onSyncCompleted(snapshot.exportedAt);
        flashSuccess(
          `Data dari "${confirmState.file.name}" (${snapshot.transactions.length} transaksi) berhasil dipulihkan ke aplikasi.`
        );
      } else if (confirmState.kind === 'DELETE_DRIVE_FILE') {
        await deleteLpjDriveFile(driveAccessToken, confirmState.file.id);
        if (selectedPref?.fileId === confirmState.file.id) {
          saveDriveFilePreference(null);
          setSelectedPref(null);
        }
        await refreshFiles();
        flashSuccess(`File "${confirmState.file.name}" telah dihapus dari Google Drive.`);
      }
      setConfirmState(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Operasi Google Drive gagal diselesaikan.'
      );
      setConfirmState(null);
    } finally {
      setBusyAction(false);
    }
  };

  const triggerSyncPrimary = () => {
    if (primaryDriveFile) {
      setConfirmState({
        kind: 'UPDATE_EXISTING',
        title: 'Sinkronkan Pembaruan ke Google Drive?',
        message: `File "${primaryDriveFile.name}" di Google Drive akan diperbarui dengan ${transactions.length} transaksi, ${rabCategories.length} pos RAB, pengaturan sekolah, dan tampilan dasbor terbaru (Versi ${APP_VERSION}).`,
        file: primaryDriveFile,
      });
    } else {
      setConfirmState({
        kind: 'CREATE_PRIMARY',
        title: 'Simpan Database Utama Pertama ke Google Drive?',
        message: `Aplikasi akan membuat file baru "${DEFAULT_DRIVE_DB_FILENAME}" di Google Drive Anda berisi ${transactions.length} transaksi, ${rabCategories.length} pos RAB, pengaturan sekolah, dan tampilan dasbor terbaru (Versi ${APP_VERSION}).`,
        fileName: DEFAULT_DRIVE_DB_FILENAME,
      });
    }
  };

  const triggerCreateSnapshotCopy = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const snapshotName = `SIM-LPJ-SMKN-Kiarapedes-Arsip-${stamp}.json`;
    setConfirmState({
      kind: 'CREATE_PRIMARY',
      title: 'Buat Salinan Arsip Baru di Google Drive?',
      message: `Akan dibuat file arsip baru bernama "${snapshotName}" di Google Drive Anda berisi seluruh data LPJ saat ini (Versi ${APP_VERSION}).`,
      fileName: snapshotName,
    });
  };

  return (
    <div className="space-y-4">
      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Header Info Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 shrink-0">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-display font-bold text-slate-900">
                Penyimpanan Utama Google Drive & Sinkronisasi Admin
              </h3>
              <span className="text-[11px] font-mono-num text-slate-500">
                Versi {APP_VERSION} ({APP_RELEASE_DATE})
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Simpan seluruh database LPJ (transaksi, foto dokumentasi, logo, RAB, dan tampilan login) langsung ke Google Drive sekolah Anda sehingga aman selamanya dan siap dipulihkan dengan 1 klik di link mana pun.
            </p>
            {lastSyncedAt && (
              <div className="text-[11px] text-emerald-700 font-medium mt-1 font-mono-num">
                Terakhir tersinkron ke Google Drive:{' '}
                {new Date(lastSyncedAt).toLocaleString('id-ID')}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {driveUser && driveAccessToken ? (
            <>
              <div className="text-right mr-1">
                <div className="text-xs font-semibold text-slate-900">
                  {driveUser.displayName || 'Akun Google Terhubung'}
                </div>
                <div className="text-[11px] text-slate-500 font-mono-num">
                  {driveUser.email}
                </div>
              </div>
              <button
                type="button"
                onClick={onDriveSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Putuskan</span>
              </button>
            </>
          ) : (
            <GoogleSignInButton
              onClick={handleConnectClick}
              disabled={signingIn}
              label={signingIn ? 'Menghubungkan...' : 'Hubungkan Google Drive'}
            />
          )}
        </div>
      </div>

      {/* Pending Admin Sync Alert */}
      {hasUnsyncedAdminChanges && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                Ada pembaruan Admin yang belum disinkronkan ke Google Drive
              </div>
              <div className="text-[11px] text-amber-800 mt-0.5">
                Klik tombol Sinkronkan Sekarang untuk menyimpan versi terbaru ({transactions.length} transaksi & konfigurasi) ke Google Drive Anda.
              </div>
            </div>
          </div>
          {driveAccessToken ? (
            <button
              type="button"
              disabled={busyAction}
              onClick={triggerSyncPrimary}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg shrink-0"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Sinkronkan Sekarang</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={handleConnectClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg shrink-0"
            >
              <Cloud className="w-4 h-4" />
              <span>Hubungkan & Sinkronkan</span>
            </button>
          )}
        </div>
      )}

      {/* Connected Drive Workspace Actions */}
      {driveAccessToken && (
        <div className="border border-slate-200 rounded-xl p-4 space-y-4 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-900">
              Berkas Database SIM-LPJ di Google Drive Anda ({driveFiles.length})
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loadingFiles}
                onClick={refreshFiles}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
                <span>Muat Ulang Daftar</span>
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={triggerCreateSnapshotCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buat Arsip Baru</span>
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={triggerSyncPrimary}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                <UploadCloud className="w-4 h-4" />
                <span>
                  {primaryDriveFile
                    ? 'Sinkronkan ke File Utama Drive'
                    : 'Simpan Utama ke Google Drive'}
                </span>
              </button>
            </div>
          </div>

          {loadingFiles ? (
            <div className="p-4 text-center text-xs text-slate-500">
              Membaca file database SIM-LPJ dari Google Drive...
            </div>
          ) : driveFiles.length === 0 ? (
            <div className="p-4 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-600 text-center space-y-2">
              <div>
                Belum ada file database <span className="font-mono-num">SIM-LPJ*.json</span> di Google Drive akun ini.
              </div>
              <button
                type="button"
                onClick={triggerSyncPrimary}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Simpan Database Pertama ke Google Drive</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
              {driveFiles.map((file) => {
                const isPrimary = primaryDriveFile?.id === file.id;
                return (
                  <div
                    key={file.id}
                    className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                      isPrimary ? 'bg-teal-50/50' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FileJson
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          isPrimary ? 'text-teal-700' : 'text-slate-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {file.name}
                          {isPrimary && (
                            <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-teal-700">
                              · Penyimpanan Utama
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                          Diperbarui:{' '}
                          {file.modifiedTime
                            ? new Date(file.modifiedTime).toLocaleString('id-ID')
                            : '-'}{' '}
                          · Ukuran: {formatBytes(file.size)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          setConfirmState({
                            kind: 'UPDATE_EXISTING',
                            title: 'Perbarui File Ini dengan Data Terbaru?',
                            message: `Isi file "${file.name}" di Google Drive akan ditimpa dengan data terbaru aplikasi saat ini (${transactions.length} transaksi, Versi ${APP_VERSION}).`,
                            file,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg"
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        <span>Perbarui Isi</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          setConfirmState({
                            kind: 'RESTORE_FROM_DRIVE',
                            title: 'Pulihkan Data dari Google Drive?',
                            message: `Seluruh data aplikasi saat ini (pengaturan sekolah, tampilan login, RAB, dan transaksi) akan diganti dengan isi file "${file.name}" dari Google Drive.`,
                            file,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                      >
                        <DownloadCloud className="w-3.5 h-3.5" />
                        <span>Pulihkan</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          setConfirmState({
                            kind: 'DELETE_DRIVE_FILE',
                            title: 'Hapus File Cadangan di Google Drive?',
                            message: `File "${file.name}" akan dihapus dari Google Drive Anda. Pastikan Anda masih memiliki salinan utama atau file .json lokal.`,
                            file,
                          })
                        }
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                        title="Hapus file dari Google Drive"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Local .JSON Backup & Quick Restore Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 text-xs">
        <div className="text-slate-600">
          Cadangan Offline (.JSON): Unduh salinan lengkap atau pulihkan langsung jika berpindah link.
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportLocalJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Cadangan (.JSON)</span>
          </button>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Pulihkan dari File .JSON</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportLocalJsonFile(file);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Explicit Confirmation Modal for Every Mutating/Destructive Google Drive Operation */}
      {confirmState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h4 className="text-base font-display font-bold text-slate-900">
                {confirmState.title}
              </h4>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setConfirmState(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{confirmState.message}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleConfirmExecute}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-lg disabled:opacity-60 ${
                  confirmState.kind === 'DELETE_DRIVE_FILE'
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-teal-700 hover:bg-teal-800'
                }`}
              >
                {busyAction ? 'Memproses...' : 'Ya, Lanjutkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
