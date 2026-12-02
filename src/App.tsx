/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import type { User } from 'firebase/auth';
import { Menu, Plus, ArrowDownLeft, AlertTriangle, CheckCircle2, X, Share2, Check, RefreshCw, Cloud, UploadCloud } from 'lucide-react';
import {
  ActiveTab,
  AppCustomization,
  ApprovalStatus,
  AuthUser,
  RabCategory,
  SchoolSettings,
  TransactionCategoryType,
  TransactionRecord,
  UserRole,
} from './types/lpj';
import {
  DEFAULT_APP_CUSTOMIZATION,
  DEFAULT_RAB_CATEGORIES,
  DEFAULT_SCHOOL_SETTINGS,
  INITIAL_TRANSACTIONS,
} from './config/defaults';
import { APP_VERSION } from './config/version';
import {
  isServerStateEmptyDefault,
  loadVaultSnapshot,
  LocalVaultSnapshot,
  saveConfigMirrorSync,
  saveVaultSnapshot,
} from './utils/localVault';
import {
  buildLpjSnapshotPayload,
  googleDriveSignIn,
  googleDriveSignOut,
  initGoogleDriveAuth,
  loadDriveFilePreference,
} from './utils/googleDriveSync';
import { migrateLpjState, normalizeTransactionRecord } from './utils/migrations';
import { Sidebar } from './components/Sidebar';
import { LoginBranding, LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { DailyReportView } from './components/DailyReportView';
import { WeeklyReportView } from './components/WeeklyReportView';
import { MonthlyReportView } from './components/MonthlyReportView';
import { ReceiptPrintView } from './components/ReceiptPrintView';
import { SuratPenerimaanView } from './components/SuratPenerimaanView';
import { HonorTukangView } from './components/HonorTukangView';
import { LaporanNotaView } from './components/LaporanNotaView';
import { BkuLedgerView } from './components/BkuLedgerView';
import { UsersAdminView } from './components/UsersAdminView';
import { AppEditorAdminView } from './components/AppEditorAdminView';
import { SettingsView } from './components/SettingsView';
import { TransactionModal } from './components/TransactionModal';
import { GoogleDriveSyncPanel } from './components/GoogleDriveSyncPanel';

const TAB_TITLES: Record<ActiveTab, string> = {
  dashboard: 'Ringkasan Anggaran',
  transaksi: 'Transaksi & Pajak Real-Time',
  bku: 'Buku Kas Umum (BKU)',
  'laporan-harian': 'Buku Laporan Harian',
  'laporan-mingguan': 'Laporan Keuangan Mingguan (Buku Rekening)',
  'laporan-bulanan': 'Buku Laporan Bulanan',
  kwitansi: 'Kwitansi Pembelian Siap Cetak',
  'surat-penerimaan': 'Form Pemesanan, BAPB, BAST & Invoice Suplayer',
  'honor-tukang': 'Daftar Honor Tukang Siap Cetak',
  'laporan-nota': 'Laporan Nota Pembelian',
  'manajemen-akun': 'Manajemen Akun & Akses',
  'editor-aplikasi': 'Editor & Kustomisasi Aplikasi',
  pengaturan: 'Pengaturan Sekolah & RAB',
};

const DEFAULT_ROLES_ACTIVE: Record<UserRole, boolean> = {
  ADMIN: false,
  BENDAHARA: false,
  KEPALA_SEKOLAH: false,
  KETUA: false,
};

export default function App() {
  // Auth session state strictly kept in React memory (never localStorage/sessionStorage)
  const [linkCopied, setLinkCopied] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [rolesActive, setRolesActive] = useState<Record<UserRole, boolean>>(DEFAULT_ROLES_ACTIVE);
  const [loginBranding, setLoginBranding] = useState<LoginBranding | undefined>(undefined);

  // LPJ Data synced from server
  const [settings, setSettings] = useState<SchoolSettings>(DEFAULT_SCHOOL_SETTINGS);
  const [appCustomization, setAppCustomization] = useState<AppCustomization>(
    DEFAULT_APP_CUSTOMIZATION
  );
  const [rabCategories, setRabCategories] = useState<RabCategory[]>(DEFAULT_RAB_CATEGORIES);
  const [transactions, setTransactions] = useState<TransactionRecord[]>(INITIAL_TRANSACTIONS);
  const [dataLoading, setDataLoading] = useState(false);
  const [localVault, setLocalVault] = useState<LocalVaultSnapshot | null>(null);
  const hasHydratedRef = useRef<boolean>(false);
  const initialBuildIdRef = useRef<string | null>(null);
  const settingsRef = useRef<SchoolSettings>(settings);
  settingsRef.current = settings;
  const tabInstanceIdRef = useRef<string>(
    `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const [pendingUpdateBuildId, setPendingUpdateBuildId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [defaultJenisModal, setDefaultJenisModal] =
    useState<TransactionCategoryType>('MATERIAL');
  const [selectedReceiptTxId, setSelectedReceiptTxId] = useState<string | null>(null);

  // Change password modal
  const [isChangePwOpen, setIsChangePwOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [pwStatusMsg, setPwStatusMsg] = useState('');
  const [pwErrorMsg, setPwErrorMsg] = useState('');

  // In-app confirmation dialog state (avoids window.confirm inside iframe)
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  // Google Drive primary storage & Admin sync state (token stays in memory)
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [driveHasPendingChanges, setDriveHasPendingChanges] = useState(false);
  const [lastDriveSyncAt, setLastDriveSyncAt] = useState<string | null>(
    () => loadDriveFilePreference()?.lastSyncedAt || null
  );
  const [isDriveModalOpen, setIsDriveModalOpen] = useState(false);

  useEffect(() => {
    const unsubscribe = initGoogleDriveAuth(
      (user, token) => {
        setDriveUser(user);
        setDriveAccessToken(token);
      },
      () => {
        setDriveUser(null);
        setDriveAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleDriveSignIn = useCallback(async () => {
    const res = await googleDriveSignIn();
    if (res) {
      setDriveUser(res.user);
      setDriveAccessToken(res.accessToken);
    }
  }, []);

  const handleDriveSignOut = useCallback(async () => {
    await googleDriveSignOut();
    setDriveUser(null);
    setDriveAccessToken(null);
  }, []);

  const handleDriveSyncCompleted = useCallback((syncedAtIso: string) => {
    setLastDriveSyncAt(syncedAtIso);
    setDriveHasPendingChanges(false);
  }, []);

  const handleServerBuildId = useCallback((serverBuildId?: unknown) => {
    if (typeof serverBuildId !== 'string' || !serverBuildId.trim()) return;
    if (initialBuildIdRef.current === null) {
      initialBuildIdRef.current = serverBuildId;
    } else if (initialBuildIdRef.current !== serverBuildId) {
      setPendingUpdateBuildId(serverBuildId);
    }
  }, []);

  const refreshAuthStatus = useCallback(
    async (silent = false) => {
      if (!silent) {
        setAuthStatusLoading(true);
      }
      try {
        const res = await fetch('/api/auth/status', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          handleServerBuildId(data.buildId);
          setNeedsAdminSetup(Boolean(data.needsAdminSetup));
          if (data.rolesActive) {
            setRolesActive(data.rolesActive);
          }
          if (data.branding) {
            setLoginBranding(data.branding);
          }
        }
      } catch {
        // Ignore network hiccup
      } finally {
        if (!silent) {
          setAuthStatusLoading(false);
        }
      }
    },
    [handleServerBuildId]
  );

  useEffect(() => {
    if (window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    let mounted = true;
    const init = async () => {
      const vault = await loadVaultSnapshot();
      if (mounted && vault) {
        setLocalVault(vault);
      }
      await refreshAuthStatus(Boolean(authToken));
    };
    init();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time multi-device WebSocket sync (/ws/sync)
  const wsRef = useRef<WebSocket | null>(null);
  const [remoteSyncNotice, setRemoteSyncNotice] = useState<string>('');
  const noticeTimerRef = useRef<number | null>(null);

  const flashRemoteSyncNotice = useCallback((actorName?: string, actionLabel?: string) => {
    if (!actionLabel) return;
    const msg = actorName ? `${actionLabel} oleh ${actorName}` : actionLabel;
    setRemoteSyncNotice(msg);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setRemoteSyncNotice('');
    }, 3500);
  }, []);

  const notifyOtherTabs = useCallback((kind: 'vault-updated' | 'lpj-sync-trigger') => {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      const ch = new BroadcastChannel('sim_lpj_smkn_kiarapedes_sync');
      ch.postMessage({ type: kind, senderId: tabInstanceIdRef.current, ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }, []);

  const fetchLpjState = useCallback(
    async (token: string, userRole?: UserRole, silent = false) => {
      if (!silent) {
        setDataLoading(true);
      }
      try {
        const res = await fetch('/api/lpj/state', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          hasHydratedRef.current = false;
          setAuthToken(null);
          setCurrentUser(null);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          handleServerBuildId(data.buildId);
          const serverState = migrateLpjState({
            settings: (data.settings || DEFAULT_SCHOOL_SETTINGS) as SchoolSettings,
            appCustomization: (data.appCustomization ||
              DEFAULT_APP_CUSTOMIZATION) as AppCustomization,
            rabCategories: Array.isArray(data.rabCategories)
              ? (data.rabCategories as RabCategory[])
              : DEFAULT_RAB_CATEGORIES,
            transactions: Array.isArray(data.transactions)
              ? (data.transactions as TransactionRecord[])
              : INITIAL_TRANSACTIONS,
          });

          const vault = await loadVaultSnapshot();
          const vaultHasData = Boolean(
            vault && (vault.transactions.length > 0 || vault.hasCustomState)
          );

          if (isServerStateEmptyDefault(serverState) && vaultHasData && vault) {
            if (userRole === 'ADMIN') {
              try {
                const restoreRes = await fetch('/api/lpj/restore', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    settings: vault.settings,
                    appCustomization: vault.appCustomization,
                    rabCategories: vault.rabCategories,
                    transactions: vault.transactions,
                  }),
                });
                if (restoreRes.ok) {
                  const restored = await restoreRes.json();
                  const nextState = migrateLpjState({
                    settings: (restored.settings || vault.settings) as SchoolSettings,
                    appCustomization: (restored.appCustomization ||
                      vault.appCustomization) as AppCustomization,
                    rabCategories: Array.isArray(restored.rabCategories)
                      ? (restored.rabCategories as RabCategory[])
                      : vault.rabCategories,
                    transactions: Array.isArray(restored.transactions)
                      ? (restored.transactions as TransactionRecord[])
                      : vault.transactions,
                  });
                  setSettings(nextState.settings);
                  setAppCustomization(nextState.appCustomization);
                  setRabCategories(nextState.rabCategories);
                  setTransactions(nextState.transactions);
                  await saveVaultSnapshot(nextState);
                  const freshVault = await loadVaultSnapshot();
                  if (freshVault) setLocalVault(freshVault);
                  hasHydratedRef.current = true;
                  flashRemoteSyncNotice(
                    undefined,
                    'Data tersimpan di perangkat otomatis dipulihkan ke server'
                  );
                  return;
                }
              } catch {
                // Fall back to server state if restore call fails
              }
            } else {
              const migratedVault = migrateLpjState(vault);
              setSettings(migratedVault.settings);
              setAppCustomization(migratedVault.appCustomization);
              setRabCategories(migratedVault.rabCategories);
              setTransactions(migratedVault.transactions);
              hasHydratedRef.current = true;
              flashRemoteSyncNotice(
                undefined,
                'Menampilkan data tersimpan dari perangkat (masuk sebagai Admin untuk sinkronisasi permanen ke server)'
              );
              return;
            }
          }

          setSettings(serverState.settings);
          setAppCustomization(serverState.appCustomization);
          setRabCategories(serverState.rabCategories);
          setTransactions(serverState.transactions);
          await saveVaultSnapshot(serverState);
          const freshVault = await loadVaultSnapshot();
          if (freshVault) setLocalVault(freshVault);
          hasHydratedRef.current = true;
        }
      } finally {
        if (!silent) {
          setDataLoading(false);
        }
      }
    },
    [flashRemoteSyncNotice, handleServerBuildId]
  );

  const handleLoginSuccess = (token: string, user: AuthUser) => {
    hasHydratedRef.current = false;
    setAuthToken(token);
    setCurrentUser(user);
    setActiveTab('dashboard');
    fetchLpjState(token, user.role);
  };

  const handleLogout = useCallback(() => {
    hasHydratedRef.current = false;
    setAuthToken(null);
    setCurrentUser(null);
    setActiveTab('dashboard');
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  // Keep IndexedDB vault synced with every local or WebSocket update after hydration
  useEffect(() => {
    if (!authToken || !hasHydratedRef.current) return;
    let active = true;
    saveVaultSnapshot({
      settings,
      appCustomization,
      rabCategories,
      transactions,
    }).then(async () => {
      const updated = await loadVaultSnapshot();
      if (active && updated) {
        setLocalVault(updated);
        notifyOtherTabs('vault-updated');
      }
    });
    return () => {
      active = false;
    };
  }, [authToken, settings, appCustomization, rabCategories, transactions, notifyOtherTabs]);

  // Automatic app update reload when a new server buildId is detected (when safe/no open modal)
  useEffect(() => {
    if (!pendingUpdateBuildId) return;
    if (isTxModalOpen || isChangePwOpen || Boolean(confirmAction)) return;
    setRemoteSyncNotice('Pembaruan aplikasi versi terbaru tersedia — memuat ulang perangkat...');
    const timer = window.setTimeout(() => {
      window.location.reload();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [pendingUpdateBuildId, isTxModalOpen, isChangePwOpen, confirmAction]);

  // Periodic background version check, focus/online sync, and same-browser cross-tab sync
  useEffect(() => {
    const triggerCheckAndSync = () => {
      refreshAuthStatus(true);
      if (authToken) {
        const sock = wsRef.current;
        if (sock && sock.readyState === WebSocket.OPEN) {
          sock.send(JSON.stringify({ type: 'sync:request' }));
        } else {
          fetchLpjState(authToken, currentUser?.role, true);
        }
      }
    };

    const intervalId = window.setInterval(triggerCheckAndSync, 30_000);
    window.addEventListener('focus', triggerCheckAndSync);
    window.addEventListener('online', triggerCheckAndSync);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('sim_lpj_smkn_kiarapedes_sync');
        channel.onmessage = async (event) => {
          const payload = event.data as { type?: string; senderId?: string } | null;
          if (!payload || payload.senderId === tabInstanceIdRef.current) return;
          if (payload.type === 'vault-updated') {
            const latestVault = await loadVaultSnapshot();
            if (latestVault) setLocalVault(latestVault);
          } else if (payload.type === 'lpj-sync-trigger') {
            triggerCheckAndSync();
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', triggerCheckAndSync);
      window.removeEventListener('online', triggerCheckAndSync);
      if (channel) {
        channel.close();
      }
    };
  }, [authToken, currentUser?.role, fetchLpjState, refreshAuthStatus]);

  useEffect(() => {
    if (!authToken || !currentUser) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let reconnectAttempt = 0;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (cancelled) return;
      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProto}//${window.location.host}/ws/sync`;
      const socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        reconnectAttempt = 0;
        socket.send(JSON.stringify({ type: 'auth', token: authToken }));
      };

      socket.onmessage = (event) => {
        if (cancelled) return;
        let msg: Record<string, unknown> | null = null;
        try {
          msg = JSON.parse(String(event.data || '')) as Record<string, unknown>;
        } catch {
          return;
        }
        if (!msg || typeof msg !== 'object') return;
        const actorName = typeof msg.actorName === 'string' ? msg.actorName : undefined;

        switch (msg.type) {
          case 'state:sync': {
            handleServerBuildId(msg.buildId);
            const migrated = migrateLpjState({
              settings: (msg.settings as SchoolSettings | undefined) || settingsRef.current,
              appCustomization: msg.appCustomization as AppCustomization | undefined,
              rabCategories: Array.isArray(msg.rabCategories)
                ? (msg.rabCategories as RabCategory[])
                : undefined,
              transactions: Array.isArray(msg.transactions)
                ? (msg.transactions as TransactionRecord[])
                : undefined,
            });
            if (msg.settings) setSettings(migrated.settings);
            if (msg.appCustomization) {
              setAppCustomization(migrated.appCustomization);
            }
            if (Array.isArray(msg.rabCategories)) {
              setRabCategories(migrated.rabCategories);
            }
            if (Array.isArray(msg.transactions)) {
              setTransactions(migrated.transactions);
            }
            if (actorName) {
              flashRemoteSyncNotice(actorName, 'Data pembukuan disinkronkan');
            }
            break;
          }
          case 'tx:created': {
            const rawTx = msg.transaction as TransactionRecord | undefined;
            if (!rawTx || !rawTx.id) break;
            const incoming = normalizeTransactionRecord(rawTx, settingsRef.current);
            setTransactions((prev) => {
              const exists = prev.some((t) => t.id === incoming.id);
              if (exists) {
                return prev.map((t) => (t.id === incoming.id ? incoming : t));
              }
              return [incoming, ...prev];
            });
            flashRemoteSyncNotice(actorName, 'Transaksi baru tercatat');
            break;
          }
          case 'tx:updated': {
            const rawTx = msg.transaction as TransactionRecord | undefined;
            if (!rawTx || !rawTx.id) break;
            const incoming = normalizeTransactionRecord(rawTx, settingsRef.current);
            setTransactions((prev) => {
              const exists = prev.some((t) => t.id === incoming.id);
              if (!exists) return [incoming, ...prev];
              return prev.map((t) => (t.id === incoming.id ? incoming : t));
            });
            flashRemoteSyncNotice(actorName, 'Pencatatan diperbarui');
            break;
          }
          case 'tx:deleted': {
            const txId = typeof msg.txId === 'string' ? msg.txId : '';
            if (!txId) break;
            setTransactions((prev) => prev.filter((t) => t.id !== txId));
            flashRemoteSyncNotice(actorName, 'Transaksi dihapus');
            break;
          }
          case 'settings:updated': {
            if (msg.settings) {
              const nextSettings = migrateLpjState({
                settings: msg.settings as SchoolSettings,
              }).settings;
              setSettings(nextSettings);
              flashRemoteSyncNotice(actorName, 'Pengaturan sekolah diperbarui');
            }
            break;
          }
          case 'rab:updated': {
            if (Array.isArray(msg.rabCategories)) {
              const nextRab = migrateLpjState({
                rabCategories: msg.rabCategories as RabCategory[],
              }).rabCategories;
              setRabCategories(nextRab);
              flashRemoteSyncNotice(actorName, 'Data RAB diperbarui');
            }
            break;
          }
          case 'customization:updated': {
            if (msg.appCustomization) {
              const nextCustom = migrateLpjState({
                appCustomization: msg.appCustomization as AppCustomization,
              }).appCustomization;
              setAppCustomization(nextCustom);
              flashRemoteSyncNotice(actorName, 'Tampilan aplikasi diperbarui');
            }
            break;
          }
        }
      };

      socket.onclose = (event) => {
        if (cancelled) return;
        if (event.code === 4001 || event.code === 4004) {
          handleLogout();
          return;
        }
        const delayMs = Math.min(10_000, 1000 * Math.pow(2, reconnectAttempt));
        reconnectAttempt += 1;
        reconnectTimer = window.setTimeout(connect, delayMs);
      };
    };

    connect();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshAuthStatus(true);
        const sock = wsRef.current;
        if (!sock || sock.readyState === WebSocket.CLOSED) {
          connect();
        } else if (sock.readyState === WebSocket.OPEN) {
          sock.send(JSON.stringify({ type: 'sync:request' }));
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [authToken, currentUser, flashRemoteSyncNotice, handleLogout, handleServerBuildId, refreshAuthStatus]);

  const handleCopyOfficialLink = async () => {
    try {
      const origin = window.location.origin;
      const officialUrl = origin.includes('ais-dev-')
        ? origin.replace('ais-dev-', 'ais-pre-')
        : origin;
      await navigator.clipboard.writeText(officialUrl);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // Clipboard API fallback ignored cleanly
    }
  };

  const unpaidTaxCount = useMemo(
    () =>
      transactions.filter((t) => t.taxConfig.statusSetor === 'BELUM_SETOR').length,
    [transactions]
  );

  const canMutateFinance =
    currentUser?.role === 'BENDAHARA' || currentUser?.role === 'ADMIN';
  const isAdmin = currentUser?.role === 'ADMIN';

  useEffect(() => {
    if (!currentUser) return;
    if (
      !isAdmin &&
      (activeTab === 'pengaturan' ||
        activeTab === 'manajemen-akun' ||
        activeTab === 'editor-aplikasi')
    ) {
      setActiveTab('dashboard');
    }
  }, [currentUser, isAdmin, activeTab]);

  const handleOpenAddModal = (jenis: TransactionCategoryType = 'MATERIAL') => {
    if (!canMutateFinance) return;
    setEditingTx(null);
    setDefaultJenisModal(jenis);
    setIsTxModalOpen(true);
  };

  const handleOpenEditModal = (tx: TransactionRecord) => {
    if (!canMutateFinance) return;
    setEditingTx(tx);
    setIsTxModalOpen(true);
  };

  const handleSaveTransaction = async (record: TransactionRecord) => {
    if (!authToken) return;
    const exists = transactions.some((t) => t.id === record.id);
    const url = exists ? `/api/lpj/transactions/${record.id}` : '/api/lpj/transactions';
    const method = exists ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ transaction: record }),
    });
    if (res.ok) {
      setTransactions((prev) => {
        if (exists) return prev.map((t) => (t.id === record.id ? record : t));
        if (prev.some((t) => t.id === record.id)) return prev;
        return [record, ...prev];
      });
      setIsTxModalOpen(false);
      setEditingTx(null);
      if (isAdmin) setDriveHasPendingChanges(true);
    }
  };

  const handleDeleteTransaction = (txId: string) => {
    if (!authToken || !canMutateFinance) return;
    const target = transactions.find((t) => t.id === txId);
    setConfirmAction({
      title: 'Hapus Transaksi BKU',
      message: `Apakah Anda yakin ingin menghapus transaksi "${target?.noBukti || ''} — ${target?.uraian || ''}"?`,
      onConfirm: async () => {
        const res = await fetch(`/api/lpj/transactions/${txId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          setTransactions((prev) => prev.filter((t) => t.id !== txId));
          if (isAdmin) setDriveHasPendingChanges(true);
        }
        setConfirmAction(null);
      },
    });
  };

  const handleRenumberTransactions = () => {
    if (!authToken || !canMutateFinance) return;
    setConfirmAction({
      title: 'Rapikan & Urutkan Penomoran Surat Otomatis',
      message:
        'Semua transaksi akan diurutkan berdasarkan tanggal dan diberi nomor urut resmi yang rapi & berurutan (BKU, Kwitansi/BKM, Surat Pesanan, BAPB, dan BAST). Nomor nota toko asli tetap dipertahankan.',
      onConfirm: async () => {
        const res = await fetch('/api/lpj/renumber', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.transactions)) {
            setTransactions(data.transactions);
          }
          if (isAdmin) setDriveHasPendingChanges(true);
          flashRemoteSyncNotice(undefined, 'Penomoran surat & bukti kas dirapikan urut');
        }
        setConfirmAction(null);
      },
    });
  };

  const handleToggleTaxSetor = async (txId: string) => {
    if (!authToken || !canMutateFinance) return;
    const target = transactions.find((t) => t.id === txId);
    if (!target) return;
    const today = new Date().toISOString().slice(0, 10);
    const nextStatus =
      target.taxConfig.statusSetor === 'SUDAH_SETOR' ? 'BELUM_SETOR' : 'SUDAH_SETOR';
    const updated: TransactionRecord = {
      ...target,
      taxConfig: {
        ...target.taxConfig,
        statusSetor: nextStatus,
        tanggalSetor: nextStatus === 'SUDAH_SETOR' ? target.taxConfig.tanggalSetor || today : '',
      },
    };
    const res = await fetch(`/api/lpj/transactions/${txId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ transaction: updated }),
    });
    if (res.ok) {
      setTransactions((prev) => prev.map((t) => (t.id === txId ? updated : t)));
    }
  };

  const handleApproveTransaction = async (txId: string, status: ApprovalStatus) => {
    if (!authToken) return;
    const res = await fetch(`/api/lpj/transactions/${txId}/approval`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.transaction) {
        setTransactions((prev) =>
          prev.map((t) => (t.id === txId ? data.transaction : t))
        );
      }
    }
  };

  const handleSaveSettings = async (nextSettings: SchoolSettings) => {
    if (!authToken || !isAdmin) return;
    const res = await fetch('/api/lpj/settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ settings: nextSettings }),
    });
    if (res.ok) {
      saveConfigMirrorSync({
        settings: nextSettings,
        appCustomization,
        rabCategories,
      });
      setSettings(nextSettings);
      setLoginBranding((prev) => ({
        ...(prev || {}),
        namaSekolah: nextSettings.namaSekolah,
        npsn: nextSettings.npsn,
        tahunAnggaran: nextSettings.tahunAnggaran,
        kabupatenKota: nextSettings.kabupatenKota,
        namaProgram: nextSettings.namaProgram,
        logoDinasDataUrl: nextSettings.logoDinasDataUrl,
        logoSekolahDataUrl: nextSettings.logoSekolahDataUrl,
      }));
      setDriveHasPendingChanges(true);
    } else {
      fetchLpjState(authToken, currentUser?.role);
    }
  };

  const handleSaveCustomization = async (nextCustomization: AppCustomization): Promise<boolean> => {
    if (!authToken || !isAdmin) return false;
    const res = await fetch('/api/admin/customization', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ appCustomization: nextCustomization }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (data.appCustomization) {
      saveConfigMirrorSync({
        settings,
        appCustomization: data.appCustomization,
        rabCategories,
      });
      setAppCustomization(data.appCustomization);
      setLoginBranding((prev) => ({
        ...(prev || {}),
        appTitle: data.appCustomization.appTitle,
        appSubtitle: data.appCustomization.appSubtitle,
        loginPortal: data.appCustomization.loginPortal,
      }));
      setDriveHasPendingChanges(true);
    }
    return true;
  };

  const handleSaveRab = async (nextRab: RabCategory[]) => {
    if (!authToken || !isAdmin) return;
    const res = await fetch('/api/lpj/rab', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ rabCategories: nextRab }),
    });
    if (res.ok) {
      saveConfigMirrorSync({
        settings,
        appCustomization,
        rabCategories: nextRab,
      });
      setRabCategories(nextRab);
      setDriveHasPendingChanges(true);
    } else {
      fetchLpjState(authToken, currentUser?.role);
    }
  };

  const handleOpenReceipt = (txId: string) => {
    setSelectedReceiptTxId(txId);
    setActiveTab('kwitansi');
  };

  const handleOpenSuratPenerimaan = (txId: string) => {
    setSelectedReceiptTxId(txId);
    setActiveTab('surat-penerimaan');
  };

  const handleRestoreBackup = async (data: {
    settings?: SchoolSettings;
    appCustomization?: AppCustomization;
    rabCategories?: RabCategory[];
    transactions?: TransactionRecord[];
  }) => {
    if (!authToken || !isAdmin) return;
    const res = await fetch('/api/lpj/restore', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      const out = await res.json();
      saveConfigMirrorSync({
        settings: out.settings || settings,
        appCustomization: out.appCustomization || appCustomization,
        rabCategories: out.rabCategories || rabCategories,
      });
      if (out.settings) setSettings(out.settings);
      if (out.appCustomization) setAppCustomization(out.appCustomization);
      if (out.rabCategories) setRabCategories(out.rabCategories);
      if (out.transactions) setTransactions(out.transactions);
      setLoginBranding((prev) => ({
        ...(prev || {}),
        appVersion: APP_VERSION,
        ...(out.settings
          ? {
              namaSekolah: out.settings.namaSekolah,
              npsn: out.settings.npsn,
              tahunAnggaran: out.settings.tahunAnggaran,
              kabupatenKota: out.settings.kabupatenKota,
              namaProgram: out.settings.namaProgram,
              logoDinasDataUrl: out.settings.logoDinasDataUrl,
              logoSekolahDataUrl: out.settings.logoSekolahDataUrl,
            }
          : {}),
        ...(out.appCustomization
          ? {
              appTitle: out.appCustomization.appTitle,
              appSubtitle: out.appCustomization.appSubtitle,
              loginPortal: out.appCustomization.loginPortal,
            }
          : {}),
      }));
    }
  };

  const handleExportLocalJsonFromApp = useCallback(() => {
    const payload = buildLpjSnapshotPayload({
      settings,
      appCustomization,
      rabCategories,
      transactions,
      syncedBy: currentUser?.namaLengkap,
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
  }, [appCustomization, currentUser?.namaLengkap, rabCategories, settings, transactions]);

  const handleImportLocalJsonFromApp = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const parsed = JSON.parse(String(ev.target?.result || '{}')) as Record<string, unknown>;
          await handleRestoreBackup({
            settings: (parsed.schoolSettings || parsed.settings) as SchoolSettings | undefined,
            appCustomization: parsed.appCustomization as AppCustomization | undefined,
            rabCategories: Array.isArray(parsed.rabCategories)
              ? (parsed.rabCategories as RabCategory[])
              : undefined,
            transactions: Array.isArray(parsed.transactions)
              ? (parsed.transactions as TransactionRecord[])
              : undefined,
          });
          flashRemoteSyncNotice(currentUser?.namaLengkap, 'Backup .json berhasil dipulihkan');
        } catch {
          // Ignore malformed JSON silently or handled in SettingsView
        }
      };
      reader.readAsText(file);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentUser?.namaLengkap, authToken, isAdmin]
  );

  const handleResetToSample = () => {
    if (!authToken || !isAdmin) return;
    setConfirmAction({
      title: 'Reset Pengaturan & RAB Bawaan',
      message:
        'Tindakan ini akan mengembalikan identitas sekolah dan pagu RAB ke standar awal SMKN Kiarapedes 2026 tanpa menghapus transaksi Anda.',
      onConfirm: async () => {
        const res = await fetch('/api/lpj/reset-sample', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const out = await res.json();
          saveConfigMirrorSync({
            settings: out.settings || settings,
            appCustomization,
            rabCategories: out.rabCategories || rabCategories,
          });
          if (out.settings) setSettings(out.settings);
          if (out.rabCategories) setRabCategories(out.rabCategories);
          if (out.transactions) setTransactions(out.transactions);
        }
        setConfirmAction(null);
      },
    });
  };

  const handleClearAllTransactions = () => {
    if (!authToken || !isAdmin) return;
    setConfirmAction({
      title: 'Kosongkan Semua Transaksi',
      message:
        'Semua catatan transaksi, pembelian material, dan kwitansi akan dihapus untuk memulai pembukuan kosong dari awal.',
      onConfirm: async () => {
        const res = await fetch('/api/lpj/clear-transactions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          setTransactions([]);
        }
        setConfirmAction(null);
      },
    });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setPwErrorMsg('');
    setPwStatusMsg('');
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ currentPassword: currentPw, newPassword: nextPw }),
    });
    const data = await res.json();
    if (!res.ok) {
      setPwErrorMsg(data.error || 'Gagal mengganti kata sandi.');
      return;
    }
    setCurrentPw('');
    setNextPw('');
    setPwStatusMsg('Kata sandi berhasil diperbarui.');
    setTimeout(() => {
      setIsChangePwOpen(false);
      setPwStatusMsg('');
    }, 1200);
  };

  if (authStatusLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Memuat sistem autentikasi SIM-LPJ...
      </div>
    );
  }

  if (!authToken || !currentUser) {
    return (
      <LoginView
        needsAdminSetup={needsAdminSetup}
        rolesActive={rolesActive}
        branding={loginBranding}
        localVault={localVault}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        settings={settings}
        appCustomization={appCustomization}
        currentUser={currentUser}
        transactionCount={transactions.length}
        unpaidTaxCount={unpaidTaxCount}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onOpenChangePassword={() => {
          setPwErrorMsg('');
          setPwStatusMsg('');
          setIsChangePwOpen(true);
        }}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Breadcrumb Bar */}
        <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs sm:text-sm min-w-0 truncate"
            >
              <span className="font-semibold text-slate-500 hidden sm:inline whitespace-nowrap">
                {settings.namaSekolah}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="text-slate-500 hidden md:inline whitespace-nowrap">
                LPJ Revitalisasi {settings.tahunAnggaran}
              </span>
              <span className="text-slate-300 hidden md:inline">/</span>
              <span className="font-display font-bold text-slate-900 truncate">
                {appCustomization.menuLabels?.[activeTab] || TAB_TITLES[activeTab]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setIsDriveModalOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  driveHasPendingChanges
                    ? 'text-amber-900 bg-amber-50 border-amber-300 hover:bg-amber-100'
                    : driveAccessToken
                      ? 'text-emerald-800 bg-emerald-50 border-emerald-300 hover:bg-emerald-100'
                      : 'text-slate-700 bg-white border-slate-300 hover:bg-slate-50'
                }`}
                title="Kelola penyimpanan utama Google Drive & sinkronisasi Admin"
              >
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">
                  {driveHasPendingChanges
                    ? 'Sinkronkan Drive'
                    : driveAccessToken
                      ? 'Google Drive Aktif'
                      : 'Google Drive'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyOfficialLink}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              title="Salin link resmi SMKN Kiarapedes"
            >
              {linkCopied ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <Share2 className="w-3.5 h-3.5 text-slate-500" />
              )}
              <span className="hidden sm:inline">
                {linkCopied ? 'Link Disalin' : 'Salin Link Resmi'}
              </span>
            </button>
            {canMutateFinance && (
              <>
                <button
                  type="button"
                  onClick={() => handleOpenAddModal('PENCAIRAN_DANA')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  title="Catat pengambilan dana dari bank atau dana masuk"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Dana Masuk (Bank)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAddModal('MATERIAL')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Catat Transaksi</span>
                </button>
              </>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {isAdmin && driveHasPendingChanges && (
            <div className="no-print mb-4 px-4 py-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <UploadCloud className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Pembaruan Admin terbaru (Versi {APP_VERSION}) siap disinkronkan ke penyimpanan utama Google Drive.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsDriveModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold shrink-0"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>Sinkronkan ke Google Drive</span>
              </button>
            </div>
          )}
          {pendingUpdateBuildId && (
            <div className="no-print mb-4 px-4 py-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-amber-700 shrink-0 animate-spin" />
                <span>
                  Pembaruan aplikasi versi terbaru tersedia agar semua perangkat tetap selaras.
                </span>
              </div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Perbarui Sekarang</span>
              </button>
            </div>
          )}
          {remoteSyncNotice && (
            <div className="no-print mb-4 px-3.5 py-2 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
              <span>{remoteSyncNotice} — semua perangkat telah tersinkronisasi.</span>
            </div>
          )}
          {dataLoading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              Memuat data pembukuan LPJ 2026...
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  transactions={transactions}
                  rabCategories={rabCategories}
                  settings={settings}
                  currentUser={currentUser}
                  onAddTransaction={() => handleOpenAddModal('MATERIAL')}
                  onAddDanaMasuk={() => handleOpenAddModal('PENCAIRAN_DANA')}
                  onNavigateTab={setActiveTab}
                  onOpenReceipt={handleOpenReceipt}
                  onApproveTransaction={handleApproveTransaction}
                />
              )}

              {activeTab === 'transaksi' && (
                <TransactionsView
                  transactions={transactions}
                  rabCategories={rabCategories}
                  currentUser={currentUser}
                  appCustomization={appCustomization}
                  onAddTransaction={() => handleOpenAddModal('MATERIAL')}
                  onAddDanaMasuk={() => handleOpenAddModal('PENCAIRAN_DANA')}
                  onEditTransaction={handleOpenEditModal}
                  onDeleteTransaction={handleDeleteTransaction}
                  onToggleTaxSetor={handleToggleTaxSetor}
                  onOpenReceipt={handleOpenReceipt}
                  onOpenSuratPenerimaan={handleOpenSuratPenerimaan}
                  onApproveTransaction={handleApproveTransaction}
                  onRenumberTransactions={handleRenumberTransactions}
                />
              )}

              {activeTab === 'bku' && (
                <BkuLedgerView
                  transactions={transactions}
                  settings={settings}
                  currentUser={currentUser}
                  onAddDanaMasuk={() => handleOpenAddModal('PENCAIRAN_DANA')}
                  onAddPengeluaran={() => handleOpenAddModal('MATERIAL')}
                  onOpenReceipt={handleOpenReceipt}
                />
              )}

              {activeTab === 'laporan-harian' && (
                <DailyReportView transactions={transactions} settings={settings} />
              )}

              {activeTab === 'laporan-mingguan' && (
                <WeeklyReportView transactions={transactions} settings={settings} />
              )}

              {activeTab === 'laporan-bulanan' && (
                <MonthlyReportView
                  transactions={transactions}
                  rabCategories={rabCategories}
                  settings={settings}
                />
              )}

              {activeTab === 'kwitansi' && (
                <ReceiptPrintView
                  transactions={transactions}
                  rabCategories={rabCategories}
                  settings={settings}
                  appCustomization={appCustomization}
                  selectedTxId={selectedReceiptTxId}
                  onSelectTxId={setSelectedReceiptTxId}
                />
              )}

              {activeTab === 'surat-penerimaan' && (
                <SuratPenerimaanView
                  transactions={transactions}
                  rabCategories={rabCategories}
                  settings={settings}
                  appCustomization={appCustomization}
                  selectedTxId={selectedReceiptTxId}
                  onSelectTxId={setSelectedReceiptTxId}
                  canEdit={canMutateFinance}
                  onEditTransaction={handleOpenEditModal}
                  onSaveTransaction={handleSaveTransaction}
                  onAddPurchaseTransaction={() => handleOpenAddModal('MATERIAL')}
                  onRenumberTransactions={handleRenumberTransactions}
                />
              )}

              {activeTab === 'honor-tukang' && (
                <HonorTukangView
                  transactions={transactions}
                  rabCategories={rabCategories}
                  settings={settings}
                  canEdit={canMutateFinance}
                  onAddHonorTransaction={() => handleOpenAddModal('UPAH')}
                  onEditTransaction={handleOpenEditModal}
                />
              )}

              {activeTab === 'laporan-nota' && (
                <LaporanNotaView transactions={transactions} settings={settings} />
              )}

              {activeTab === 'manajemen-akun' && currentUser.role === 'ADMIN' && (
                <UsersAdminView token={authToken} currentUser={currentUser} />
              )}

              {activeTab === 'editor-aplikasi' && currentUser.role === 'ADMIN' && (
                <AppEditorAdminView
                  customization={appCustomization}
                  schoolSettings={settings}
                  onSaveCustomization={handleSaveCustomization}
                  transactionCount={transactions.length}
                  rabCount={rabCategories.length}
                />
              )}

              {activeTab === 'pengaturan' && currentUser.role === 'ADMIN' && (
                <SettingsView
                  settings={settings}
                  appCustomization={appCustomization}
                  rabCategories={rabCategories}
                  transactions={transactions}
                  driveUser={driveUser}
                  driveAccessToken={driveAccessToken}
                  onDriveSignIn={handleDriveSignIn}
                  onDriveSignOut={handleDriveSignOut}
                  hasUnsyncedAdminChanges={driveHasPendingChanges}
                  lastDriveSyncAt={lastDriveSyncAt}
                  onDriveSyncCompleted={handleDriveSyncCompleted}
                  syncedByName={currentUser.namaLengkap}
                  onSaveSettings={handleSaveSettings}
                  onSaveRab={handleSaveRab}
                  onRestoreBackup={handleRestoreBackup}
                  onResetToSample={handleResetToSample}
                  onClearAllTransactions={handleClearAllTransactions}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modal Form Input / Edit Transaksi */}
      {isTxModalOpen && canMutateFinance && (
        <TransactionModal
          isOpen={isTxModalOpen}
          onClose={() => {
            setIsTxModalOpen(false);
            setEditingTx(null);
          }}
          onSave={handleSaveTransaction}
          editingTx={editingTx}
          defaultJenisBelanja={defaultJenisModal}
          rabCategories={rabCategories}
          settings={settings}
          appCustomization={appCustomization}
          existingTransactions={transactions}
        />
      )}

      {/* Modal Ganti Kata Sandi */}
      {isChangePwOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 no-print">
          <form
            onSubmit={handleChangePassword}
            className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-slate-900">
                Ubah Kata Sandi Akun
              </h3>
              <button
                type="button"
                onClick={() => setIsChangePwOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {pwErrorMsg && (
              <div className="p-2.5 bg-red-50 border border-red-200 text-red-800 text-xs rounded-lg">
                {pwErrorMsg}
              </div>
            )}
            {pwStatusMsg && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>{pwStatusMsg}</span>
              </div>
            )}
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kata Sandi Saat Ini
                </label>
                <input
                  type="password"
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kata Sandi Baru (Min. 6 karakter)
                </label>
                <input
                  type="password"
                  value={nextPw}
                  onChange={(e) => setNextPw(e.target.value)}
                  required
                  minLength={6}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsChangePwOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                Simpan Sandi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-50 text-amber-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-display font-bold text-slate-900">
                  {confirmAction.title}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {confirmAction.message}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmAction.onConfirm}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Ya, Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Google Drive Sync & JSON Restore */}
      {isDriveModalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 no-print overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-xl my-8">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Cloud className="w-5 h-5 text-teal-700" />
                <h3 className="text-base font-display font-bold text-slate-900">
                  Penyimpanan Utama Google Drive & Cadangan JSON
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsDriveModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                aria-label="Tutup panel Google Drive"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <GoogleDriveSyncPanel
              driveUser={driveUser}
              driveAccessToken={driveAccessToken}
              onDriveSignIn={handleDriveSignIn}
              onDriveSignOut={handleDriveSignOut}
              settings={settings}
              appCustomization={appCustomization}
              rabCategories={rabCategories}
              transactions={transactions}
              syncedByName={currentUser.namaLengkap}
              hasUnsyncedAdminChanges={driveHasPendingChanges}
              lastSyncedAt={lastDriveSyncAt}
              onSyncCompleted={handleDriveSyncCompleted}
              onRestoreBackup={handleRestoreBackup}
              onExportLocalJson={handleExportLocalJsonFromApp}
              onImportLocalJsonFile={handleImportLocalJsonFromApp}
            />
          </div>
        </div>
      )}
    </div>
  );
}
