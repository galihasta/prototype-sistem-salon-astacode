import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type {
  ErpDatabase,
  AuditLog,
  ModuleKey,
  AccessLevel,
  Reservation,
  JournalEntry,
} from '../types/erp';
import { createSeedDatabase } from '../data/seed';
import { genId, TODAY_ISO } from '../utils/export';

const STORAGE_KEY = 'erp-salon-db-v7';
const SESSION_KEY = 'erp-salon-session-v7';

export interface ToastMessage {
  id: string;
  text: string;
  type: 'ok' | 'warn' | 'err';
}

interface BookingPrefill {
  branchId?: string;
  serviceId?: string;
  editingReservationId?: string;
}

interface ErpContextValue {
  db: ErpDatabase;
  currentUserId: string;
  setCurrentUserId: (id: string) => void;
  getAccess: (module: ModuleKey, branchId?: string) => AccessLevel;
  logAudit: (
    module: string,
    action: AuditLog['action'],
    detail: string,
    branchName?: string,
  ) => void;
  updateDb: (
    updater: (prev: ErpDatabase) => ErpDatabase,
    audit?: { module: string; action: AuditLog['action']; detail: string; branchName?: string },
  ) => void;
  resetDemoDb: () => void;
  exportDbJson: () => string;
  importDbJson: (raw: string) => { ok: boolean; error?: string };
  queueClockMin: number;
  setQueueClockMin: React.Dispatch<React.SetStateAction<number>>;
  autoAssign: boolean;
  setAutoAssign: React.Dispatch<React.SetStateAction<boolean>>;
  pushReservationUndo: (snapshot: Reservation[]) => void;
  undoReservations: () => Reservation[] | null;
  canUndoReservations: boolean;
  isPeriodLocked: (dateOrPeriod: string) => boolean;
  nextQueueCode: (branchId: string, date: string) => string;
  nextJournalNumber: (date: string) => string;
  postReservationRevenueDraft: (res: Reservation, payMethod: 'cash' | 'bank') => JournalEntry | null;
  bookingPrefill: BookingPrefill;
  setBookingPrefill: React.Dispatch<React.SetStateAction<BookingPrefill>>;
  toast: ToastMessage | null;
  notify: (text: string, type?: ToastMessage['type']) => void;
}

const ErpContext = createContext<ErpContextValue | null>(null);

function loadInitialDb(): ErpDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ErpDatabase;
      if (parsed && Array.isArray(parsed.branches) && Array.isArray(parsed.accounts)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to clean seed
  }
  return createSeedDatabase();
}

export function ErpProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<ErpDatabase>(loadInitialDb);
  const [currentUserId, setCurrentUserIdState] = useState<string>(() => {
    try {
      return localStorage.getItem(SESSION_KEY) || 'usr-1';
    } catch {
      return 'usr-1';
    }
  });
  const [queueClockMin, setQueueClockMin] = useState<number>(840); // 14:00
  const [autoAssign, setAutoAssign] = useState<boolean>(true);
  const [undoStack, setUndoStack] = useState<Reservation[][]>([]);
  const [bookingPrefill, setBookingPrefill] = useState<BookingPrefill>({});
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Ignore quota errors
    }
  }, [db]);

  const notify = useCallback((text: string, type: ToastMessage['type'] = 'ok') => {
    const id = genId('toast');
    setToast({ id, text, type });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3000);
  }, []);

  const currentUser = db.users.find((u) => u.id === currentUserId) || db.users[0];

  const setCurrentUserId = useCallback(
    (id: string) => {
      const target = db.users.find((u) => u.id === id);
      if (!target) return;
      setCurrentUserIdState(id);
      try {
        localStorage.setItem(SESSION_KEY, id);
      } catch {
        // Ignore
      }
      const branchLabel =
        target.branchId === 'all'
          ? 'Semua cabang'
          : db.branches.find((b) => b.id === target.branchId)?.name || target.branchId;
      setDb((prev) => ({
        ...prev,
        auditLogs: [
          {
            id: genId('log'),
            timestamp: new Date().toISOString(),
            userId: target.id,
            userName: target.name,
            branchName: branchLabel,
            module: 'Autentikasi',
            action: 'login' as const,
            detail: `Ganti sesi aktif ke ${target.name}`,
          },
          ...prev.auditLogs,
        ].slice(0, 300),
      }));
      notify(`Masuk sebagai ${target.name}`);
    },
    [db.branches, db.users, notify],
  );

  const getAccess = useCallback(
    (module: ModuleKey, branchId?: string): AccessLevel => {
      if (!currentUser) return 'none';
      if (currentUser.roleId === 'role-owner') return 'full';
      const checkBranch =
        branchId && branchId !== 'all'
          ? branchId
          : currentUser.branchId !== 'all'
            ? currentUser.branchId
            : db.branches[0]?.id || 'cab-dad';
      const key = `${checkBranch}:${currentUser.roleId}:${module}`;
      if (db.permissions[key] !== undefined) return db.permissions[key];
      if (module === 'pusat' && (currentUser.roleId === 'role-hrd' || currentUser.roleId === 'role-akuntan')) {
        return 'view';
      }
      return 'none';
    },
    [currentUser, db.branches, db.permissions],
  );

  const logAudit = useCallback(
    (
      module: string,
      action: AuditLog['action'],
      detail: string,
      branchName = 'Semua cabang',
    ) => {
      setDb((prev) => ({
        ...prev,
        auditLogs: [
          {
            id: genId('log'),
            timestamp: new Date().toISOString(),
            userId: currentUser?.id || 'system',
            userName: currentUser?.name || 'Sistem',
            branchName,
            module,
            action,
            detail,
          },
          ...prev.auditLogs,
        ].slice(0, 300),
      }));
    },
    [currentUser],
  );

  const updateDb = useCallback(
    (
      updater: (prev: ErpDatabase) => ErpDatabase,
      audit?: { module: string; action: AuditLog['action']; detail: string; branchName?: string },
    ) => {
      setDb((prev) => {
        const next = updater(prev);
        if (!audit) return next;
        const entry: AuditLog = {
          id: genId('log'),
          timestamp: new Date().toISOString(),
          userId: currentUser?.id || 'system',
          userName: currentUser?.name || 'Sistem',
          branchName: audit.branchName || 'Semua cabang',
          module: audit.module,
          action: audit.action,
          detail: audit.detail,
        };
        return {
          ...next,
          auditLogs: [entry, ...next.auditLogs].slice(0, 300),
        };
      });
    },
    [currentUser],
  );

  const resetDemoDb = useCallback(() => {
    const fresh = createSeedDatabase();
    setDb({
      ...fresh,
      auditLogs: [
        {
          id: genId('log'),
          timestamp: new Date().toISOString(),
          userId: currentUser?.id || 'system',
          userName: currentUser?.name || 'Sistem',
          branchName: 'Semua cabang',
          module: 'Database Lokal',
          action: 'reset',
          detail: 'Reset seluruh data prototipe ke kondisi awal demo',
        },
        ...fresh.auditLogs,
      ],
    });
    setUndoStack([]);
    setQueueClockMin(840);
    setBookingPrefill({});
    notify('Database lokal berhasil direset ke data demo awal');
  }, [currentUser, notify]);

  const exportDbJson = useCallback(() => JSON.stringify(db, null, 2), [db]);

  const importDbJson = useCallback(
    (raw: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(raw) as ErpDatabase;
        if (!parsed || !Array.isArray(parsed.branches) || !Array.isArray(parsed.reservations)) {
          return { ok: false, error: 'Format file JSON tidak sesuai skema ERP Salon.' };
        }
        setDb(parsed);
        setUndoStack([]);
        notify('Database lokal berhasil dipulihkan dari file JSON');
        return { ok: true };
      } catch {
        return { ok: false, error: 'File JSON rusak atau tidak dapat dibaca.' };
      }
    },
    [notify],
  );

  const pushReservationUndo = useCallback((snapshot: Reservation[]) => {
    setUndoStack((prev) => [...prev.slice(-14), snapshot.map((r) => ({ ...r }))]);
  }, []);

  const undoReservations = useCallback((): Reservation[] | null => {
    if (!undoStack.length) return null;
    const restored = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setDb((prev) => ({
      ...prev,
      reservations: restored,
    }));
    notify('Perubahan antrian terakhir dibatalkan (Undo)');
    return restored;
  }, [undoStack, notify]);

  const isPeriodLocked = useCallback(
    (dateOrPeriod: string) => {
      const ym = dateOrPeriod.slice(0, 7);
      const found = db.accountingPeriods.find((p) => p.period === ym);
      return found?.status === 'locked';
    },
    [db.accountingPeriods],
  );

  const nextQueueCode = useCallback(
    (branchId: string, date: string) => {
      const branch = db.branches.find((b) => b.id === branchId);
      const prefix = (branch?.code || 'Q').slice(0, 1).toUpperCase();
      const sameDay = db.reservations.filter((r) => r.branchId === branchId && r.date === date);
      const maxNum = sameDay.reduce((max, r) => {
        const m = r.queueCode.match(/(\d+)$/);
        return Math.max(max, m ? parseInt(m[1], 10) : 0);
      }, 0);
      return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
    },
    [db.branches, db.reservations],
  );

  const nextJournalNumber = useCallback(
    (date: string) => {
      const ym = (date || TODAY_ISO).slice(2, 7).replace('-', '');
      const count = db.journals.filter((j) => j.number.startsWith(`JU-${ym}`)).length + 141;
      let candidate = `JU-${ym}-${String(count).padStart(4, '0')}`;
      let bump = 0;
      while (db.journals.some((j) => j.number === candidate)) {
        bump += 1;
        candidate = `JU-${ym}-${String(count + bump).padStart(4, '0')}`;
      }
      return candidate;
    },
    [db.journals],
  );

  const postReservationRevenueDraft = useCallback(
    (res: Reservation, payMethod: 'cash' | 'bank'): JournalEntry | null => {
      if (res.journalId || res.price <= 0 || isPeriodLocked(res.date)) return null;
      const mapKey = payMethod === 'cash' ? 'service_revenue_cash' : 'service_revenue_bank';
      const mapping = db.accountMappings.find((m) => m.key === mapKey);
      const debitAcc = mapping?.debitAccountId || (payMethod === 'cash' ? 'acc-kas' : 'acc-bca');
      const creditAcc = mapping?.creditAccountId || 'acc-pendjasa';
      const svcName = db.services.find((s) => s.id === res.serviceId)?.name || 'Layanan';
      const jNumber = nextJournalNumber(res.date);
      const journal: JournalEntry = {
        id: genId('ju'),
        number: jNumber,
        date: res.date,
        branchId: res.branchId,
        description: `Pendapatan ${svcName} - ${res.customerName} (${res.queueCode})`,
        status: 'draft',
        lines: [
          { id: genId('jl'), accountId: debitAcc, debit: res.price, credit: 0, memo: payMethod === 'cash' ? 'Tunai' : 'Transfer/QRIS' },
          { id: genId('jl'), accountId: creditAcc, debit: 0, credit: res.price, memo: svcName },
        ],
        createdBy: currentUser?.name || 'Sistem',
        createdAt: new Date().toISOString(),
        sourceReservationId: res.id,
      };
      updateDb(
        (prev) => ({
          ...prev,
          journals: [journal, ...prev.journals],
          reservations: prev.reservations.map((r) =>
            r.id === res.id ? { ...r, journalId: journal.id } : r,
          ),
        }),
        {
          module: 'Akuntansi',
          action: 'create',
          detail: `Draf jurnal otomatis ${jNumber} dari layanan selesai ${res.queueCode}`,
          branchName: db.branches.find((b) => b.id === res.branchId)?.name,
        },
      );
      return journal;
    },
    [currentUser, db.accountMappings, db.branches, db.services, isPeriodLocked, nextJournalNumber, updateDb],
  );

  return (
    <ErpContext.Provider
      value={{
        db,
        currentUserId,
        setCurrentUserId,
        getAccess,
        logAudit,
        updateDb,
        resetDemoDb,
        exportDbJson,
        importDbJson,
        queueClockMin,
        setQueueClockMin,
        autoAssign,
        setAutoAssign,
        pushReservationUndo,
        undoReservations,
        canUndoReservations: undoStack.length > 0,
        isPeriodLocked,
        nextQueueCode,
        nextJournalNumber,
        postReservationRevenueDraft,
        bookingPrefill,
        setBookingPrefill,
        toast,
        notify,
      }}
    >
      {children}
    </ErpContext.Provider>
  );
}

export function useErpStore() {
  const ctx = useContext(ErpContext);
  if (!ctx) throw new Error('useErpStore must be used inside ErpProvider');
  return ctx;
}
