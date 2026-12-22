import { useMemo, useState } from 'react';
import { Plus, Trash2, Download, Printer, Lock, Unlock, CheckCircle2 } from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import type { Account, AccountGroup, JournalEntry, JournalLine } from '../types/erp';
import { exportToExcel, formatDateID, formatIDR, genId, TODAY_ISO } from '../utils/export';
import { Modal, ConfirmDialog } from './Modal';

type AccTab = 'entry' | 'umum' | 'ledger' | 'lr' | 'neraca' | 'aruskas' | 'analisis';

export function AkuntansiView() {
  const {
    db,
    updateDb,
    getAccess,
    currentUserId,
    isPeriodLocked,
    nextJournalNumber,
    notify,
  } = useErpStore();

  const canEdit = getAccess('akuntansi') === 'full';
  const currentUser = db.users.find((u) => u.id === currentUserId);
  const activeBranches = db.branches.filter((b) => b.isActive);

  const [tab, setTab] = useState<AccTab>('entry');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('2026-12-01');
  const [dateTo, setDateTo] = useState<string>('2026-12-31');
  const [ledgerAccId, setLedgerAccId] = useState<string>(db.accounts[0]?.id || 'acc-kas');
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [deleteJournal, setDeleteJournal] = useState<JournalEntry | null>(null);

  // Journal Entry Editor state (populated immediately from first draft journal)
  const initialDraft = db.journals.find((j) => j.status === 'draft') || null;
  const [selectedJournalId, setSelectedJournalId] = useState<string | null>(
    initialDraft?.id || null,
  );
  const [jDate, setJDate] = useState(initialDraft?.date || TODAY_ISO);
  const [jBranchId, setJBranchId] = useState(
    initialDraft?.branchId || activeBranches[0]?.id || 'cab-dad',
  );
  const [jDesc, setJDesc] = useState(initialDraft?.description || '');
  const [jLines, setJLines] = useState<JournalLine[]>(
    initialDraft
      ? initialDraft.lines.map((l) => ({ ...l }))
      : [
          { id: genId('jl'), accountId: db.accounts[0]?.id || 'acc-kas', debit: 0, credit: 0, memo: '' },
          { id: genId('jl'), accountId: 'acc-pendjasa', debit: 0, credit: 0, memo: '' },
        ],
  );

  const activePeriodStr = dateFrom.slice(0, 7) || '2026-12';
  const activePeriodObj = db.accountingPeriods.find((p) => p.period === activePeriodStr);
  const periodLocked = isPeriodLocked(activePeriodStr);

  const getAccountMeta = (acc: Account) => {
    const sub = db.accountSubcategories.find((s) => s.id === acc.subcategoryId);
    const cat = db.accountCategories.find((c) => c.id === sub?.categoryId);
    return {
      subName: sub?.name || '-',
      group: (cat?.name || 'Aset') as AccountGroup,
      normal: cat?.normalBalance || 'debit',
    };
  };

  // All posted journals in branch/date scope
  const postedInScope = useMemo(() => {
    return db.journals
      .filter(
        (j) =>
          j.status === 'posted' &&
          j.date >= dateFrom &&
          j.date <= dateTo &&
          (branchFilter === 'all' || j.branchId === branchFilter),
      )
      .sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
  }, [db.journals, dateFrom, dateTo, branchFilter]);

  const allDrafts = useMemo(
    () =>
      db.journals
        .filter((j) => branchFilter === 'all' || j.branchId === branchFilter)
        .sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number)),
    [db.journals, branchFilter],
  );

  const loadJournalIntoEditor = (j: JournalEntry) => {
    setSelectedJournalId(j.id);
    setJDate(j.date);
    setJBranchId(j.branchId);
    setJDesc(j.description);
    setJLines(j.lines.map((l) => ({ ...l })));
  };

  const resetEditorNew = () => {
    setSelectedJournalId(null);
    setJDate(TODAY_ISO);
    setJBranchId(activeBranches[0]?.id || 'cab-dad');
    setJDesc('');
    setJLines([
      { id: genId('jl'), accountId: db.accounts[0]?.id || 'acc-kas', debit: 0, credit: 0, memo: '' },
      { id: genId('jl'), accountId: 'acc-pendjasa', debit: 0, credit: 0, memo: '' },
    ]);
  };

  const editingJournal = selectedJournalId
    ? db.journals.find((j) => j.id === selectedJournalId) || null
    : null;

  const totalDebit = jLines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const totalCredit = jLines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  const isBalanced = totalDebit > 0 && totalDebit === totalCredit;
  const editorLocked = Boolean(
    editingJournal?.status === 'posted' || isPeriodLocked(jDate) || !canEdit,
  );

  const saveJournal = (mode: 'draft' | 'posted') => {
    if (isPeriodLocked(jDate)) {
      notify('Periode tanggal jurnal sudah terkunci (tutup buku).', 'err');
      return;
    }
    const cleanLines = jLines.filter((l) => (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0);
    if (!jDesc.trim()) {
      notify('Keterangan jurnal wajib diisi.', 'err');
      return;
    }
    if (cleanLines.length < 2) {
      notify('Minimal harus ada 2 baris akun dengan nominal.', 'err');
      return;
    }
    if (mode === 'posted' && !isBalanced) {
      notify('Jurnal belum seimbang. Total Debit harus sama dengan Total Kredit.', 'err');
      return;
    }

    const number = editingJournal?.number || nextJournalNumber(jDate);
    const entry: JournalEntry = {
      id: editingJournal?.id || genId('ju'),
      number,
      date: jDate,
      branchId: jBranchId,
      description: jDesc.trim(),
      status: mode,
      lines: cleanLines.map((l) => ({
        ...l,
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
      })),
      createdBy: editingJournal?.createdBy || currentUser?.name || 'Akuntan',
      createdAt: editingJournal?.createdAt || new Date().toISOString(),
      postedAt: mode === 'posted' ? new Date().toISOString() : undefined,
      sourceReservationId: editingJournal?.sourceReservationId,
    };

    updateDb(
      (prev) => ({
        ...prev,
        journals: editingJournal
          ? prev.journals.map((j) => (j.id === editingJournal.id ? entry : j))
          : [entry, ...prev.journals],
      }),
      {
        module: 'Akuntansi',
        action: mode === 'posted' ? 'post' : editingJournal ? 'update' : 'create',
        detail: `${mode === 'posted' ? 'Posting' : 'Simpan draf'} jurnal ${number} (${entry.description})`,
        branchName: db.branches.find((b) => b.id === jBranchId)?.name,
      },
    );
    setSelectedJournalId(entry.id);
    notify(
      mode === 'posted'
        ? `Jurnal ${number} berhasil diposting. Seluruh laporan otomatis diperbarui.`
        : `Draf jurnal ${number} disimpan.`,
    );
  };

  // Dynamic account balances
  const accountBalances = useMemo(() => {
    const map = new Map<string, number>();
    db.accounts.forEach((acc) => {
      const meta = getAccountMeta(acc);
      // Opening balance applies when viewing all branches
      let bal = branchFilter === 'all' ? acc.openingBalance : 0;
      postedInScope.forEach((j) => {
        j.lines.forEach((l) => {
          if (l.accountId !== acc.id) return;
          bal += meta.normal === 'debit' ? l.debit - l.credit : l.credit - l.debit;
        });
      });
      map.set(acc.id, bal);
    });
    return map;
  }, [db.accounts, postedInScope, branchFilter]);

  // Income Statement (Laba Rugi)
  const incomeStatement = useMemo(() => {
    const rev = db.accounts
      .filter((a) => getAccountMeta(a).group === 'Pendapatan')
      .map((a) => ({ acc: a, amt: accountBalances.get(a.id) || 0 }));
    const exp = db.accounts
      .filter((a) => getAccountMeta(a).group === 'Beban')
      .map((a) => ({ acc: a, amt: accountBalances.get(a.id) || 0 }));
    const totalRev = rev.reduce((s, r) => s + r.amt, 0);
    const totalExp = exp.reduce((s, e) => s + e.amt, 0);
    return { rev, exp, totalRev, totalExp, netIncome: totalRev - totalExp };
  }, [db.accounts, accountBalances]);

  // Balance Sheet (Neraca)
  const balanceSheet = useMemo(() => {
    const assets = db.accounts
      .filter((a) => getAccountMeta(a).group === 'Aset')
      .map((a) => ({ acc: a, amt: accountBalances.get(a.id) || 0 }));
    const liabilities = db.accounts
      .filter((a) => getAccountMeta(a).group === 'Kewajiban')
      .map((a) => ({ acc: a, amt: accountBalances.get(a.id) || 0 }));
    const equity = db.accounts
      .filter((a) => getAccountMeta(a).group === 'Modal')
      .map((a) => ({ acc: a, amt: accountBalances.get(a.id) || 0 }));
    const totalAssets = assets.reduce((s, a) => s + a.amt, 0);
    const totalLiab = liabilities.reduce((s, a) => s + a.amt, 0);
    const totalEquityBase = equity.reduce((s, a) => s + a.amt, 0);
    const totalEquity = totalEquityBase + incomeStatement.netIncome;
    return {
      assets,
      liabilities,
      equity,
      totalAssets,
      totalLiab,
      totalEquity,
      totalLiabEquity: totalLiab + totalEquity,
    };
  }, [db.accounts, accountBalances, incomeStatement.netIncome]);

  // Cash Flow (Arus Kas)
  const cashFlow = useMemo(() => {
    const cashIds = new Set(db.accounts.filter((a) => a.isCashBank).map((a) => a.id));
    const opening =
      branchFilter === 'all'
        ? db.accounts
            .filter((a) => a.isCashBank)
            .reduce((s, a) => s + a.openingBalance, 0)
        : 0;
    let cashIn = 0;
    let cashOut = 0;
    postedInScope.forEach((j) => {
      j.lines.forEach((l) => {
        if (!cashIds.has(l.accountId)) return;
        cashIn += l.debit;
        cashOut += l.credit;
      });
    });
    return { opening, cashIn, cashOut, ending: opening + cashIn - cashOut };
  }, [db.accounts, postedInScope, branchFilter]);

  // General Ledger (Buku Besar) for selected account
  const ledgerData = useMemo(() => {
    const acc = db.accounts.find((a) => a.id === ledgerAccId) || db.accounts[0];
    if (!acc) return { acc: null, opening: 0, rows: [], ending: 0 };
    const meta = getAccountMeta(acc);
    let running = branchFilter === 'all' ? acc.openingBalance : 0;
    const rows: {
      date: string;
      number: string;
      desc: string;
      debit: number;
      credit: number;
      balance: number;
    }[] = [];
    postedInScope.forEach((j) => {
      j.lines.forEach((l) => {
        if (l.accountId !== acc.id) return;
        running += meta.normal === 'debit' ? l.debit - l.credit : l.credit - l.debit;
        rows.push({
          date: j.date,
          number: j.number,
          desc: `${j.description}${l.memo ? ` (${l.memo})` : ''}`,
          debit: l.debit,
          credit: l.credit,
          balance: running,
        });
      });
    });
    return {
      acc,
      opening: branchFilter === 'all' ? acc.openingBalance : 0,
      rows,
      ending: running,
    };
  }, [db.accounts, ledgerAccId, postedInScope, branchFilter]);

  // Customer Analytics per Therapist & per Branch
  const analytics = useMemo(() => {
    const resScope = db.reservations.filter(
      (r) =>
        r.date >= dateFrom &&
        r.date <= dateTo &&
        r.status === 'selesai' &&
        (branchFilter === 'all' || r.branchId === branchFilter),
    );
    const byTherapist = db.therapists
      .filter((t) => branchFilter === 'all' || t.branchId === branchFilter)
      .map((t) => ({
        name: t.name,
        branch: db.branches.find((b) => b.id === t.branchId)?.name || '-',
        count: resScope.filter((r) => r.therapistId === t.id).length,
      }))
      .sort((a, b) => b.count - a.count);

    const byBranch = activeBranches.map((b) => ({
      name: b.name,
      count: db.reservations.filter(
        (r) =>
          r.date >= dateFrom &&
          r.date <= dateTo &&
          r.status === 'selesai' &&
          r.branchId === b.id,
      ).length,
    }));

    return {
      byTherapist,
      maxTh: Math.max(1, byTherapist[0]?.count || 1),
      byBranch,
      maxBr: Math.max(1, ...byBranch.map((b) => b.count)),
    };
  }, [db.reservations, db.therapists, db.branches, activeBranches, dateFrom, dateTo, branchFilter]);

  const umumTotalDebit = postedInScope.reduce(
    (s, j) => s + j.lines.reduce((ls, l) => ls + l.debit, 0),
    0,
  );
  const umumTotalCredit = postedInScope.reduce(
    (s, j) => s + j.lines.reduce((ls, l) => ls + l.credit, 0),
    0,
  );

  const draftsInPeriod = db.journals.filter(
    (j) => j.date.startsWith(activePeriodStr) && j.status === 'draft',
  );

  const togglePeriodLock = () => {
    if (!periodLocked && draftsInPeriod.length > 0) {
      notify(
        `Masih ada ${draftsInPeriod.length} jurnal draf pada periode ${activePeriodStr}. Posting atau hapus terlebih dahulu.`,
        'err',
      );
      return;
    }
    updateDb(
      (prev) => {
        const exists = prev.accountingPeriods.find((p) => p.period === activePeriodStr);
        const nextStatus = periodLocked ? 'open' : 'locked';
        const nextPeriods = exists
          ? prev.accountingPeriods.map((p) =>
              p.period === activePeriodStr
                ? {
                    ...p,
                    status: nextStatus as 'open' | 'locked',
                    closedAt: nextStatus === 'locked' ? new Date().toISOString() : undefined,
                    closedBy: nextStatus === 'locked' ? currentUser?.name : undefined,
                  }
                : p,
            )
          : [
              ...prev.accountingPeriods,
              {
                id: genId('per'),
                period: activePeriodStr,
                label: activePeriodStr,
                status: nextStatus as 'open' | 'locked',
                closedAt: new Date().toISOString(),
                closedBy: currentUser?.name,
              },
            ];
        return { ...prev, accountingPeriods: nextPeriods };
      },
      {
        module: 'Akuntansi',
        action: 'lock',
        detail: `${periodLocked ? 'Buka kunci' : 'Tutup buku'} periode ${activePeriodStr}`,
      },
    );
    setCloseModalOpen(false);
    notify(
      periodLocked
        ? `Periode ${activePeriodStr} dibuka kembali`
        : `Periode ${activePeriodStr} berhasil ditutup & dikunci`,
    );
  };

  const handleExportExcel = () => {
    exportToExcel(
      `Laporan-Akuntansi-${activePeriodStr}.xlsx`,
      'Jurnal Umum',
      postedInScope.flatMap((j) =>
        j.lines.map((l) => ({
          Tanggal: j.date,
          NoJurnal: j.number,
          Cabang: db.branches.find((b) => b.id === j.branchId)?.name || '-',
          Keterangan: j.description,
          Akun: db.accounts.find((a) => a.id === l.accountId)?.name || '-',
          Debit: l.debit,
          Kredit: l.credit,
        })),
      ),
      [
        {
          name: 'Laba Rugi',
          rows: [
            ...incomeStatement.rev.map((r) => ({
              Kelompok: 'Pendapatan',
              Akun: r.acc.name,
              Jumlah: r.amt,
            })),
            { Kelompok: 'Total Pendapatan', Akun: '', Jumlah: incomeStatement.totalRev },
            ...incomeStatement.exp.map((e) => ({
              Kelompok: 'Beban',
              Akun: e.acc.name,
              Jumlah: e.amt,
            })),
            { Kelompok: 'Total Beban', Akun: '', Jumlah: incomeStatement.totalExp },
            { Kelompok: 'Laba Bersih', Akun: '', Jumlah: incomeStatement.netIncome },
          ],
        },
        {
          name: 'Neraca',
          rows: [
            ...balanceSheet.assets.map((a) => ({
              Posisi: 'Aset',
              Akun: a.acc.name,
              Saldo: a.amt,
            })),
            { Posisi: 'Total Aset', Akun: '', Saldo: balanceSheet.totalAssets },
            ...balanceSheet.liabilities.map((a) => ({
              Posisi: 'Kewajiban',
              Akun: a.acc.name,
              Saldo: a.amt,
            })),
            ...balanceSheet.equity.map((a) => ({
              Posisi: 'Modal',
              Akun: a.acc.name,
              Saldo: a.amt,
            })),
            { Posisi: 'Laba Berjalan', Akun: '', Saldo: incomeStatement.netIncome },
            {
              Posisi: 'Total Kewajiban + Modal',
              Akun: '',
              Saldo: balanceSheet.totalLiabEquity,
            },
          ],
        },
        {
          name: 'Arus Kas',
          rows: [
            { Arus: 'Saldo awal kas + bank', Jumlah: cashFlow.opening },
            { Arus: 'Uang masuk', Jumlah: cashFlow.cashIn },
            { Arus: 'Uang keluar', Jumlah: -cashFlow.cashOut },
            { Arus: 'Saldo akhir kas + bank', Jumlah: cashFlow.ending },
          ],
        },
      ],
    );
    notify('Laporan Akuntansi (.xlsx) berhasil diunduh');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#221A1F]">
            Akuntansi &amp; laporan keuangan
          </h1>
          <p className="mt-1 text-xs text-[#6B5F66]">
            Periode {activePeriodObj?.label || activePeriodStr} ·{' '}
            <span
              className={`font-semibold ${
                periodLocked ? 'text-[#9A1F18]' : 'text-[#0B574A]'
              }`}
            >
              {periodLocked ? 'Terkunci (Sudah tutup buku)' : 'Terbuka'}
            </span>{' '}
            · Seluruh laporan dihitung otomatis dari jurnal terposting
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <select
            aria-label="Filter cabang akuntansi"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-medium"
          >
            <option value="all">Semua cabang</option>
            {activeBranches.map((b) => (
              <option key={b.id} value={b.id}>
                Cabang {b.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Dari tanggal"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 rounded-lg border border-[#CFC6CB] px-2.5 text-xs"
          />
          <span className="text-xs text-[#6B5F66]">s.d.</span>
          <input
            type="date"
            aria-label="Sampai tanggal"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 rounded-lg border border-[#CFC6CB] px-2.5 text-xs"
          />
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55]"
          >
            <Download className="h-3.5 w-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55]"
          >
            <Printer className="h-3.5 w-3.5" />
            PDF
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => setCloseModalOpen(true)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-white ${
                periodLocked
                  ? 'bg-[#3A1230] hover:bg-[#2B0C23]'
                  : 'bg-[#A81E55] hover:bg-[#8C1746]'
              }`}
            >
              {periodLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {periodLocked ? 'Buka kunci' : 'Tutup buku'}
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E4DEE1] bg-white p-1.5 no-print">
        {(
          [
            ['entry', 'Jurnal entry'],
            ['umum', 'Jurnal umum'],
            ['ledger', 'Buku besar'],
            ['lr', 'Laba rugi'],
            ['neraca', 'Neraca'],
            ['aruskas', 'Arus kas'],
            ['analisis', 'Analisis pelanggan'],
          ] as [AccTab, string][]
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === k
                ? 'bg-[#3A1230] text-white'
                : 'text-[#4F4349] hover:bg-[#F5F1F3]'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Tab 1: Journal Entry (Full CRUD) */}
      {tab === 'entry' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <aside className="rounded-xl border border-[#E4DEE1] bg-white p-4 xl:col-span-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#221A1F]">Daftar jurnal</h2>
              {canEdit && (
                <button
                  type="button"
                  onClick={resetEditorNew}
                  className="inline-flex items-center gap-1 rounded-md bg-[#A81E55] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#8C1746]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Baru
                </button>
              )}
            </div>
            <div className="divide-y divide-[#EFEBED] max-h-[520px] overflow-y-auto">
              {allDrafts.map((j) => {
                const amt = j.lines.reduce((s, l) => s + l.debit, 0);
                const active = selectedJournalId === j.id;
                return (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => loadJournalIntoEditor(j)}
                    className={`flex w-full items-start justify-between gap-2 py-2.5 px-2 text-left text-xs transition-colors ${
                      active ? 'bg-[#FBF3F6]' : 'hover:bg-[#FAF8F9]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-[#221A1F]">
                        {j.number}{' '}
                        <span
                          className={`font-sans font-semibold ${
                            j.status === 'posted' ? 'text-[#0B574A]' : 'text-[#8C5300]'
                          }`}
                        >
                          · {j.status === 'posted' ? 'Diposting' : 'Draf'}
                        </span>
                      </div>
                      <div className="truncate text-[#5C4F56]">{j.description}</div>
                      <div className="text-[11px] text-[#8F8289]">{formatDateID(j.date)}</div>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-[#221A1F] whitespace-nowrap">
                      {formatIDR(amt)}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="rounded-xl border border-[#E4DEE1] bg-white p-5 xl:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#221A1F]">
                  {editingJournal
                    ? `Jurnal entry ${editingJournal.number}`
                    : 'Buat jurnal entry baru'}
                </h2>
                <p className="text-xs text-[#6B5F66]">
                  Status:{' '}
                  <strong
                    className={
                      editingJournal?.status === 'posted'
                        ? 'text-[#0B574A]'
                        : 'text-[#8C5300]'
                    }
                  >
                    {editingJournal?.status === 'posted' ? 'Diposting' : 'Draf'}
                  </strong>
                  {editingJournal?.postedAt ? ` · Diposting ${formatDateID(editingJournal.postedAt)}` : ''}
                </p>
              </div>
              {editingJournal && editingJournal.status === 'draft' && canEdit && !periodLocked && (
                <button
                  type="button"
                  onClick={() => setDeleteJournal(editingJournal)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6B8B5] px-3 py-1.5 text-xs font-semibold text-[#9A1F18] hover:bg-[#FDF1F0]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus draf
                </button>
              )}
            </div>

            {isPeriodLocked(jDate) && (
              <div className="rounded-lg border border-[#F0C8C5] bg-[#FDF1F0] px-3 py-2 text-xs font-semibold text-[#9A1F18]">
                Periode {jDate.slice(0, 7)} sudah terkunci (tutup buku). Jurnal pada tanggal ini tidak dapat diubah atau diposting.
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[#4A3F45]">Tanggal</span>
                <input
                  type="date"
                  disabled={editorLocked}
                  value={jDate}
                  onChange={(e) => setJDate(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs disabled:bg-[#FAF8F9]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[#4A3F45]">Cabang</span>
                <select
                  disabled={editorLocked}
                  value={jBranchId}
                  onChange={(e) => setJBranchId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#CFC6CB] px-2.5 text-xs disabled:bg-[#FAF8F9]"
                >
                  {activeBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-[#4A3F45]">Keterangan transaksi</span>
                <input
                  type="text"
                  disabled={editorLocked}
                  value={jDesc}
                  onChange={(e) => setJDesc(e.target.value)}
                  placeholder="Contoh: Pendapatan jasa harian cabang Dadaha"
                  className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs disabled:bg-[#FAF8F9]"
                />
              </label>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#CFC6CB] text-[#6B5F66]">
                    <th className="py-2 pr-2 font-semibold">Akun</th>
                    <th className="py-2 px-2 font-semibold">Memo</th>
                    <th className="py-2 px-2 text-right font-semibold">Debit (Rp)</th>
                    <th className="py-2 px-2 text-right font-semibold">Kredit (Rp)</th>
                    <th className="py-2 pl-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEBED]">
                  {jLines.map((line, idx) => (
                    <tr key={line.id}>
                      <td className="py-2 pr-2 min-w-[190px]">
                        <select
                          disabled={editorLocked}
                          value={line.accountId}
                          onChange={(e) =>
                            setJLines((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, accountId: e.target.value } : x)),
                            )
                          }
                          className="h-9 w-full rounded-md border border-[#CFC6CB] px-2 text-xs disabled:bg-[#FAF8F9]"
                        >
                          {db.accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.code} {a.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          disabled={editorLocked}
                          value={line.memo}
                          onChange={(e) =>
                            setJLines((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, memo: e.target.value } : x)),
                            )
                          }
                          placeholder="Catatan baris"
                          className="h-9 w-full rounded-md border border-[#CFC6CB] px-2.5 text-xs disabled:bg-[#FAF8F9]"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          min={0}
                          disabled={editorLocked}
                          value={line.debit || ''}
                          onChange={(e) =>
                            setJLines((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, debit: Number(e.target.value) || 0, credit: 0 }
                                  : x,
                              ),
                            )
                          }
                          className="h-9 w-32 rounded-md border border-[#CFC6CB] px-2.5 text-right font-mono text-xs tabular-nums disabled:bg-[#FAF8F9]"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          min={0}
                          disabled={editorLocked}
                          value={line.credit || ''}
                          onChange={(e) =>
                            setJLines((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, credit: Number(e.target.value) || 0, debit: 0 }
                                  : x,
                              ),
                            )
                          }
                          className="h-9 w-32 rounded-md border border-[#CFC6CB] px-2.5 text-right font-mono text-xs tabular-nums disabled:bg-[#FAF8F9]"
                        />
                      </td>
                      <td className="py-2 pl-2 text-right">
                        {!editorLocked && jLines.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setJLines((prev) => prev.filter((_, i) => i !== idx))}
                            className="rounded p-1.5 text-[#9A1F18] hover:bg-[#FDF1F0]"
                            aria-label="Hapus baris"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#CFC6CB] font-mono text-xs font-bold tabular-nums">
                    <td colSpan={2} className="py-2.5 pr-2 font-sans">
                      Total ({isBalanced ? 'Seimbang' : 'Belum seimbang'})
                    </td>
                    <td className="py-2.5 px-2 text-right">{formatIDR(totalDebit)}</td>
                    <td className="py-2.5 px-2 text-right">{formatIDR(totalCredit)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>

            {!editorLocked && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setJLines((prev) => [
                      ...prev,
                      { id: genId('jl'), accountId: 'acc-kas', debit: 0, credit: 0, memo: '' },
                    ])
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah baris
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => saveJournal('draft')}
                    className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-4 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55]"
                  >
                    Simpan draf
                  </button>
                  <button
                    type="button"
                    disabled={!isBalanced}
                    onClick={() => saveJournal('posted')}
                    className="h-9 rounded-lg bg-[#A81E55] px-4 text-xs font-semibold text-white hover:bg-[#8C1746] disabled:opacity-40"
                  >
                    Posting jurnal
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Tab 2: General Journal (Jurnal Umum) */}
      {tab === 'umum' && (
        <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#221A1F]">Jurnal umum (terposting)</h2>
              <p className="text-xs text-[#6B5F66]">
                {formatDateID(dateFrom)} s.d. {formatDateID(dateTo)} · {postedInScope.length} jurnal
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#CFC6CB] bg-[#FAF8F9] text-[#6B5F66]">
                  <th className="px-3 py-2.5 font-semibold">Tanggal / No</th>
                  <th className="px-3 py-2.5 font-semibold">Cabang</th>
                  <th className="px-3 py-2.5 font-semibold">Akun &amp; keterangan</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Debit</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBED]">
                {postedInScope.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-[#6B5F66]">
                      Tidak ada jurnal terposting pada rentang tanggal ini.
                    </td>
                  </tr>
                ) : (
                  postedInScope.flatMap((j) =>
                    j.lines.map((l, i) => (
                      <tr key={l.id} className="hover:bg-[#FAF8F9]">
                        <td className="px-3 py-2 font-mono text-[11px] tabular-nums">
                          {i === 0 ? `${formatDateID(j.date)} · ${j.number}` : ''}
                        </td>
                        <td className="px-3 py-2 text-[#5C4F56]">
                          {i === 0 ? db.branches.find((b) => b.id === j.branchId)?.name || '-' : ''}
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-semibold text-[#221A1F]">
                            {db.accounts.find((a) => a.id === l.accountId)?.name || '-'}
                          </span>
                          <span className="ml-2 text-[#6B5F66]">{l.memo || j.description}</span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {l.debit > 0 ? formatIDR(l.debit) : '-'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {l.credit > 0 ? formatIDR(l.credit) : '-'}
                        </td>
                      </tr>
                    )),
                  )
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#CFC6CB] bg-[#FAF8F9] font-mono text-xs font-bold tabular-nums">
                  <td colSpan={3} className="px-3 py-2.5 font-sans">
                    Total jurnal pada periode terfilter
                  </td>
                  <td className="px-3 py-2.5 text-right">{formatIDR(umumTotalDebit)}</td>
                  <td className="px-3 py-2.5 text-right">{formatIDR(umumTotalCredit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* Tab 3: General Ledger (Buku Besar) - ALL accounts */}
      {tab === 'ledger' && (
        <section className="rounded-xl border border-[#E4DEE1] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#221A1F]">
                Buku besar: {ledgerData.acc?.code} {ledgerData.acc?.name}
              </h2>
              <p className="text-xs text-[#6B5F66]">
                Rincian mutasi dan saldo berjalan seluruh akun dari Master Data COA
              </p>
            </div>
            <select
              aria-label="Pilih akun buku besar"
              value={ledgerAccId}
              onChange={(e) => setLedgerAccId(e.target.value)}
              className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold"
            >
              {db.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#CFC6CB] bg-[#FAF8F9] text-[#6B5F66]">
                  <th className="px-3 py-2.5 font-semibold">Tanggal</th>
                  <th className="px-3 py-2.5 font-semibold">No / Keterangan</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Debit</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Kredit</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBED]">
                <tr className="bg-[#FAF8F9] font-semibold">
                  <td className="px-3 py-2">Saldo awal</td>
                  <td className="px-3 py-2 text-[#6B5F66]">
                    {branchFilter === 'all' ? 'Dari master saldo awal' : 'Filter cabang aktif'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">-</td>
                  <td className="px-3 py-2 text-right font-mono">-</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {formatIDR(ledgerData.opening)}
                  </td>
                </tr>
                {ledgerData.rows.map((r, i) => (
                  <tr key={`${r.number}-${i}`}>
                    <td className="px-3 py-2 font-mono text-[11px]">{formatDateID(r.date)}</td>
                    <td className="px-3 py-2">
                      <span className="font-mono font-semibold text-[#221A1F]">{r.number}</span>{' '}
                      <span className="text-[#5C4F56]">{r.desc}</span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {r.debit ? formatIDR(r.debit) : '-'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {r.credit ? formatIDR(r.credit) : '-'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                      {formatIDR(r.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#CFC6CB] bg-[#FAF8F9] font-bold">
                  <td colSpan={4} className="px-3 py-2.5">
                    Saldo akhir akun
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {formatIDR(ledgerData.ending)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* Tab 4: Laba Rugi */}
      {tab === 'lr' && (
        <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
          <h2 className="text-base font-bold text-[#221A1F]">Laporan Laba Rugi</h2>
          <p className="mb-4 text-xs text-[#6B5F66]">
            {formatDateID(dateFrom)} s.d. {formatDateID(dateTo)}
          </p>
          <table className="w-full border-collapse text-left text-xs">
            <tbody className="divide-y divide-[#EFEBED]">
              <tr className="bg-[#FAF8F9] font-bold">
                <td colSpan={2} className="px-3 py-2">Pendapatan</td>
              </tr>
              {incomeStatement.rev.map((r) => (
                <tr key={r.acc.id}>
                  <td className="px-3 py-2 pl-6">{r.acc.code} — {r.acc.name}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{formatIDR(r.amt)}</td>
                </tr>
              ))}
              <tr className="font-bold border-t border-[#CFC6CB]">
                <td className="px-3 py-2">Total Pendapatan</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{formatIDR(incomeStatement.totalRev)}</td>
              </tr>
              <tr className="bg-[#FAF8F9] font-bold">
                <td colSpan={2} className="px-3 py-2">Beban Operasional</td>
              </tr>
              {incomeStatement.exp.map((e) => (
                <tr key={e.acc.id}>
                  <td className="px-3 py-2 pl-6">{e.acc.code} — {e.acc.name}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{formatIDR(e.amt)}</td>
                </tr>
              ))}
              <tr className="font-bold border-t border-[#CFC6CB]">
                <td className="px-3 py-2">Total Beban</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{formatIDR(incomeStatement.totalExp)}</td>
              </tr>
              <tr className="border-t-2 border-[#3A1230] bg-[#FBF3F6] text-sm font-bold">
                <td className="px-3 py-3">Laba Bersih Periode</td>
                <td
                  className={`px-3 py-3 text-right font-mono tabular-nums ${
                    incomeStatement.netIncome >= 0 ? 'text-[#0B574A]' : 'text-[#9A1F18]'
                  }`}
                >
                  {formatIDR(incomeStatement.netIncome)}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      {/* Tab 5: Neraca */}
      {tab === 'neraca' && (
        <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#221A1F]">Laporan Neraca</h2>
              <p className="text-xs text-[#6B5F66]">Per {formatDateID(dateTo)}</p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B574A]">
              <CheckCircle2 className="h-4 w-4" />
              {balanceSheet.totalAssets === balanceSheet.totalLiabEquity
                ? 'Neraca seimbang'
                : 'Selisih filter cabang'}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <table className="w-full border-collapse text-left text-xs">
              <tbody className="divide-y divide-[#EFEBED]">
                <tr className="bg-[#FAF8F9] font-bold">
                  <td colSpan={2} className="px-3 py-2">Aset</td>
                </tr>
                {balanceSheet.assets.map((a) => (
                  <tr key={a.acc.id}>
                    <td className="px-3 py-2">{a.acc.code} — {a.acc.name}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{formatIDR(a.amt)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-[#3A1230] bg-[#FBF3F6] text-sm font-bold">
                  <td className="px-3 py-2.5">Total Aset</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {formatIDR(balanceSheet.totalAssets)}
                  </td>
                </tr>
              </tbody>
            </table>

            <table className="w-full border-collapse text-left text-xs">
              <tbody className="divide-y divide-[#EFEBED]">
                <tr className="bg-[#FAF8F9] font-bold">
                  <td colSpan={2} className="px-3 py-2">Kewajiban</td>
                </tr>
                {balanceSheet.liabilities.map((a) => (
                  <tr key={a.acc.id}>
                    <td className="px-3 py-2">{a.acc.code} — {a.acc.name}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{formatIDR(a.amt)}</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td className="px-3 py-2">Total Kewajiban</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{formatIDR(balanceSheet.totalLiab)}</td>
                </tr>
                <tr className="bg-[#FAF8F9] font-bold">
                  <td colSpan={2} className="px-3 py-2">Modal</td>
                </tr>
                {balanceSheet.equity.map((a) => (
                  <tr key={a.acc.id}>
                    <td className="px-3 py-2">{a.acc.code} — {a.acc.name}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{formatIDR(a.amt)}</td>
                  </tr>
                ))}
                <tr>
                  <td className="px-3 py-2">Laba berjalan periode</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{formatIDR(incomeStatement.netIncome)}</td>
                </tr>
                <tr className="border-t-2 border-[#3A1230] bg-[#FBF3F6] text-sm font-bold">
                  <td className="px-3 py-2.5">Total Kewajiban + Modal</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {formatIDR(balanceSheet.totalLiabEquity)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 6: Arus Kas */}
      {tab === 'aruskas' && (
        <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
          <h2 className="text-base font-bold text-[#221A1F]">Laporan Arus Kas</h2>
          <p className="mb-4 text-xs text-[#6B5F66]">
            Gabungan seluruh akun Kas &amp; Bank ({formatDateID(dateFrom)} - {formatDateID(dateTo)})
          </p>
          <table className="w-full border-collapse text-left text-sm">
            <tbody className="divide-y divide-[#EFEBED]">
              <tr className="font-semibold">
                <td className="px-3 py-3">Saldo awal Kas + Bank</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums">{formatIDR(cashFlow.opening)}</td>
              </tr>
              <tr>
                <td className="px-3 py-3">Total uang masuk (Debit Kas/Bank)</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-[#0B574A]">
                  +{formatIDR(cashFlow.cashIn)}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-3">Total uang keluar (Kredit Kas/Bank)</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-[#9A1F18]">
                  -{formatIDR(cashFlow.cashOut)}
                </td>
              </tr>
              <tr className="border-t-2 border-[#3A1230] bg-[#FBF3F6] font-bold">
                <td className="px-3 py-3">Saldo akhir Kas + Bank</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums">{formatIDR(cashFlow.ending)}</td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      {/* Tab 7: Analisis Pelanggan per Terapis & Cabang */}
      {tab === 'analisis' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
            <h2 className="text-base font-bold text-[#221A1F]">Analisis pelanggan per terapis</h2>
            <p className="mb-4 text-xs text-[#6B5F66]">
              Total pelanggan selesai dilayani pada rentang tanggal terpilih
            </p>
            <div className="space-y-3">
              {analytics.byTherapist.map((t) => (
                <div key={t.name}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#221A1F]">
                      {t.name} <span className="font-normal text-[#6B5F66]">· {t.branch}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#221A1F]">
                      {t.count} pelanggan
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                    <div
                      className="h-full rounded-full bg-[#A81E55]"
                      style={{ width: `${Math.round((t.count / analytics.maxTh) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
            <h2 className="text-base font-bold text-[#221A1F]">Analisis pelanggan per cabang</h2>
            <p className="mb-4 text-xs text-[#6B5F66]">
              Perbandingan volume layanan selesai antar cabang
            </p>
            <div className="space-y-4">
              {analytics.byBranch.map((b) => (
                <div key={b.name}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-bold text-[#221A1F]">Cabang {b.name}</span>
                    <span className="font-mono font-semibold tabular-nums text-[#221A1F]">
                      {b.count} pelanggan
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                    <div
                      className="h-full rounded-full bg-[#3A1230]"
                      style={{ width: `${Math.round((b.count / analytics.maxBr) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Tutup Buku Modal */}
      <Modal
        open={closeModalOpen}
        onClose={() => setCloseModalOpen(false)}
        title={periodLocked ? `Buka kunci periode ${activePeriodStr}` : `Tutup buku periode ${activePeriodStr}`}
        maxWidth="max-w-md"
      >
        <div className="space-y-3 text-xs text-[#4A3F45]">
          {periodLocked ? (
            <p>
              Membuka kunci akan mengizinkan kembali penambahan, pengeditan, dan posting jurnal pada periode{' '}
              <strong>{activePeriodStr}</strong>. Aktivitas akan tercatat di Audit Log.
            </p>
          ) : draftsInPeriod.length > 0 ? (
            <p className="font-semibold text-[#9A1F18]">
              Tidak bisa tutup buku: masih ada {draftsInPeriod.length} jurnal berstatus Draf pada periode{' '}
              {activePeriodStr}. Posting atau hapus terlebih dahulu.
            </p>
          ) : (
            <p>
              Seluruh jurnal periode <strong>{activePeriodStr}</strong> sudah diposting. Penguncian akan
              mencegah perubahan transaksi periode ini.
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCloseModalOpen(false)}
              className="rounded-lg border border-[#CFC6CB] bg-white px-4 py-2 font-semibold text-[#221A1F]"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!periodLocked && draftsInPeriod.length > 0}
              onClick={togglePeriodLock}
              className="rounded-lg bg-[#A81E55] px-4 py-2 font-semibold text-white hover:bg-[#8C1746] disabled:opacity-40"
            >
              {periodLocked ? 'Konfirmasi buka kunci' : 'Kunci periode'}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteJournal)}
        title="Hapus draf jurnal"
        message={`Hapus draf ${deleteJournal?.number}?`}
        onCancel={() => setDeleteJournal(null)}
        onConfirm={() => {
          if (!deleteJournal) return;
          updateDb(
            (prev) => ({
              ...prev,
              journals: prev.journals.filter((j) => j.id !== deleteJournal.id),
            }),
            {
              module: 'Akuntansi',
              action: 'delete',
              detail: `Hapus draf jurnal ${deleteJournal.number}`,
            },
          );
          if (selectedJournalId === deleteJournal.id) resetEditorNew();
          setDeleteJournal(null);
          notify('Draf jurnal dihapus');
        }}
      />
    </div>
  );
}
