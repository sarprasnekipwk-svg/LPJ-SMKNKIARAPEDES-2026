import type {
  AppCustomization,
  RabCategory,
  SchoolSettings,
  TransactionRecord,
} from '../types/lpj';
import {
  DEFAULT_APP_CUSTOMIZATION,
  DEFAULT_RAB_CATEGORIES,
  DEFAULT_SCHOOL_SETTINGS,
} from '../config/defaults';
import { CURRENT_SCHEMA_VERSION, migrateLpjState } from './migrations';

export interface LocalVaultSnapshot {
  id: 'primary';
  schemaVersion?: number;
  settings: SchoolSettings;
  appCustomization: AppCustomization;
  rabCategories: RabCategory[];
  transactions: TransactionRecord[];
  updatedAt: string;
  hasCustomState: boolean;
}

const DB_NAME = 'sim_lpj_smkn_kiarapedes_vault';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';
const KEY_ID = 'primary';
const CONFIG_LS_KEY = 'sim_lpj_smkn_kiarapedes_config_v1';

interface ConfigMirrorPayload {
  settings: SchoolSettings;
  appCustomization: AppCustomization;
  rabCategories: RabCategory[];
  updatedAt: string;
}

export function saveConfigMirrorSync(data: {
  settings: SchoolSettings;
  appCustomization: AppCustomization;
  rabCategories: RabCategory[];
}): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const payload: ConfigMirrorPayload = {
      settings: data.settings,
      appCustomization: data.appCustomization,
      rabCategories: data.rabCategories,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(CONFIG_LS_KEY, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota or private browsing errors gracefully
  }
}

export function loadConfigMirrorSync(): ConfigMirrorPayload | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(CONFIG_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConfigMirrorPayload>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.settings ||
      !parsed.appCustomization ||
      !Array.isArray(parsed.rabCategories)
    ) {
      return null;
    }
    return {
      settings: parsed.settings,
      appCustomization: parsed.appCustomization,
      rabCategories: parsed.rabCategories,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return null;
  }
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Gagal membuka penyimpanan lokal.'));
  });
}

const NORMALIZED_EMPTY_DEFAULTS = migrateLpjState({
  settings: DEFAULT_SCHOOL_SETTINGS,
  appCustomization: DEFAULT_APP_CUSTOMIZATION,
  rabCategories: DEFAULT_RAB_CATEGORIES,
  transactions: [],
});

export function isServerStateEmptyDefault(state: {
  settings: SchoolSettings;
  appCustomization: AppCustomization;
  rabCategories: RabCategory[];
  transactions: TransactionRecord[];
}): boolean {
  if (state.transactions.length > 0) return false;
  const normalized = migrateLpjState({
    settings: state.settings,
    appCustomization: state.appCustomization,
    rabCategories: state.rabCategories,
    transactions: [],
  });
  const settingsMatch =
    JSON.stringify(normalized.settings) === JSON.stringify(NORMALIZED_EMPTY_DEFAULTS.settings);
  const rabMatch =
    JSON.stringify(normalized.rabCategories) ===
    JSON.stringify(NORMALIZED_EMPTY_DEFAULTS.rabCategories);
  const customMatch =
    JSON.stringify(normalized.appCustomization) ===
    JSON.stringify(NORMALIZED_EMPTY_DEFAULTS.appCustomization);
  return settingsMatch && rabMatch && customMatch;
}

export async function loadVaultSnapshot(): Promise<LocalVaultSnapshot | null> {
  const mirror = loadConfigMirrorSync();
  let idbSnapshot: LocalVaultSnapshot | null = null;
  try {
    const db = await openVaultDb();
    idbSnapshot = await new Promise<LocalVaultSnapshot | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(KEY_ID);
      getReq.onsuccess = () => {
        const res = getReq.result as LocalVaultSnapshot | undefined;
        resolve(res || null);
      };
      getReq.onerror = () => resolve(null);
    });
  } catch {
    idbSnapshot = null;
  }

  if (idbSnapshot) {
    const mirrorIsNewer = Boolean(
      mirror &&
        mirror.updatedAt &&
        idbSnapshot.updatedAt &&
        mirror.updatedAt > idbSnapshot.updatedAt
    );
    const idbWasEmptyDefault = !idbSnapshot.hasCustomState && idbSnapshot.transactions.length === 0;
    const rawState =
      mirror && (mirrorIsNewer || idbWasEmptyDefault)
        ? {
            settings: mirror.settings,
            appCustomization: mirror.appCustomization,
            rabCategories: mirror.rabCategories,
            transactions: idbSnapshot.transactions,
          }
        : {
            settings: idbSnapshot.settings,
            appCustomization: idbSnapshot.appCustomization,
            rabCategories: idbSnapshot.rabCategories,
            transactions: idbSnapshot.transactions,
          };

    const migrated = migrateLpjState(rawState);
    return {
      ...idbSnapshot,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      ...migrated,
      updatedAt:
        mirror && (mirrorIsNewer || idbWasEmptyDefault)
          ? mirror.updatedAt || idbSnapshot.updatedAt
          : idbSnapshot.updatedAt,
      hasCustomState: !isServerStateEmptyDefault(migrated),
    };
  }

  if (mirror) {
    const migrated = migrateLpjState({
      settings: mirror.settings,
      appCustomization: mirror.appCustomization,
      rabCategories: mirror.rabCategories,
      transactions: [],
    });
    const hasCustom = !isServerStateEmptyDefault(migrated);
    if (hasCustom) {
      return {
        id: KEY_ID,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        ...migrated,
        updatedAt: mirror.updatedAt || new Date().toISOString(),
        hasCustomState: true,
      };
    }
  }

  return null;
}

export async function saveVaultSnapshot(data: {
  settings: SchoolSettings;
  appCustomization: AppCustomization;
  rabCategories: RabCategory[];
  transactions: TransactionRecord[];
}): Promise<void> {
  const migrated = migrateLpjState(data);
  // Always persist settings, customization, and RAB synchronously first so rapid tab closure never loses config
  saveConfigMirrorSync({
    settings: migrated.settings,
    appCustomization: migrated.appCustomization,
    rabCategories: migrated.rabCategories,
  });

  try {
    const hasCustomState = !isServerStateEmptyDefault(migrated);
    const snapshot: LocalVaultSnapshot = {
      id: KEY_ID,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      settings: migrated.settings,
      appCustomization: migrated.appCustomization,
      rabCategories: migrated.rabCategories,
      transactions: migrated.transactions,
      updatedAt: new Date().toISOString(),
      hasCustomState,
    };
    const db = await openVaultDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore storage quota/availability issues gracefully
  }
}
