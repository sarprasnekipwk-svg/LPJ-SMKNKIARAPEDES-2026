import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AppCustomization,
  RabCategory,
  SchoolSettings,
  TransactionRecord,
} from '../types/lpj';
import { APP_VERSION } from '../config/version';
import { CURRENT_SCHEMA_VERSION } from './migrations';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'];
export const DEFAULT_DRIVE_DB_FILENAME = 'SIM-LPJ-SMKN-Kiarapedes-Database.json';
const DRIVE_META_STORAGE_KEY = 'sim_lpj_drive_file_meta_v1';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'select_account' });

// Token MUST stay strictly in JS memory (never localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface DriveFileSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export interface LpjDriveSnapshot {
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  syncedBy?: string;
  schoolSettings: SchoolSettings;
  appCustomization: AppCustomization;
  rabCategories: RabCategory[];
  transactions: TransactionRecord[];
}

export interface DriveFilePreference {
  fileId: string;
  fileName: string;
  lastSyncedAt?: string;
}

export const loadDriveFilePreference = (): DriveFilePreference | null => {
  try {
    const raw = window.localStorage.getItem(DRIVE_META_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DriveFilePreference>;
    if (typeof parsed.fileId === 'string' && parsed.fileId.trim()) {
      return {
        fileId: parsed.fileId.trim(),
        fileName:
          typeof parsed.fileName === 'string' && parsed.fileName.trim()
            ? parsed.fileName.trim()
            : DEFAULT_DRIVE_DB_FILENAME,
        lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
};

export const saveDriveFilePreference = (pref: DriveFilePreference | null): void => {
  try {
    if (!pref) {
      window.localStorage.removeItem(DRIVE_META_STORAGE_KEY);
    } else {
      window.localStorage.setItem(DRIVE_META_STORAGE_KEY, JSON.stringify(pref));
    }
  } catch {
    // Ignore storage unavailability
  }
};

export const initGoogleDriveAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
    } else {
      if (!isSigningIn) {
        cachedAccessToken = null;
      }
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleDriveSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Izin akses Google Drive belum diperoleh. Pastikan izin akses Google Drive dicentang saat login.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getDriveAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearDriveAccessToken = (): void => {
  cachedAccessToken = null;
};

export const googleDriveSignOut = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};

export function buildLpjSnapshotPayload(params: {
  settings: SchoolSettings;
  appCustomization: AppCustomization;
  rabCategories: RabCategory[];
  transactions: TransactionRecord[];
  syncedBy?: string;
}): LpjDriveSnapshot {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    syncedBy: params.syncedBy,
    schoolSettings: params.settings,
    appCustomization: params.appCustomization,
    rabCategories: params.rabCategories,
    transactions: params.transactions,
  };
}

async function handleDriveResponse(res: Response, fallbackMsg: string) {
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error(
      'Sesi Google Drive telah berakhir. Silakan klik Hubungkan Google Drive untuk masuk kembali.'
    );
  }
  if (!res.ok) {
    let detail = '';
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      detail = errJson?.error?.message || '';
    } catch {
      detail = '';
    }
    throw new Error(detail ? `${fallbackMsg} (${detail})` : fallbackMsg);
  }
}

export async function listLpjDriveFiles(accessToken: string): Promise<DriveFileSummary[]> {
  const query = "name contains 'SIM-LPJ' and mimeType = 'application/json' and trashed = false";
  const url =
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}` +
    `&orderBy=${encodeURIComponent('modifiedTime desc')}` +
    `&pageSize=20` +
    `&fields=${encodeURIComponent('files(id,name,modifiedTime,size,webViewLink)')}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await handleDriveResponse(res, 'Gagal memuat daftar file database dari Google Drive');
  const data = (await res.json()) as { files?: DriveFileSummary[] };
  return Array.isArray(data.files) ? data.files : [];
}

export async function readLpjDriveFile(
  accessToken: string,
  fileId: string
): Promise<LpjDriveSnapshot> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await handleDriveResponse(res, 'Gagal mengunduh file database dari Google Drive');
  const parsed = (await res.json()) as Record<string, unknown>;

  const schoolSettings = (parsed.schoolSettings || parsed.settings) as SchoolSettings | undefined;
  const appCustomization = parsed.appCustomization as AppCustomization | undefined;
  const rabCategories = Array.isArray(parsed.rabCategories)
    ? (parsed.rabCategories as RabCategory[])
    : undefined;
  const transactions = Array.isArray(parsed.transactions)
    ? (parsed.transactions as TransactionRecord[])
    : undefined;

  if (!schoolSettings && !appCustomization && !rabCategories && !transactions) {
    throw new Error('File JSON di Google Drive bukan format database SIM-LPJ yang valid.');
  }

  return {
    schemaVersion:
      typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : CURRENT_SCHEMA_VERSION,
    appVersion: typeof parsed.appVersion === 'string' ? parsed.appVersion : APP_VERSION,
    exportedAt:
      typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    syncedBy: typeof parsed.syncedBy === 'string' ? parsed.syncedBy : undefined,
    schoolSettings: schoolSettings as SchoolSettings,
    appCustomization: appCustomization as AppCustomization,
    rabCategories: rabCategories || [],
    transactions: transactions || [],
  };
}

export async function createLpjDriveFile(
  accessToken: string,
  snapshot: LpjDriveSnapshot,
  fileName: string = DEFAULT_DRIVE_DB_FILENAME
): Promise<DriveFileSummary> {
  const boundary = `sim_lpj_boundary_${Date.now()}`;
  const metadata = {
    name: fileName,
    mimeType: 'application/json',
    description: `Database utama SIM-LPJ Revitalisasi SMKN Kiarapedes (${snapshot.appVersion})`,
  };
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(snapshot, null, 2)}\r\n` +
    `--${boundary}--`;

  const res = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${encodeURIComponent(
      'id,name,modifiedTime,size,webViewLink'
    )}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  await handleDriveResponse(res, 'Gagal menyimpan file baru ke Google Drive');
  return (await res.json()) as DriveFileSummary;
}

export async function updateLpjDriveFile(
  accessToken: string,
  fileId: string,
  snapshot: LpjDriveSnapshot
): Promise<DriveFileSummary> {
  const url = `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
    fileId
  )}?uploadType=media&fields=${encodeURIComponent('id,name,modifiedTime,size,webViewLink')}`;

  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(snapshot, null, 2),
  });
  await handleDriveResponse(res, 'Gagal memperbarui file database di Google Drive');
  return (await res.json()) as DriveFileSummary;
}

export async function deleteLpjDriveFile(accessToken: string, fileId: string): Promise<void> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  await handleDriveResponse(res, 'Gagal menghapus file dari Google Drive');
}
