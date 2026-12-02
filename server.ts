import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  AppCustomization,
  ApprovalStatus,
  RabCategory,
  SchoolSettings,
  TransactionRecord,
  UserRole,
} from './src/types/lpj.ts';
import {
  DEFAULT_APP_CUSTOMIZATION,
  DEFAULT_LOGIN_PORTAL,
  DEFAULT_RAB_CATEGORIES,
  DEFAULT_SCHOOL_SETTINGS,
  INITIAL_TRANSACTIONS,
} from './src/config/defaults.ts';
import {
  CURRENT_SCHEMA_VERSION,
  migrateLpjState,
  normalizeLoginPortal,
  normalizeTransactionRecord,
} from './src/utils/migrations.ts';
import { renumberTransactionsChronologically } from './src/utils/numbering.ts';
import { APP_VERSION } from './src/config/version.ts';

interface StoredUser {
  id: string;
  username: string;
  namaLengkap: string;
  nip: string;
  role: UserRole;
  passwordHash: string;
  isActive: boolean;
  createdAt: string;
}

interface AppStore {
  schemaVersion?: number;
  openAccess?: boolean;
  users: StoredUser[];
  settings: SchoolSettings;
  appCustomization: AppCustomization;
  rabCategories: RabCategory[];
  transactions: TransactionRecord[];
}

interface SessionPayload {
  sub: string;
  username: string;
  namaLengkap: string;
  nip: string;
  role: UserRole;
  workspaceId: string;
  isOpenAccess?: boolean;
  isEnvAdmin?: boolean;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: SessionPayload;
  workspaceId?: string;
  workspaceStore?: AppStore;
}

const VALID_ROLES: UserRole[] = ['ADMIN', 'BENDAHARA', 'KEPALA_SEKOLAH', 'KETUA'];
const VALID_APPROVAL_STATUS: ApprovalStatus[] = ['MENUNGGU', 'DISETUJUI', 'REVISI'];
const WORKSPACE_ID_RE = /^[a-z0-9_-]{3,40}$/;

// Session secret from env or secure per-boot random fallback (never written to files)
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'app-store.json');
const WORKSPACES_DIR = path.resolve(DATA_DIR, 'workspaces');

function computeAppBuildId(): string {
  try {
    const hash = crypto.createHash('sha256');
    const distIndex = path.resolve(process.cwd(), 'dist', 'index.html');
    if (process.env.NODE_ENV === 'production' && fs.existsSync(distIndex)) {
      hash.update(fs.readFileSync(distIndex));
      return `v${CURRENT_SCHEMA_VERSION}-${hash.digest('hex').slice(0, 12)}`;
    }
    const trackedPaths = [
      path.resolve(process.cwd(), 'package.json'),
      path.resolve(process.cwd(), 'server.ts'),
      path.resolve(process.cwd(), 'src', 'App.tsx'),
      path.resolve(process.cwd(), 'src', 'utils', 'migrations.ts'),
      path.resolve(process.cwd(), 'src', 'utils', 'numbering.ts'),
      path.resolve(process.cwd(), 'src', 'utils', 'localVault.ts'),
      path.resolve(process.cwd(), 'src', 'utils', 'reportExports.ts'),
      path.resolve(process.cwd(), 'src', 'components', 'Sidebar.tsx'),
      path.resolve(process.cwd(), 'src', 'components', 'DashboardView.tsx'),
      path.resolve(process.cwd(), 'src', 'components', 'TransactionsView.tsx'),
      path.resolve(process.cwd(), 'src', 'components', 'BkuLedgerView.tsx'),
      path.resolve(process.cwd(), 'src', 'components', 'DailyReportView.tsx'),
      path.resolve(process.cwd(), 'src', 'components', 'WeeklyReportView.tsx'),
      path.resolve(process.cwd(), 'src', 'components', 'MonthlyReportView.tsx'),
      path.resolve(process.cwd(), 'src', 'components', 'SuratPenerimaanView.tsx'),
      path.resolve(process.cwd(), 'src', 'components', 'TransactionModal.tsx'),
      path.resolve(process.cwd(), 'src', 'components', 'ReceiptPrintView.tsx'),
      path.resolve(process.cwd(), 'src', 'components', 'LaporanNotaView.tsx'),
    ];
    for (const p of trackedPaths) {
      if (fs.existsSync(p)) {
        const st = fs.statSync(p);
        hash.update(`${p}:${st.size}:${Math.round(st.mtimeMs)}`);
      }
    }
    return `v${CURRENT_SCHEMA_VERSION}-${hash.digest('hex').slice(0, 12)}`;
  } catch {
    return `v${CURRENT_SCHEMA_VERSION}-${Date.now()}`;
  }
}

const APP_BUILD_ID = computeAppBuildId();

function createFreshStore(openAccess = false): AppStore {
  const migrated = migrateLpjState({
    settings: { ...DEFAULT_SCHOOL_SETTINGS },
    appCustomization: { ...DEFAULT_APP_CUSTOMIZATION },
    rabCategories: DEFAULT_RAB_CATEGORIES.map((r) => ({
      ...r,
      subPekerjaan: r.subPekerjaan ? r.subPekerjaan.map((s) => ({ ...s })) : [],
    })),
    transactions: INITIAL_TRANSACTIONS.map((t) => ({ ...t })),
  });
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    openAccess,
    users: [],
    ...migrated,
  };
}

function normalizeWorkspaceId(raw: unknown): string {
  if (typeof raw !== 'string') return 'default';
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'default') return 'default';
  if (WORKSPACE_ID_RE.test(cleaned)) return cleaned;
  return 'default';
}

function getWorkspaceFilePath(wsId: string): string {
  if (wsId === 'default') return STORE_PATH;
  return path.resolve(WORKSPACES_DIR, `${wsId}.json`);
}

const workspaceCache = new Map<string, AppStore>();

function readStoreFromFile(
  filePath: string,
  defaultOpenAccess: boolean
): { store: AppStore; migrated: boolean } {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppStore>;
    const needsMigration = parsed.schemaVersion !== CURRENT_SCHEMA_VERSION;
    const migratedState = migrateLpjState({
      settings: parsed.settings,
      appCustomization: parsed.appCustomization,
      rabCategories: parsed.rabCategories,
      transactions: parsed.transactions,
    });
    return {
      store: {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        openAccess:
          typeof parsed.openAccess === 'boolean' ? parsed.openAccess : defaultOpenAccess,
        users: Array.isArray(parsed.users) ? parsed.users : [],
        ...migratedState,
      },
      migrated: needsMigration,
    };
  } catch {
    return { store: createFreshStore(defaultOpenAccess), migrated: true };
  }
}

function workspaceExists(wsId: string): boolean {
  if (wsId === 'default') return true;
  if (workspaceCache.has(wsId)) return true;
  return fs.existsSync(getWorkspaceFilePath(wsId));
}

function getWorkspaceStore(wsId: string): AppStore {
  const safeId = normalizeWorkspaceId(wsId);
  const cached = workspaceCache.get(safeId);
  if (cached) return cached;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(WORKSPACES_DIR)) {
    fs.mkdirSync(WORKSPACES_DIR, { recursive: true });
  }

  const filePath = getWorkspaceFilePath(safeId);
  if (!fs.existsSync(filePath)) {
    const fresh = createFreshStore(false);
    fs.writeFileSync(filePath, JSON.stringify(fresh, null, 2), 'utf-8');
    workspaceCache.set(safeId, fresh);
    return fresh;
  }

  const { store: loaded, migrated } = readStoreFromFile(filePath, false);
  workspaceCache.set(safeId, loaded);
  if (migrated) {
    persistWorkspaceStore(safeId);
  }
  return loaded;
}

function persistWorkspaceStore(wsId: string): void {
  const safeId = normalizeWorkspaceId(wsId);
  const store = workspaceCache.get(safeId);
  if (!store) return;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(WORKSPACES_DIR)) {
    fs.mkdirSync(WORKSPACES_DIR, { recursive: true });
  }

  const filePath = getWorkspaceFilePath(safeId);
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

// Initialize default store on startup
getWorkspaceStore('default');

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

function signSessionToken(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    if (!VALID_ROLES.includes(parsed.role)) return null;
    if (typeof parsed.workspaceId !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeUser(u: StoredUser, workspaceId?: string) {
  return {
    id: u.id,
    username: u.username,
    namaLengkap: u.namaLengkap,
    nip: u.nip,
    role: u.role,
    isActive: u.isActive,
    workspaceId,
    createdAt: u.createdAt,
  };
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function needsAdminSetup(store: AppStore): boolean {
  const hasEnvAdmin = getEnvAdminPasscode().length > 0;
  const hasStoredAdmin = store.users.some((u) => u.role === 'ADMIN' && u.isActive);
  return !hasEnvAdmin && !hasStoredAdmin;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi login diperlukan. Silakan masuk dengan akun terdaftar.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload || payload.isOpenAccess || payload.workspaceId !== 'default') {
    res.status(401).json({ error: 'Sesi login tidak valid atau telah kedaluwarsa.' });
    return;
  }

  const wsId = 'default';
  const store = getWorkspaceStore(wsId);

  if (payload.isEnvAdmin) {
    if (getEnvAdminPasscode().length === 0) {
      res.status(401).json({ error: 'Sesi admin lingkungan tidak lagi aktif.' });
      return;
    }
    req.authUser = { ...payload, workspaceId: wsId };
  } else {
    const found = store.users.find((u) => u.id === payload.sub && u.isActive);
    if (!found) {
      res.status(401).json({ error: 'Akun tidak terdaftar atau sudah dinonaktifkan oleh Admin.' });
      return;
    }
    req.authUser = {
      sub: found.id,
      username: found.username,
      namaLengkap: found.namaLengkap,
      nip: found.nip,
      role: found.role,
      workspaceId: wsId,
      exp: payload.exp,
    };
  }

  req.workspaceId = wsId;
  req.workspaceStore = store;
  next();
}

function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: 'Anda tidak memiliki hak akses untuk tindakan ini.',
      });
      return;
    }
    next();
  };
}

interface SyncClientMeta {
  ws: WebSocket;
  workspaceId: string;
  userId: string;
  namaLengkap: string;
  isOpenAccess: boolean;
  alive: boolean;
}

const workspaceRooms = new Map<string, Set<SyncClientMeta>>();

function addClientToRoom(meta: SyncClientMeta): void {
  let set = workspaceRooms.get(meta.workspaceId);
  if (!set) {
    set = new Set();
    workspaceRooms.set(meta.workspaceId, set);
  }
  set.add(meta);
}

function removeClientFromRoom(meta: SyncClientMeta): void {
  const set = workspaceRooms.get(meta.workspaceId);
  if (!set) return;
  set.delete(meta);
  if (set.size === 0) {
    workspaceRooms.delete(meta.workspaceId);
  }
}

function broadcastWorkspaceEvent(wsId: string, event: Record<string, unknown>): void {
  const set = workspaceRooms.get(wsId);
  if (!set || set.size === 0) return;
  const serialized = JSON.stringify({
    ...event,
    workspaceId: wsId,
    timestamp: Date.now(),
  });
  for (const client of set) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

function revokeUserClients(wsId: string, userId: string): void {
  const set = workspaceRooms.get(wsId);
  if (!set) return;
  for (const client of Array.from(set)) {
    if (client.userId === userId) {
      try {
        client.ws.close(4001, 'Sesi akun dicabut atau dinonaktifkan oleh Admin.');
      } catch {
        // Ignore close error
      }
      removeClientFromRoom(client);
    }
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '25mb' }));
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
  const isValidOptionalImageDataUrl = (val: unknown): boolean => {
    if (val === undefined || val === null || val === '') return true;
    return typeof val === 'string' && val.length <= 4_000_000 && SAFE_IMAGE_DATA_URL_RE.test(val);
  };

  const validateSettingsPayload = (s: unknown): s is SchoolSettings => {
    if (!s || typeof s !== 'object') return false;
    const obj = s as Record<string, unknown>;
    if (typeof obj.namaSekolah !== 'string' || obj.namaSekolah.trim().length === 0) return false;
    if (!isValidOptionalImageDataUrl(obj.logoDinasDataUrl)) return false;
    if (!isValidOptionalImageDataUrl(obj.logoSekolahDataUrl)) return false;
    return true;
  };

  const validateRabPayload = (list: unknown): list is RabCategory[] => {
    if (!Array.isArray(list)) return false;
    return list.every((item) => {
      if (!item || typeof item !== 'object') return false;
      const r = item as Record<string, unknown>;
      const baseValid =
        typeof r.id === 'string' &&
        typeof r.kode === 'string' &&
        typeof r.nama === 'string' &&
        typeof r.paguAnggaran === 'number' &&
        Number.isFinite(r.paguAnggaran) &&
        r.paguAnggaran >= 0;
      if (!baseValid) return false;
      if (r.subPekerjaan !== undefined) {
        if (!Array.isArray(r.subPekerjaan)) return false;
        const subsValid = r.subPekerjaan.every((sub) => {
          if (!sub || typeof sub !== 'object') return false;
          const s = sub as Record<string, unknown>;
          return (
            typeof s.id === 'string' &&
            typeof s.kode === 'string' &&
            typeof s.nama === 'string' &&
            typeof s.paguAnggaran === 'number' &&
            Number.isFinite(s.paguAnggaran) &&
            s.paguAnggaran >= 0
          );
        });
        if (!subsValid) return false;
      }
      return true;
    });
  };

  const validateTransactionPayload = (tx: unknown): tx is TransactionRecord => {
    if (!tx || typeof tx !== 'object') return false;
    const t = tx as Record<string, unknown>;
    if (typeof t.id !== 'string' || t.id.trim().length === 0) return false;
    if (typeof t.tanggal !== 'string' || typeof t.uraian !== 'string') return false;
    if (t.jenisTransaksiLabel !== undefined && typeof t.jenisTransaksiLabel !== 'string') return false;
    if (t.rabSubItemId !== undefined && typeof t.rabSubItemId !== 'string') return false;
    if (t.direction !== 'PENERIMAAN' && t.direction !== 'PENGELUARAN') return false;
    if (!Array.isArray(t.items)) return false;
    if (!t.taxConfig || typeof t.taxConfig !== 'object') return false;
    if (!isValidOptionalImageDataUrl(t.lampiranNotaDataUrl)) return false;

    if (t.lampiranNotaList !== undefined) {
      if (!Array.isArray(t.lampiranNotaList) || t.lampiranNotaList.length > 6) return false;
      for (const ph of t.lampiranNotaList) {
        if (!ph || typeof ph !== 'object') return false;
        const p = ph as Record<string, unknown>;
        if (typeof p.id !== 'string' || typeof p.caption !== 'string') return false;
        if (
          typeof p.dataUrl !== 'string' ||
          p.dataUrl.length > 4_000_000 ||
          !SAFE_IMAGE_DATA_URL_RE.test(p.dataUrl)
        ) {
          return false;
        }
      }
    }

    if (t.danaMasukInfo !== undefined) {
      if (!t.danaMasukInfo || typeof t.danaMasukInfo !== 'object' || Array.isArray(t.danaMasukInfo)) {
        return false;
      }
      const dm = t.danaMasukInfo as Record<string, unknown>;
      if (
        dm.jenisDanaMasuk !== undefined &&
        dm.jenisDanaMasuk !== 'PENGAMBILAN_BANK' &&
        dm.jenisDanaMasuk !== 'PENCAIRAN_TERMIN' &&
        dm.jenisDanaMasuk !== 'LAINNYA'
      ) {
        return false;
      }
      const dmStrKeys = [
        'namaBank',
        'nomorRekening',
        'nomorSlipCek',
        'namaPengambil',
        'nipPengambil',
        'sumberDana',
        'keteranganBank',
      ];
      for (const k of dmStrKeys) {
        if (dm[k] !== undefined && typeof dm[k] !== 'string') return false;
      }
    }

    if (t.pemesanan !== undefined) {
      if (!t.pemesanan || typeof t.pemesanan !== 'object' || Array.isArray(t.pemesanan)) {
        return false;
      }
      const pm = t.pemesanan as Record<string, unknown>;
      const pmStrKeys = [
        'nomorPesanan',
        'tanggalPesanan',
        'batasWaktuKirim',
        'lokasiPengiriman',
        'syaratPembayaran',
        'namaPemesan',
        'nipPemesan',
        'jabatanPemesan',
        'catatanPesanan',
      ];
      for (const k of pmStrKeys) {
        if (pm[k] !== undefined && typeof pm[k] !== 'string') return false;
      }
    }

    if (t.bast !== undefined) {
      if (!t.bast || typeof t.bast !== 'object' || Array.isArray(t.bast)) {
        return false;
      }
      const bs = t.bast as Record<string, unknown>;
      const bsStrKeys = [
        'nomorBast',
        'tanggalBast',
        'dasarKontrak',
        'lokasiSerahTerima',
        'namaPihakPertama',
        'jabatanPihakPertama',
        'namaPihakKedua',
        'nipPihakKedua',
        'jabatanPihakKedua',
        'catatanBast',
      ];
      for (const k of bsStrKeys) {
        if (bs[k] !== undefined && typeof bs[k] !== 'string') return false;
      }
      if (
        bs.persentaseSelesai !== undefined &&
        (typeof bs.persentaseSelesai !== 'number' ||
          !Number.isFinite(bs.persentaseSelesai) ||
          bs.persentaseSelesai < 0 ||
          bs.persentaseSelesai > 100)
      ) {
        return false;
      }
    }

    if (t.suratPenerimaan !== undefined) {
      if (!t.suratPenerimaan || typeof t.suratPenerimaan !== 'object') return false;
      const sp = t.suratPenerimaan as Record<string, unknown>;
      if (sp.fotoDokumentasi !== undefined) {
        if (!Array.isArray(sp.fotoDokumentasi) || sp.fotoDokumentasi.length > 8) return false;
        for (const ph of sp.fotoDokumentasi) {
          if (!ph || typeof ph !== 'object') return false;
          const p = ph as Record<string, unknown>;
          if (typeof p.id !== 'string' || typeof p.caption !== 'string') return false;
          if (
            typeof p.dataUrl !== 'string' ||
            p.dataUrl.length > 4_000_000 ||
            !SAFE_IMAGE_DATA_URL_RE.test(p.dataUrl)
          ) {
            return false;
          }
        }
      }
    }

    if (t.invoiceToko !== undefined) {
      if (!t.invoiceToko || typeof t.invoiceToko !== 'object' || Array.isArray(t.invoiceToko)) {
        return false;
      }
      const inv = t.invoiceToko as Record<string, unknown>;
      const invStrKeys = [
        'nomorInvoice',
        'tanggalInvoice',
        'jatuhTempo',
        'namaToko',
        'alamatToko',
        'teleponToko',
        'npwpToko',
        'namaPemilikSales',
        'jabatanSales',
        'rekeningToko',
        'catatanInvoice',
      ];
      for (const k of invStrKeys) {
        if (inv[k] !== undefined && typeof inv[k] !== 'string') return false;
      }
      if (!isValidOptionalImageDataUrl(inv.logoTokoDataUrl)) {
        return false;
      }
      if (
        inv.statusPembayaran !== undefined &&
        inv.statusPembayaran !== 'LUNAS' &&
        inv.statusPembayaran !== 'BELUM_LUNAS' &&
        inv.statusPembayaran !== 'TERMIN'
      ) {
        return false;
      }
      if (
        inv.ongkosKirim !== undefined &&
        (typeof inv.ongkosKirim !== 'number' ||
          !Number.isFinite(inv.ongkosKirim) ||
          inv.ongkosKirim < 0)
      ) {
        return false;
      }
      if (
        inv.diskon !== undefined &&
        (typeof inv.diskon !== 'number' || !Number.isFinite(inv.diskon) || inv.diskon < 0)
      ) {
        return false;
      }
    }

    return true;
  };

  const sanitizeAppCustomization = (raw: unknown): AppCustomization | null => {
    if (!raw || typeof raw !== 'object') return null;
    const c = raw as Record<string, unknown>;
    const appTitle =
      typeof c.appTitle === 'string' && c.appTitle.trim().length > 0
        ? c.appTitle.trim().slice(0, 120)
        : DEFAULT_APP_CUSTOMIZATION.appTitle;
    const appSubtitle =
      typeof c.appSubtitle === 'string'
        ? c.appSubtitle.trim().slice(0, 500)
        : DEFAULT_APP_CUSTOMIZATION.appSubtitle;
    const footerCatatanCetak =
      typeof c.footerCatatanCetak === 'string' ? c.footerCatatanCetak.trim().slice(0, 400) : '';

    const menuLabels: Record<string, string> = {};
    if (c.menuLabels && typeof c.menuLabels === 'object') {
      for (const [k, v] of Object.entries(c.menuLabels as Record<string, unknown>)) {
        if (typeof v === 'string' && v.trim().length > 0) {
          menuLabels[k] = v.trim().slice(0, 60);
        }
      }
    }

    const hiddenMenusForNonAdmin = Array.isArray(c.hiddenMenusForNonAdmin)
      ? (c.hiddenMenusForNonAdmin.filter((x) => typeof x === 'string') as AppCustomization['hiddenMenusForNonAdmin'])
      : [];

    const extraSatuan = Array.isArray(c.extraSatuan)
      ? Array.from(
          new Set(
            c.extraSatuan
              .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
              .map((x) => x.trim().slice(0, 30))
          )
        )
      : [];

    const extraJabatanTukang = Array.isArray(c.extraJabatanTukang)
      ? Array.from(
          new Set(
            c.extraJabatanTukang
              .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
              .map((x) => x.trim().slice(0, 60))
          )
        )
      : [];

    const extraJenisTransaksi = Array.isArray(c.extraJenisTransaksi)
      ? Array.from(
          new Set(
            c.extraJenisTransaksi
              .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
              .map((x) => x.trim().slice(0, 60))
          )
        )
      : [];

    const validFieldTypes = ['text', 'number', 'date'];
    const customFields = Array.isArray(c.customFields)
      ? c.customFields
          .filter((f): f is Record<string, unknown> => !!f && typeof f === 'object')
          .filter(
            (f) =>
              typeof f.id === 'string' &&
              typeof f.key === 'string' &&
              f.key.trim().length > 0 &&
              typeof f.label === 'string' &&
              f.label.trim().length > 0 &&
              typeof f.type === 'string' &&
              validFieldTypes.includes(f.type)
          )
          .map((f) => ({
            id: String(f.id),
            key: String(f.key).trim().slice(0, 50),
            label: String(f.label).trim().slice(0, 80),
            type: f.type as 'text' | 'number' | 'date',
            placeholder: typeof f.placeholder === 'string' ? f.placeholder.slice(0, 100) : '',
            required: Boolean(f.required),
            showInReceipt: Boolean(f.showInReceipt),
          }))
      : [];

    const rawPortal =
      c.loginPortal && typeof c.loginPortal === 'object' && !Array.isArray(c.loginPortal)
        ? (c.loginPortal as Record<string, unknown>)
        : undefined;
    if (rawPortal && rawPortal.heroImageDataUrl !== undefined && !isValidOptionalImageDataUrl(rawPortal.heroImageDataUrl)) {
      return null;
    }
    const normalizedPortal = normalizeLoginPortal(rawPortal as Partial<AppCustomization['loginPortal']>);
    const loginPortal = {
      ...normalizedPortal,
      kickerText: normalizedPortal.kickerText.trim().slice(0, 80),
      headline: normalizedPortal.headline.trim().slice(0, 140),
      description: normalizedPortal.description.trim().slice(0, 600),
      loginTitle: normalizedPortal.loginTitle.trim().slice(0, 100),
      loginSubtitle: normalizedPortal.loginSubtitle.trim().slice(0, 260),
      footerText: normalizedPortal.footerText.trim().slice(0, 160),
      announcementTitle: (normalizedPortal.announcementTitle || '').trim().slice(0, 100),
      announcementText: (normalizedPortal.announcementText || '').trim().slice(0, 400),
      highlights: normalizedPortal.highlights.slice(0, 5).map((h) => ({
        id: h.id.slice(0, 40),
        title: h.title.trim().slice(0, 90),
        description: h.description.trim().slice(0, 220),
      })),
    };

    return {
      appTitle,
      appSubtitle,
      footerCatatanCetak,
      menuLabels,
      hiddenMenusForNonAdmin,
      extraSatuan,
      extraJabatanTukang,
      extraJenisTransaksi,
      customFields,
      loginPortal,
    };
  };

  const getLocalNetworkUrls = (portNum: number): string[] => {
    try {
      const ifs = os.networkInterfaces();
      const urls: string[] = [];
      for (const key of Object.keys(ifs)) {
        for (const info of ifs[key] || []) {
          if (
            info.family === 'IPv4' &&
            !info.internal &&
            !info.address.startsWith('169.254.')
          ) {
            urls.push(`http://${info.address}:${portNum}`);
          }
        }
      }
      return urls;
    } catch {
      return [];
    }
  };

  // 0. Healthcheck (public)
  app.get('/api/health', (req: Request, res: Response) => {
    const distIndex = path.resolve(process.cwd(), 'dist', 'index.html');
    const host = (req.hostname || '').toLowerCase();
    const isLocalRequest =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
    const portNum = Number(process.env.PORT) || 3000;
    res.json({
      status: 'ok',
      appVersion: APP_VERSION,
      buildId: APP_BUILD_ID,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      distBuilt: fs.existsSync(distIndex),
      ...(isLocalRequest ? { localUrls: getLocalNetworkUrls(portNum) } : {}),
    });
  });

  // 1. Auth & Official SMKN Kiarapedes Portal Status (public)
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const wsId = 'default';
    const store = getWorkspaceStore(wsId);
    const hasEnvAdmin = getEnvAdminPasscode().length > 0;
    const rolesActive: Record<UserRole, boolean> = {
      ADMIN: hasEnvAdmin || store.users.some((u) => u.role === 'ADMIN' && u.isActive),
      BENDAHARA: store.users.some((u) => u.role === 'BENDAHARA' && u.isActive),
      KEPALA_SEKOLAH: store.users.some((u) => u.role === 'KEPALA_SEKOLAH' && u.isActive),
      KETUA: store.users.some((u) => u.role === 'KETUA' && u.isActive),
    };

    res.json({
      buildId: APP_BUILD_ID,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      needsAdminSetup: needsAdminSetup(store),
      rolesActive,
      branding: {
        appTitle: store.appCustomization.appTitle || DEFAULT_APP_CUSTOMIZATION.appTitle,
        appSubtitle: store.appCustomization.appSubtitle || DEFAULT_APP_CUSTOMIZATION.appSubtitle,
        appVersion: APP_VERSION,
        namaSekolah: store.settings.namaSekolah || 'SMK NEGERI KIARAPEDES',
        npsn: store.settings.npsn || '20229754',
        tahunAnggaran: store.settings.tahunAnggaran || '2026',
        kabupatenKota: store.settings.kabupatenKota || 'Kabupaten Purwakarta',
        namaProgram: store.settings.namaProgram || '',
        logoDinasDataUrl: store.settings.logoDinasDataUrl || undefined,
        logoSekolahDataUrl: store.settings.logoSekolahDataUrl || undefined,
        loginPortal: store.appCustomization.loginPortal || DEFAULT_LOGIN_PORTAL,
      },
    });
  });

  // 2. First-run Bootstrap Setup (single official SMKN Kiarapedes store)
  app.post('/api/auth/bootstrap', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const targetWsId = 'default';
    const store = getWorkspaceStore(targetWsId);

    if (!needsAdminSetup(store)) {
      res.status(403).json({
        error:
          'Sistem resmi SMKN Kiarapedes sudah aktif. Silakan masuk menggunakan akun yang terdaftar.',
      });
      return;
    }

    const adminUsername =
      typeof body.adminUsername === 'string' && body.adminUsername.trim().length >= 3
        ? body.adminUsername.trim().toLowerCase()
        : 'admin';
    const adminNama =
      typeof body.adminNama === 'string' && body.adminNama.trim().length >= 2
        ? body.adminNama.trim()
        : 'Administrator SIM-LPJ';
    const adminPassword = typeof body.adminPassword === 'string' ? body.adminPassword : '';

    if (adminPassword.length < 6) {
      res.status(400).json({ error: 'Kata sandi Admin minimal 6 karakter.' });
      return;
    }

    let restoredSettings: SchoolSettings | undefined;
    let restoredCustom: AppCustomization | undefined;
    let restoredRab: RabCategory[] | undefined;
    let restoredTx: TransactionRecord[] | undefined;

    if (body.restoreSnapshot !== undefined && body.restoreSnapshot !== null) {
      if (typeof body.restoreSnapshot !== 'object') {
        res.status(400).json({ error: 'Format snapshot pemulihan tidak valid.' });
        return;
      }
      const snap = body.restoreSnapshot as Record<string, unknown>;
      if (snap.settings !== undefined) {
        if (!validateSettingsPayload(snap.settings)) {
          res.status(400).json({ error: 'Format pengaturan pada data pemulihan tidak valid.' });
          return;
        }
        restoredSettings = snap.settings;
      }
      if (snap.appCustomization !== undefined) {
        const sanitized = sanitizeAppCustomization(snap.appCustomization);
        if (!sanitized) {
          res.status(400).json({ error: 'Format kustomisasi pada data pemulihan tidak valid.' });
          return;
        }
        restoredCustom = sanitized;
      }
      if (snap.rabCategories !== undefined) {
        if (!validateRabPayload(snap.rabCategories)) {
          res.status(400).json({ error: 'Format RAB pada data pemulihan tidak valid.' });
          return;
        }
        restoredRab = snap.rabCategories;
      }
      if (snap.transactions !== undefined) {
        if (!Array.isArray(snap.transactions) || !snap.transactions.every(validateTransactionPayload)) {
          res.status(400).json({ error: 'Format transaksi pada data pemulihan tidak valid.' });
          return;
        }
        restoredTx = snap.transactions;
      }
    }

    const effectiveSettings = restoredSettings || store.settings;
    const now = new Date().toISOString();
    const newUsers: StoredUser[] = [
      {
        id: `usr-admin-${Date.now()}`,
        username: adminUsername,
        namaLengkap: adminNama,
        nip: typeof body.adminNip === 'string' ? body.adminNip.trim() : '-',
        role: 'ADMIN',
        passwordHash: hashPassword(adminPassword),
        isActive: true,
        createdAt: now,
      },
    ];

    const optionalRoles: {
      role: UserRole;
      passKey: string;
      userKey: string;
      defaultUsername: string;
      defaultNama: string;
      defaultNip: string;
    }[] = [
      {
        role: 'BENDAHARA',
        passKey: 'bendaharaPassword',
        userKey: 'bendaharaUsername',
        defaultUsername: 'bendahara',
        defaultNama: effectiveSettings.bendaharaNama,
        defaultNip: effectiveSettings.bendaharaNip,
      },
      {
        role: 'KEPALA_SEKOLAH',
        passKey: 'kepalaSekolahPassword',
        userKey: 'kepalaSekolahUsername',
        defaultUsername: 'kepalasekolah',
        defaultNama: effectiveSettings.kepalaSekolahNama,
        defaultNip: effectiveSettings.kepalaSekolahNip,
      },
      {
        role: 'KETUA',
        passKey: 'ketuaPassword',
        userKey: 'ketuaUsername',
        defaultUsername: 'ketua',
        defaultNama: effectiveSettings.ppkNama,
        defaultNip: effectiveSettings.ppkNip,
      },
    ];

    for (const opt of optionalRoles) {
      const pw = typeof body[opt.passKey] === 'string' ? (body[opt.passKey] as string) : '';
      if (pw.length > 0) {
        if (pw.length < 6) {
          res.status(400).json({
            error: `Kata sandi untuk ${opt.defaultUsername} minimal 6 karakter.`,
          });
          return;
        }
        const uname =
          typeof body[opt.userKey] === 'string' && (body[opt.userKey] as string).trim().length >= 3
            ? (body[opt.userKey] as string).trim().toLowerCase()
            : opt.defaultUsername;
        if (newUsers.some((u) => u.username === uname)) {
          res.status(400).json({ error: `Username "${uname}" tidak boleh duplikat.` });
          return;
        }
        newUsers.push({
          id: `usr-${opt.role.toLowerCase()}-${Date.now()}`,
          username: uname,
          namaLengkap: opt.defaultNama,
          nip: opt.defaultNip,
          role: opt.role,
          passwordHash: hashPassword(pw),
          isActive: true,
          createdAt: now,
        });
      }
    }

    const migratedRestored = migrateLpjState({
      settings: restoredSettings || store.settings,
      appCustomization: restoredCustom || store.appCustomization,
      rabCategories: restoredRab || store.rabCategories,
      transactions: restoredTx || store.transactions,
    });
    store.schemaVersion = CURRENT_SCHEMA_VERSION;
    store.settings = migratedRestored.settings;
    store.appCustomization = migratedRestored.appCustomization;
    store.rabCategories = migratedRestored.rabCategories;
    store.transactions = migratedRestored.transactions;

    store.users = newUsers;
    store.openAccess = false;
    persistWorkspaceStore(targetWsId);

    const adminUser = newUsers[0];
    const token = signSessionToken({
      sub: adminUser.id,
      username: adminUser.username,
      namaLengkap: adminUser.namaLengkap,
      nip: adminUser.nip,
      role: 'ADMIN',
      workspaceId: targetWsId,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });

    res.status(201).json({
      token,
      workspaceId: targetWsId,
      user: sanitizeUser(adminUser, targetWsId),
    });
  });

  // 3. Login (strictly registered SMKN Kiarapedes accounts)
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const role = typeof body.role === 'string' ? (body.role as UserRole) : null;
    const username =
      typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const wsId = 'default';

    if (!role || !VALID_ROLES.includes(role) || !username || !password) {
      res.status(400).json({ error: 'Peran, username, dan kata sandi wajib diisi.' });
      return;
    }

    const store = getWorkspaceStore(wsId);

    // Check env ADMIN_PASSCODE override if logging in as ADMIN
    const envPasscode = getEnvAdminPasscode();
    if (role === 'ADMIN' && envPasscode.length > 0 && username === 'admin') {
      if (timingSafeTextEqual(password, envPasscode)) {
        const payload: SessionPayload = {
          sub: 'env-admin',
          username: 'admin',
          namaLengkap: 'Administrator Sistem',
          nip: '-',
          role: 'ADMIN',
          workspaceId: 'default',
          isEnvAdmin: true,
          exp: Date.now() + 12 * 60 * 60 * 1000,
        };
        const token = signSessionToken(payload);
        res.json({
          token,
          workspaceId: 'default',
          user: {
            id: payload.sub,
            username: payload.username,
            namaLengkap: payload.namaLengkap,
            nip: payload.nip,
            role: payload.role,
            isActive: true,
            workspaceId: 'default',
          },
        });
        return;
      }
    }

    const user = store.users.find(
      (u) => u.username.toLowerCase() === username && u.role === role && u.isActive
    );

    if (!user || !verifyPasswordHash(password, user.passwordHash)) {
      res.status(401).json({ error: 'Username, peran, atau kata sandi tidak sesuai.' });
      return;
    }

    const token = signSessionToken({
      sub: user.id,
      username: user.username,
      namaLengkap: user.namaLengkap,
      nip: user.nip,
      role: user.role,
      workspaceId: wsId,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });

    res.json({
      token,
      workspaceId: wsId,
      user: sanitizeUser(user, wsId),
    });
  });

  // 4. Current User
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const u = req.authUser!;
    res.json({
      user: {
        id: u.sub,
        username: u.username,
        namaLengkap: u.namaLengkap,
        nip: u.nip,
        role: u.role,
        isActive: true,
        workspaceId: u.workspaceId,
        isOpenAccess: Boolean(u.isOpenAccess),
      },
    });
  });

  // 5. Change own password
  app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const u = req.authUser!;
    const store = req.workspaceStore!;
    const wsId = req.workspaceId!;
    if (u.isEnvAdmin) {
      res.status(400).json({
        error: 'Akun ADMIN_PASSCODE dikelola melalui Secrets/Environment server.',
      });
      return;
    }
    if (u.isOpenAccess) {
      res.status(400).json({
        error:
          'Anda sedang dalam Mode Akses Terbuka tanpa sandi. Buat akun ber-sandi melalui menu Manajemen Akun jika ingin mengaktifkan login kata sandi.',
      });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    const stored = store.users.find((x) => x.id === u.sub);
    if (!stored || !verifyPasswordHash(currentPassword, stored.passwordHash)) {
      res.status(401).json({ error: 'Kata sandi saat ini tidak sesuai.' });
      return;
    }
    stored.passwordHash = hashPassword(newPassword);
    persistWorkspaceStore(wsId);
    res.json({ ok: true });
  });

  // 6. Admin User Management Routes
  app.get(
    '/api/users',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      res.json({
        users: store.users.map((u) => sanitizeUser(u, wsId)),
      });
    }
  );

  app.post(
    '/api/users',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      const body = req.body as Record<string, unknown>;
      const username =
        typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
      const namaLengkap =
        typeof body.namaLengkap === 'string' ? body.namaLengkap.trim() : '';
      const nip = typeof body.nip === 'string' ? body.nip.trim() : '-';
      const role = typeof body.role === 'string' ? (body.role as UserRole) : null;
      const password = typeof body.password === 'string' ? body.password : '';

      if (username.length < 3 || !/^[a-z0-9._-]+$/.test(username)) {
        res.status(400).json({
          error: 'Username minimal 3 karakter (huruf kecil, angka, titik, atau garis bawah).',
        });
        return;
      }
      if (namaLengkap.length < 2) {
        res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
        return;
      }
      if (!role || !VALID_ROLES.includes(role)) {
        res.status(400).json({ error: 'Peran pengguna tidak valid.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
        return;
      }
      if (store.users.some((u) => u.username.toLowerCase() === username)) {
        res.status(409).json({ error: 'Username sudah terdaftar.' });
        return;
      }

      const created: StoredUser = {
        id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        username,
        namaLengkap,
        nip: nip || '-',
        role,
        passwordHash: hashPassword(password),
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      store.users.push(created);
      persistWorkspaceStore(wsId);
      res.status(201).json({ user: sanitizeUser(created, wsId) });
    }
  );

  app.put(
    '/api/users/:id',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      const targetId = req.params.id;
      const target = store.users.find((u) => u.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      const body = req.body as Record<string, unknown>;
      if (typeof body.namaLengkap === 'string' && body.namaLengkap.trim().length >= 2) {
        target.namaLengkap = body.namaLengkap.trim();
      }
      if (typeof body.nip === 'string') {
        target.nip = body.nip.trim() || '-';
      }
      if (typeof body.role === 'string' && VALID_ROLES.includes(body.role as UserRole)) {
        target.role = body.role as UserRole;
      }
      if (typeof body.isActive === 'boolean') {
        if (target.id === req.authUser?.sub && !body.isActive) {
          res.status(400).json({ error: 'Tidak dapat menonaktifkan akun yang sedang dipakai.' });
          return;
        }
        target.isActive = body.isActive;
      }
      if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
        if (body.newPassword.length < 6) {
          res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
          return;
        }
        target.passwordHash = hashPassword(body.newPassword);
      }

      persistWorkspaceStore(wsId);
      if (target.isActive === false) {
        revokeUserClients(wsId, target.id);
      }
      res.json({ user: sanitizeUser(target, wsId) });
    }
  );

  app.delete(
    '/api/users/:id',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      const targetId = req.params.id;
      if (targetId === req.authUser?.sub) {
        res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang aktif.' });
        return;
      }
      const idx = store.users.findIndex((u) => u.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      store.users.splice(idx, 1);
      persistWorkspaceStore(wsId);
      revokeUserClients(wsId, targetId);
      res.json({ ok: true });
    }
  );

  // 7. LPJ Data Routes (Authenticated & Workspace-Scoped)
  app.get('/api/lpj/state', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const store = req.workspaceStore!;
    res.json({
      buildId: APP_BUILD_ID,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      workspaceId: req.workspaceId,
      openAccess: Boolean(store.openAccess),
      settings: store.settings,
      appCustomization: store.appCustomization,
      rabCategories: store.rabCategories,
      transactions: store.transactions,
    });
  });

  app.put(
    '/api/admin/customization',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      const sanitized = sanitizeAppCustomization(req.body?.appCustomization);
      if (!sanitized) {
        res.status(400).json({ error: 'Konfigurasi kustomisasi aplikasi tidak valid.' });
        return;
      }
      store.appCustomization = sanitized;
      persistWorkspaceStore(wsId);
      broadcastWorkspaceEvent(wsId, {
        type: 'customization:updated',
        appCustomization: store.appCustomization,
        actorName: req.authUser?.namaLengkap,
      });
      res.json({ appCustomization: store.appCustomization });
    }
  );

  app.put(
    '/api/lpj/settings',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      const incoming = req.body?.settings;
      if (!validateSettingsPayload(incoming)) {
        res.status(400).json({ error: 'Data pengaturan sekolah atau format logo gambar tidak valid.' });
        return;
      }
      store.settings = incoming;
      persistWorkspaceStore(wsId);
      broadcastWorkspaceEvent(wsId, {
        type: 'settings:updated',
        settings: store.settings,
        actorName: req.authUser?.namaLengkap,
      });
      res.json({ settings: store.settings });
    }
  );

  app.put(
    '/api/lpj/rab',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      const incoming = req.body?.rabCategories;
      if (!validateRabPayload(incoming)) {
        res.status(400).json({ error: 'Data pagu RAB tidak valid.' });
        return;
      }
      store.rabCategories = incoming;
      persistWorkspaceStore(wsId);
      broadcastWorkspaceEvent(wsId, {
        type: 'rab:updated',
        rabCategories: store.rabCategories,
        actorName: req.authUser?.namaLengkap,
      });
      res.json({ rabCategories: store.rabCategories });
    }
  );

  app.post(
    '/api/lpj/transactions',
    requireAuth,
    requireRole(['ADMIN', 'BENDAHARA']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      const rawTx = req.body?.transaction;
      if (!validateTransactionPayload(rawTx)) {
        res.status(400).json({ error: 'Data transaksi, lampiran nota, atau foto dokumentasi tidak valid.' });
        return;
      }
      const tx = normalizeTransactionRecord(rawTx, store.settings);
      const existingIdx = store.transactions.findIndex((t) => t.id === tx.id);
      if (existingIdx !== -1) {
        store.transactions[existingIdx] = tx;
        persistWorkspaceStore(wsId);
        broadcastWorkspaceEvent(wsId, {
          type: 'tx:updated',
          transaction: tx,
          actorName: req.authUser?.namaLengkap,
        });
        res.status(200).json({ transaction: tx });
        return;
      }
      store.transactions = [tx, ...store.transactions];
      persistWorkspaceStore(wsId);
      broadcastWorkspaceEvent(wsId, {
        type: 'tx:created',
        transaction: tx,
        actorName: req.authUser?.namaLengkap,
      });
      res.status(201).json({ transaction: tx });
    }
  );

  app.put(
    '/api/lpj/transactions/:id',
    requireAuth,
    requireRole(['ADMIN', 'BENDAHARA']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      const txId = req.params.id;
      const rawTx = req.body?.transaction;
      if (!validateTransactionPayload(rawTx)) {
        res.status(400).json({ error: 'Data transaksi, lampiran nota, atau foto dokumentasi tidak valid.' });
        return;
      }
      const idx = store.transactions.findIndex((t) => t.id === txId);
      if (idx === -1) {
        res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
        return;
      }
      const normalized = normalizeTransactionRecord({ ...rawTx, id: txId }, store.settings);
      store.transactions[idx] = normalized;
      persistWorkspaceStore(wsId);
      broadcastWorkspaceEvent(wsId, {
        type: 'tx:updated',
        transaction: store.transactions[idx],
        actorName: req.authUser?.namaLengkap,
      });
      res.json({ transaction: store.transactions[idx] });
    }
  );

  app.delete(
    '/api/lpj/transactions/:id',
    requireAuth,
    requireRole(['ADMIN', 'BENDAHARA']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      const txId = req.params.id;
      const idx = store.transactions.findIndex((t) => t.id === txId);
      if (idx === -1) {
        res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
        return;
      }
      store.transactions.splice(idx, 1);
      persistWorkspaceStore(wsId);
      broadcastWorkspaceEvent(wsId, {
        type: 'tx:deleted',
        txId,
        actorName: req.authUser?.namaLengkap,
      });
      res.json({ ok: true });
    }
  );

  // 8. Verification / Approval Route (Kepala Sekolah, Ketua, or Admin)
  app.patch(
    '/api/lpj/transactions/:id/approval',
    requireAuth,
    requireRole(['KEPALA_SEKOLAH', 'KETUA', 'ADMIN']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      const txId = req.params.id;
      const tx = store.transactions.find((t) => t.id === txId);
      if (!tx) {
        res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const status = typeof body.status === 'string' ? (body.status as ApprovalStatus) : null;
      const catatan = typeof body.catatan === 'string' ? body.catatan.trim() : '';

      if (!status || !VALID_APPROVAL_STATUS.includes(status)) {
        res.status(400).json({ error: 'Status persetujuan tidak valid.' });
        return;
      }

      const actor = req.authUser!;
      let targetField: 'approvalKepalaSekolah' | 'approvalKetua' =
        actor.role === 'KEPALA_SEKOLAH' ? 'approvalKepalaSekolah' : 'approvalKetua';

      if (actor.role === 'ADMIN' && body.target === 'KEPALA_SEKOLAH') {
        targetField = 'approvalKepalaSekolah';
      } else if (actor.role === 'ADMIN' && body.target === 'KETUA') {
        targetField = 'approvalKetua';
      }

      tx[targetField] = {
        status,
        oleh: actor.namaLengkap,
        nip: actor.nip,
        tanggal: new Date().toISOString().slice(0, 10),
        catatan,
      };

      persistWorkspaceStore(wsId);
      broadcastWorkspaceEvent(wsId, {
        type: 'tx:updated',
        transaction: tx,
        actorName: actor.namaLengkap,
      });
      res.json({ transaction: tx });
    }
  );

  app.post(
    '/api/lpj/restore',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      const body = req.body as {
        settings?: unknown;
        appCustomization?: unknown;
        rabCategories?: unknown;
        transactions?: unknown;
      };
      if (body.settings !== undefined && !validateSettingsPayload(body.settings)) {
        res.status(400).json({ error: 'Format pengaturan pada berkas backup tidak valid.' });
        return;
      }
      let nextCustom: AppCustomization | null = null;
      if (body.appCustomization !== undefined) {
        nextCustom = sanitizeAppCustomization(body.appCustomization);
        if (!nextCustom) {
          res.status(400).json({ error: 'Format kustomisasi aplikasi pada berkas backup tidak valid.' });
          return;
        }
      }
      if (body.rabCategories !== undefined && !validateRabPayload(body.rabCategories)) {
        res.status(400).json({ error: 'Format RAB pada berkas backup tidak valid.' });
        return;
      }
      if (
        body.transactions !== undefined &&
        (!Array.isArray(body.transactions) || !body.transactions.every(validateTransactionPayload))
      ) {
        res.status(400).json({ error: 'Format transaksi pada berkas backup tidak valid.' });
        return;
      }
      const migrated = migrateLpjState({
        settings:
          body.settings && validateSettingsPayload(body.settings) ? body.settings : store.settings,
        appCustomization: nextCustom || store.appCustomization,
        rabCategories:
          body.rabCategories && validateRabPayload(body.rabCategories)
            ? body.rabCategories
            : store.rabCategories,
        transactions:
          Array.isArray(body.transactions) && body.transactions.every(validateTransactionPayload)
            ? body.transactions
            : store.transactions,
      });
      store.schemaVersion = CURRENT_SCHEMA_VERSION;
      store.settings = migrated.settings;
      store.appCustomization = migrated.appCustomization;
      store.rabCategories = migrated.rabCategories;
      store.transactions = migrated.transactions;
      persistWorkspaceStore(wsId);
      broadcastWorkspaceEvent(wsId, {
        type: 'state:sync',
        buildId: APP_BUILD_ID,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        openAccess: Boolean(store.openAccess),
        settings: store.settings,
        appCustomization: store.appCustomization,
        rabCategories: store.rabCategories,
        transactions: store.transactions,
        actorName: req.authUser?.namaLengkap,
      });
      res.json({
        settings: store.settings,
        appCustomization: store.appCustomization,
        rabCategories: store.rabCategories,
        transactions: store.transactions,
      });
    }
  );

  app.post(
    '/api/lpj/reset-sample',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      store.settings = { ...DEFAULT_SCHOOL_SETTINGS };
      store.rabCategories = DEFAULT_RAB_CATEGORIES.map((r) => ({
        ...r,
        subPekerjaan: r.subPekerjaan ? r.subPekerjaan.map((s) => ({ ...s })) : [],
      }));
      persistWorkspaceStore(wsId);
      broadcastWorkspaceEvent(wsId, {
        type: 'state:sync',
        buildId: APP_BUILD_ID,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        openAccess: Boolean(store.openAccess),
        settings: store.settings,
        appCustomization: store.appCustomization,
        rabCategories: store.rabCategories,
        transactions: store.transactions,
        actorName: req.authUser?.namaLengkap,
      });
      res.json({
        settings: store.settings,
        rabCategories: store.rabCategories,
        transactions: store.transactions,
      });
    }
  );

  app.post(
    '/api/lpj/clear-transactions',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      store.transactions = [];
      persistWorkspaceStore(wsId);
      broadcastWorkspaceEvent(wsId, {
        type: 'state:sync',
        buildId: APP_BUILD_ID,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        openAccess: Boolean(store.openAccess),
        settings: store.settings,
        appCustomization: store.appCustomization,
        rabCategories: store.rabCategories,
        transactions: store.transactions,
        actorName: req.authUser?.namaLengkap,
      });
      res.json({ transactions: [] });
    }
  );

  app.post(
    '/api/lpj/renumber',
    requireAuth,
    requireRole(['ADMIN', 'BENDAHARA']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = req.workspaceStore!;
      const wsId = req.workspaceId!;
      const renumbered = renumberTransactionsChronologically(
        store.transactions,
        store.settings
      ).map((tx) => normalizeTransactionRecord(tx, store.settings));
      store.transactions = renumbered;
      persistWorkspaceStore(wsId);
      broadcastWorkspaceEvent(wsId, {
        type: 'state:sync',
        buildId: APP_BUILD_ID,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        openAccess: Boolean(store.openAccess),
        settings: store.settings,
        appCustomization: store.appCustomization,
        rabCategories: store.rabCategories,
        transactions: store.transactions,
        actorName: req.authUser?.namaLengkap,
      });
      res.json({ transactions: store.transactions });
    }
  );

  // Catch unmatched /api/* routes with clean JSON 404
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // WebSocket Real-Time Sync Server (/ws/sync)
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws/sync',
    maxPayload: 64 * 1024,
  });

  const heartbeatInterval = setInterval(() => {
    for (const room of workspaceRooms.values()) {
      for (const client of Array.from(room)) {
        if (!client.alive) {
          removeClientFromRoom(client);
          try {
            client.ws.terminate();
          } catch {
            // Ignore terminate error
          }
          continue;
        }
        client.alive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      }
    }
  }, 25_000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  wss.on('connection', (ws: WebSocket) => {
    let clientMeta: SyncClientMeta | null = null;

    const authTimeout = setTimeout(() => {
      if (!clientMeta && ws.readyState === WebSocket.OPEN) {
        ws.close(4003, 'Autentikasi WebSocket kedaluwarsa.');
      }
    }, 5_000);

    ws.on('pong', () => {
      if (clientMeta) {
        clientMeta.alive = true;
      }
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown> | null = null;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'auth' && typeof msg.token === 'string') {
        const payload = verifySessionToken(msg.token.trim());
        if (!payload || payload.isOpenAccess || payload.workspaceId !== 'default') {
          ws.close(4001, 'Token sesi tidak valid.');
          return;
        }
        const wsId = 'default';
        const store = getWorkspaceStore(wsId);
        if (payload.isEnvAdmin) {
          if (getEnvAdminPasscode().length === 0) {
            ws.close(4001, 'Sesi admin tidak aktif.');
            return;
          }
        } else {
          const found = store.users.find((u) => u.id === payload.sub && u.isActive);
          if (!found) {
            ws.close(4001, 'Akun tidak terdaftar atau sudah dinonaktifkan.');
            return;
          }
        }

        clearTimeout(authTimeout);
        if (clientMeta) {
          removeClientFromRoom(clientMeta);
        }
        clientMeta = {
          ws,
          workspaceId: wsId,
          userId: payload.sub,
          namaLengkap: payload.namaLengkap,
          isOpenAccess: false,
          alive: true,
        };
        addClientToRoom(clientMeta);

        // Send authoritative full state + buildId on connect/reconnect
        ws.send(
          JSON.stringify({
            type: 'state:sync',
            buildId: APP_BUILD_ID,
            schemaVersion: CURRENT_SCHEMA_VERSION,
            workspaceId: wsId,
            openAccess: Boolean(store.openAccess),
            settings: store.settings,
            appCustomization: store.appCustomization,
            rabCategories: store.rabCategories,
            transactions: store.transactions,
            timestamp: Date.now(),
          })
        );
        return;
      }

      if (!clientMeta) return;
      clientMeta.alive = true;

      if (msg.type === 'sync:request') {
        const store = getWorkspaceStore(clientMeta.workspaceId);
        ws.send(
          JSON.stringify({
            type: 'state:sync',
            buildId: APP_BUILD_ID,
            schemaVersion: CURRENT_SCHEMA_VERSION,
            workspaceId: clientMeta.workspaceId,
            openAccess: Boolean(store.openAccess),
            settings: store.settings,
            appCustomization: store.appCustomization,
            rabCategories: store.rabCategories,
            transactions: store.transactions,
            timestamp: Date.now(),
          })
        );
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      if (clientMeta) {
        removeClientFromRoom(clientMeta);
        clientMeta = null;
      }
    });

    ws.on('error', () => {
      clearTimeout(authTimeout);
      if (clientMeta) {
        removeClientFromRoom(clientMeta);
        clientMeta = null;
      }
    });
  });

  // Vite dev middleware or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.resolve(distDir, 'index.html');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      if (!fs.existsSync(indexHtml)) {
        res.status(503).send('Aplikasi belum dibuild. Jalankan npm run build terlebih dahulu.');
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.sendFile(indexHtml);
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SIM-LPJ Revitalisasi SMKN Kiarapedes (v${APP_VERSION}) berjalan di port ${PORT}`);
    console.log(`  - Akses laptop ini      : http://localhost:${PORT}`);
    for (const lanUrl of getLocalNetworkUrls(PORT)) {
      console.log(`  - Akses tim satu Wi-Fi  : ${lanUrl}`);
    }
  });
}

startServer();
