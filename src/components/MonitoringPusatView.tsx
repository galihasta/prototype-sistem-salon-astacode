import { useMemo, useState } from 'react';
import { ArrowRight, Download, Printer, Search } from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import type { ModuleKey } from '../types/erp';
import {
  exportToExcel,
  formatDateID,
  formatIDR,
  formatMinToTime,
  formatPeriodLabel,
  PERIOD_OPTIONS,
  TODAY_ISO,
} from '../utils/export';
import { computeTeamKpiRows } from '../utils/kpi';

interface MonitoringPusatViewProps {
  onNavigate: (mod: ModuleKey) => void;
}

type SortKey = 'kpi_desc' | 'services_desc' | 'res_done_desc' | 'task_done_desc' | 'overdue_desc';

function statusTag(value: number, target: number, lowerIsBetter = false): { label: string; cls: string } {
  if (lowerIsBetter) {
    if (value <= target) return { label: 'Sesuai standar', cls: 'text-[#0B574A]' };
    if (value <= target + 5) return { label: 'Perlu dipantau', cls: 'text-[#8C5300]' };
    return { label: 'Di atas batas', cls: 'text-[#9A1F18]' };
  }
  if (value >= target + 5) return { label: 'Di atas target', cls: 'text-[#0B574A]' };
  if (value >= target) return { label: 'Sesuai standar', cls: 'text-[#1B4B91]' };
  return { label: 'Perlu perhatian', cls: 'text-[#8C5300]' };
}

function softCellTone(score: number): string {
  if (score >= 90) return 'bg-[#EAF5F2] text-[#0B574A]';
  if (score >= 80) return 'bg-[#EEF3FB] text-[#1B4B91]';
  return 'bg-[#FFF4E3] text-[#8C5300]';
}

export function MonitoringPusatView({ onNavigate }: MonitoringPusatViewProps) {
  const { db, notify } = useErpStore();
  const activeBranches = db.branches.filter((b) => b.isActive);

  const [period, setPeriod] = useState<string>('2026-12');
  const [branchScope, setBranchScope] = useState<string>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortKey>('kpi_desc');
  const [selectedEmpId, setSelectedEmpId] = useState<string>(db.employees[0]?.id || '');

  const inPeriod = (iso?: string) => period === 'all' || !iso || iso.startsWith(period);

  // --- Branch-level Enterprise Scorecards ---
  const branchCards = useMemo(() => {
    const revAccIds = new Set(
      db.accounts
        .filter((a) => {
          const sub = db.accountSubcategories.find((s) => s.id === a.subcategoryId);
          const cat = db.accountCategories.find((c) => c.id === sub?.categoryId);
          return cat?.name === 'Pendapatan';
        })
        .map((a) => a.id),
    );

    return activeBranches.map((b) => {
      const resAll = db.reservations.filter(
        (r) => r.branchId === b.id && inPeriod(r.date),
      );
      const resDone = resAll.filter((r) => r.status === 'selesai');
      const resActive = resAll.filter(
        (r) => r.status === 'booked' || r.status === 'checkin' || r.status === 'dilayani',
      );
      const resCancel = resAll.filter(
        (r) => r.status === 'batal' || r.status === 'tidak_datang',
      );
      const resCompletionPct = resAll.length
        ? Math.round((resDone.length / resAll.length) * 100)
        : 0;
      const cancelRatePct = resAll.length
        ? Math.round((resCancel.length / resAll.length) * 100)
        : 0;

      const therapists = db.therapists.filter((t) => t.isActive && t.branchId === b.id);
      const uniqueDates = Math.max(1, new Set(resAll.map((r) => r.date)).size);
      const capacityMin = therapists.length * 480 * uniqueDates;
      const workedMin = resDone.reduce(
        (s, r) =>
          s +
          (r.actualEndMin && r.actualStartMin
            ? Math.max(10, r.actualEndMin - r.actualStartMin)
            : r.durationMin),
        0,
      );
      const utilPct = capacityMin > 0 ? Math.min(100, Math.round((workedMin / capacityMin) * 100)) : 0;
      const avgDurMin = resDone.length ? Math.round(workedMin / resDone.length) : 0;

      const manualBranch = db.manualRecaps.filter(
        (m) => m.branchId === b.id && inPeriod(m.date),
      );
      const totalSalonSessions = resDone.length + manualBranch.length;

      const tasksBranch = db.tasks.filter(
        (t) => t.branchId === b.id && (inPeriod(t.dueDate) || inPeriod(t.createdAt)),
      );
      const tasksDone = tasksBranch.filter((t) => t.statusId === 'st-done').length;
      const tasksReview = tasksBranch.filter((t) => t.statusId === 'st-review').length;
      const tasksProg = tasksBranch.filter((t) => t.statusId === 'st-prog').length;
      const tasksOverdue = tasksBranch.filter(
        (t) =>
          (t.statusId === 'st-todo' || t.statusId === 'st-prog') && t.dueDate < TODAY_ISO,
      ).length;
      const taskCompletionPct = tasksBranch.length
        ? Math.round((tasksDone / tasksBranch.length) * 100)
        : 0;

      const { rows: empRows } = computeTeamKpiRows(db, period, b.id);
      const avgKpi = empRows.length
        ? Math.round(empRows.reduce((s, r) => s + r.finalScore, 0) / empRows.length)
        : 0;
      const topTeam = empRows.filter((r) => r.grade === 'Sangat baik').length;
      const coachTeam = empRows.filter((r) => r.grade === 'Perlu bimbingan').length;

      const journalsBranch = db.journals.filter(
        (j) => j.branchId === b.id && inPeriod(j.date),
      );
      const revenue = journalsBranch.reduce(
        (sum, j) =>
          sum +
          j.lines.reduce(
            (ls, l) => ls + (revAccIds.has(l.accountId) ? l.credit - l.debit : 0),
            0,
          ),
        0,
      );
      const estResRevenue = resDone.reduce((s, r) => s + r.price, 0);

      return {
        branch: b,
        therapistsCount: therapists.length,
        teamCount: empRows.length,
        resTotal: resAll.length,
        resDoneCount: resDone.length,
        resActiveCount: resActive.length,
        resCancelCount: resCancel.length,
        resCompletionPct,
        cancelRatePct,
        utilPct,
        avgDurMin,
        manualCount: manualBranch.length,
        totalSalonSessions,
        tasksTotal: tasksBranch.length,
        tasksDone,
        tasksReview,
        tasksProg,
        tasksOverdue,
        taskCompletionPct,
        avgKpi,
        topTeam,
        coachTeam,
        revenue,
        estResRevenue,
      };
    });
  }, [activeBranches, db, period]);

  // --- Network HQ Totals (filtered by branchScope or all) ---
  const hqSummary = useMemo(() => {
    const scoped =
      branchScope === 'all'
        ? branchCards
        : branchCards.filter((b) => b.branch.id === branchScope);
    const totalRes = scoped.reduce((s, b) => s + b.resTotal, 0);
    const doneRes = scoped.reduce((s, b) => s + b.resDoneCount, 0);
    const cancelRes = scoped.reduce((s, b) => s + b.resCancelCount, 0);
    const totalSessions = scoped.reduce((s, b) => s + b.totalSalonSessions, 0);
    const totalTasks = scoped.reduce((s, b) => s + b.tasksTotal, 0);
    const doneTasks = scoped.reduce((s, b) => s + b.tasksDone, 0);
    const overdueTasks = scoped.reduce((s, b) => s + b.tasksOverdue, 0);
    const totalTeam = scoped.reduce((s, b) => s + b.teamCount, 0) || 1;
    const weightedKpi = Math.round(
      scoped.reduce((s, b) => s + b.avgKpi * b.teamCount, 0) / totalTeam,
    );
    const avgUtil = scoped.length
      ? Math.round(scoped.reduce((s, b) => s + b.utilPct, 0) / scoped.length)
      : 0;
    const totalRevenue = scoped.reduce((s, b) => s + b.revenue, 0);

    return {
      resCompletionPct: totalRes ? Math.round((doneRes / totalRes) * 100) : 0,
      cancelRatePct: totalRes ? Math.round((cancelRes / totalRes) * 100) : 0,
      taskCompletionPct: totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0,
      totalRes,
      doneRes,
      cancelRes,
      totalSessions,
      totalTasks,
      doneTasks,
      overdueTasks,
      weightedKpi,
      avgUtil,
      totalRevenue,
    };
  }, [branchCards, branchScope]);

  // --- Per-Member Full Operational + KPI Matrix ---
  const memberPerformance = useMemo(() => {
    const { rows: baseRows, weights } = computeTeamKpiRows(db, period, branchScope);
    const enriched = baseRows.map((row) => {
      const assignedRes = db.reservations.filter(
        (r) =>
          inPeriod(r.date) &&
          (r.therapistId === row.emp.therapistId ||
            (!r.therapistId && r.preferredTherapistId === row.emp.therapistId)) &&
          Boolean(row.emp.therapistId),
      );
      const resDone = assignedRes.filter((r) => r.status === 'selesai');
      const resActive = assignedRes.filter(
        (r) => r.status === 'booked' || r.status === 'checkin' || r.status === 'dilayani',
      );
      const resCancel = assignedRes.filter(
        (r) => r.status === 'batal' || r.status === 'tidak_datang',
      );
      const resCompletionPct = assignedRes.length
        ? Math.round((resDone.length / assignedRes.length) * 100)
        : 0;

      const totalMinutes =
        resDone.reduce(
          (s, r) =>
            s +
            (r.actualEndMin && r.actualStartMin
              ? Math.max(10, r.actualEndMin - r.actualStartMin)
              : r.durationMin),
          0,
        ) + row.manual.reduce((s, m) => s + m.durationMin, 0);
      const avgDurMin = row.totalServices ? Math.round(totalMinutes / row.totalServices) : 0;
      const estRevenue = resDone.reduce((s, r) => s + r.price, 0);

      const myTasks = db.tasks.filter(
        (t) => t.assigneeId === row.emp.id && (inPeriod(t.dueDate) || inPeriod(t.createdAt)),
      );
      const taskProg = myTasks.filter((t) => t.statusId === 'st-prog').length;
      const taskTodo = myTasks.filter((t) => t.statusId === 'st-todo').length;
      const taskOverdue = myTasks.filter(
        (t) =>
          (t.statusId === 'st-todo' || t.statusId === 'st-prog') && t.dueDate < TODAY_ISO,
      ).length;

      const note =
        db.kpiNotes.find((n) => n.employeeId === row.emp.id && n.period === period)?.note || '';

      return {
        ...row,
        assignedResCount: assignedRes.length,
        resDoneCount: resDone.length,
        resActiveCount: resActive.length,
        resCancelCount: resCancel.length,
        resCompletionPct,
        totalMinutes,
        avgDurMin,
        estRevenue,
        myTasks,
        taskProg,
        taskTodo,
        taskOverdue,
        note,
      };
    });

    return { enriched, weights };
  }, [db, period, branchScope]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = memberPerformance.enriched.filter((m) => {
      if (deptFilter !== 'all' && m.emp.departmentId !== deptFilter) return false;
      if (
        q &&
        !`${m.emp.name} ${m.positionName} ${m.branchName} ${m.departmentName}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'services_desc') return b.totalServices - a.totalServices;
      if (sortBy === 'res_done_desc') return b.resDoneCount - a.resDoneCount;
      if (sortBy === 'task_done_desc') return b.taskDone - a.taskDone;
      if (sortBy === 'overdue_desc') return b.taskOverdue - a.taskOverdue;
      return b.finalScore - a.finalScore;
    });
  }, [memberPerformance.enriched, deptFilter, search, sortBy]);

  const selectedMember =
    filteredMembers.find((m) => m.emp.id === selectedEmpId) || filteredMembers[0] || null;

  const handleExport = () => {
    exportToExcel(
      `Monitoring-Pusat-KPI-Cabang-${period}.xlsx`,
      'Scorecard Cabang',
      branchCards.map((b) => ({
        Cabang: b.branch.name,
        Periode: period,
        JumlahTim: b.teamCount,
        TerapisAktif: b.therapistsCount,
        TotalReservasi: b.resTotal,
        ReservasiSelesai: b.resDoneCount,
        PersenSelesaiReservasi: b.resCompletionPct,
        BatalNoShow: b.resCancelCount,
        PersenBatalNoShow: b.cancelRatePct,
        UtilisasiPersen: b.utilPct,
        TotalSesiSalon: b.totalSalonSessions,
        RataDurasiMenit: b.avgDurMin,
        TugasSelesai: b.tasksDone,
        TotalTugas: b.tasksTotal,
        PersenTugasSelesai: b.taskCompletionPct,
        TugasTerlambat: b.tasksOverdue,
        RataKPI: b.avgKpi,
        PendapatanJurnal: b.revenue,
      })),
      [
        {
          name: 'Kinerja Anggota Tim',
          rows: memberPerformance.enriched.map((m) => ({
            Nama: m.emp.name,
            Cabang: m.branchName,
            Departemen: m.departmentName,
            Jabatan: m.positionName,
            TotalReservasi: m.assignedResCount,
            ReservasiSelesai: m.resDoneCount,
            ReservasiBatalNoShow: m.resCancelCount,
            TotalSesiSalon: m.totalServices,
            TotalMenitLayanan: m.totalMinutes,
            EstimasiOmzetLayanan: m.estRevenue,
            TugasSelesai: m.taskDone,
            TotalTugas: m.taskTotal,
            TugasReview: m.taskPending,
            TugasTerlambat: m.taskOverdue,
            SkorLayanan: m.layananScore,
            SkorWaktu: m.waktuScore,
            SkorTugas: m.taskScore,
            SkorHadir: m.hadirScore,
            SkorAkhirKPI: m.finalScore,
            Predikat: m.grade,
          })),
        },
      ],
    );
    notify('Laporan Monitoring Pusat (Excel .xlsx) berhasil diunduh');
  };

  const periodLabel = formatPeriodLabel(period);

  const kpiTag = statusTag(hqSummary.weightedKpi, 85);
  const resTag = statusTag(hqSummary.resCompletionPct, 80);
  const cancelTag = statusTag(hqSummary.cancelRatePct, 10, true);
  const utilTag = statusTag(hqSummary.avgUtil, 65);
  const taskTag = statusTag(hqSummary.taskCompletionPct, 80);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#221A1F]">
            Monitoring Pusat &amp; evaluasi jaringan
          </h1>
          <p className="mt-1 text-xs text-[#6B5F66]">
            Analisis standar enterprise lintas cabang: reservasi, produktivitas sesi salon, tugas Kanban, dan skor KPI · {periodLabel}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <select
            aria-label="Pilih periode pusat"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
            <option value="all">Semua periode</option>
          </select>
          <select
            aria-label="Filter cabang pusat"
            value={branchScope}
            onChange={(e) => setBranchScope(e.target.value)}
            className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-medium"
          >
            <option value="all">Semua cabang ({activeBranches.length})</option>
            {activeBranches.map((b) => (
              <option key={b.id} value={b.id}>
                Cabang {b.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#3A1230] px-3.5 text-xs font-semibold text-white hover:bg-[#2A0D23] whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak PDF
          </button>
        </div>
      </div>

      {/* 1. Enterprise Benchmark Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          {
            label: 'Skor KPI jaringan',
            value: `${hqSummary.weightedKpi}%`,
            target: 'Target ≥ 85%',
            tag: kpiTag,
            detail: `Omzet ${formatIDR(hqSummary.totalRevenue)}`,
          },
          {
            label: 'Penyelesaian reservasi',
            value: `${hqSummary.resCompletionPct}%`,
            target: 'Target ≥ 80%',
            tag: resTag,
            detail: `${hqSummary.doneRes} dari ${hqSummary.totalRes} reservasi`,
          },
          {
            label: 'Rasio batal & no-show',
            value: `${hqSummary.cancelRatePct}%`,
            target: 'Batas ≤ 10%',
            tag: cancelTag,
            detail: `${hqSummary.cancelRes} batal / tidak hadir`,
          },
          {
            label: 'Utilisasi kapasitas',
            value: `${hqSummary.avgUtil}%`,
            target: 'Target ≥ 65%',
            tag: utilTag,
            detail: `${hqSummary.totalSessions} total sesi layanan`,
          },
          {
            label: 'Penyelesaian tugas tim',
            value: `${hqSummary.taskCompletionPct}%`,
            target: 'Target ≥ 80%',
            tag: taskTag,
            detail: `${hqSummary.doneTasks}/${hqSummary.totalTasks} tugas · ${hqSummary.overdueTasks} lewat tenggat`,
          },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-[#E4DEE1] bg-white p-4">
            <div className="text-xs font-medium text-[#6B5F66]">{item.label}</div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-[#221A1F]">
                {item.value}
              </span>
              <span className={`text-[11px] font-semibold ${item.tag.cls}`}>
                {item.tag.label}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-[#7D7178]">
              {item.target} · {item.detail}
            </div>
          </div>
        ))}
      </section>

      {/* 2. Side-by-Side Branch Cards + Enterprise Scorecard Table */}
      <section className="space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {branchCards.map((bc) => (
            <div
              key={bc.branch.id}
              className="rounded-xl border border-[#E4DEE1] bg-white p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EFEBED] pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#221A1F]">
                    Cabang {bc.branch.name}
                  </h2>
                  <p className="text-xs text-[#6B5F66]">
                    {bc.teamCount} karyawan · {bc.therapistsCount} terapis aktif ·{' '}
                    {bc.topTeam} sangat baik · {bc.coachTeam} bimbingan
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-[#6B5F66]">Pendapatan jurnal</div>
                  <div className="font-mono text-sm font-bold tabular-nums text-[#221A1F]">
                    {formatIDR(bc.revenue)}
                  </div>
                </div>
              </div>

              {/* 4 clean % bars */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                {[
                  { label: 'Rata-rata KPI tim', pct: bc.avgKpi, color: '#3A1230' },
                  { label: 'Selesai reservasi', pct: bc.resCompletionPct, color: '#0B574A' },
                  { label: 'Utilisasi terapis', pct: bc.utilPct, color: '#A81E55' },
                  { label: 'Tugas Kanban selesai', pct: bc.taskCompletionPct, color: '#1B4B91' },
                ].map((bar) => (
                  <div key={bar.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#5C4F56]">{bar.label}</span>
                      <span className="font-mono font-bold tabular-nums text-[#221A1F]">
                        {bar.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${bar.pct}%`, backgroundColor: bar.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Quiet operational breakdown */}
              <div className="grid grid-cols-3 gap-3 border-t border-[#EFEBED] pt-3 text-xs">
                <div>
                  <div className="text-[#7D7178]">Reservasi</div>
                  <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#221A1F]">
                    {bc.resDoneCount} selesai / {bc.resActiveCount} aktif
                  </div>
                  <div className="text-[11px] text-[#9A1F18]">
                    {bc.resCancelCount} batal / no-show
                  </div>
                </div>
                <div>
                  <div className="text-[#7D7178]">Sesi salon</div>
                  <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#221A1F]">
                    {bc.totalSalonSessions} sesi
                  </div>
                  <div className="text-[11px] text-[#6B5F66]">
                    Rata-rata {bc.avgDurMin || 0} mnt · {bc.manualCount} manual
                  </div>
                </div>
                <div>
                  <div className="text-[#7D7178]">Tugas tim</div>
                  <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#221A1F]">
                    {bc.tasksDone}/{bc.tasksTotal} selesai
                  </div>
                  <div className="text-[11px] text-[#8C5300]">
                    {bc.tasksReview} review · {bc.tasksOverdue} lewat tenggat
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Comparative Branch Table */}
        <div className="overflow-hidden rounded-xl border border-[#E4DEE1] bg-white">
          <div className="border-b border-[#EFEBED] px-5 py-3.5">
            <h2 className="text-sm font-bold text-[#221A1F]">
              Scorecard perbandingan cabang vs standar enterprise
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#CFC6CB] bg-[#FAF8F9] text-[#6B5F66]">
                  <th className="px-5 py-2.5 font-semibold">Cabang</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Reservasi</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Selesai (%)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Batal/No-show</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Utilisasi</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Sesi salon</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Tugas selesai</th>
                  <th className="px-3 py-2.5 text-center font-semibold">KPI rata-rata</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Omzet jurnal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBED] font-mono tabular-nums">
                {branchCards.map((bc) => (
                  <tr key={bc.branch.id} className="hover:bg-[#FAF8F9]">
                    <td className="px-5 py-3 font-sans text-sm font-bold text-[#221A1F]">
                      {bc.branch.name}
                    </td>
                    <td className="px-3 py-3 text-right">{bc.resTotal}</td>
                    <td className="px-3 py-3 text-right text-[#0B574A]">{bc.resCompletionPct}%</td>
                    <td className="px-3 py-3 text-right text-[#9A1F18]">{bc.cancelRatePct}%</td>
                    <td className="px-3 py-3 text-right">{bc.utilPct}%</td>
                    <td className="px-3 py-3 text-right">{bc.totalSalonSessions}</td>
                    <td className="px-3 py-3 text-right">
                      {bc.tasksDone}/{bc.tasksTotal} ({bc.taskCompletionPct}%)
                    </td>
                    <td className="px-2 py-2 text-center">
                      <span className={`block rounded-md py-1 font-bold ${softCellTone(bc.avgKpi)}`}>
                        {bc.avgKpi}%
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-semibold text-[#221A1F]">
                      {formatIDR(bc.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 3. Full Team Member Operational + KPI Breakdown */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-[#E4DEE1] bg-white xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEBED] px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-[#221A1F]">
                Analisis lengkap kinerja tiap anggota tim
              </h2>
              <p className="text-xs text-[#6B5F66]">
                Reservasi ditangani, sesi layanan salon, tugas Kanban, serta rincian skor KPI
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8F8289]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama staf..."
                  className="h-9 rounded-lg border border-[#CFC6CB] pl-8 pr-3 text-xs"
                />
              </div>
              <select
                aria-label="Filter departemen"
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-2.5 text-xs"
              >
                <option value="all">Semua departemen</option>
                {db.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Urutkan anggota tim"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-2.5 text-xs"
              >
                <option value="kpi_desc">KPI tertinggi</option>
                <option value="services_desc">Sesi salon terbanyak</option>
                <option value="res_done_desc">Reservasi selesai</option>
                <option value="task_done_desc">Tugas selesai</option>
                <option value="overdue_desc">Tugas terlambat</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#CFC6CB] bg-[#FAF8F9] text-[#6B5F66]">
                  <th className="px-4 py-2.5 font-semibold">Anggota tim</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">Reservasi</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">Sesi salon</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">Tugas selesai</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">Terlambat</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">KPI</th>
                  <th className="px-4 py-2.5 font-semibold">Predikat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBED]">
                {filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#6B5F66]">
                      Tidak ada anggota tim yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((m) => {
                    const active = selectedMember?.emp.id === m.emp.id;
                    return (
                      <tr
                        key={m.emp.id}
                        onClick={() => setSelectedEmpId(m.emp.id)}
                        className={`cursor-pointer transition-colors ${
                          active ? 'bg-[#FBF3F6]' : 'hover:bg-[#FAF8F9]'
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="font-bold text-[#221A1F]">{m.emp.name}</div>
                          <div className="text-[11px] text-[#6B5F66]">
                            {m.positionName} · {m.branchName}
                          </div>
                        </td>
                        <td className="px-2.5 py-3 text-right font-mono tabular-nums">
                          <span className="font-semibold text-[#221A1F]">{m.resDoneCount}</span>
                          <span className="text-[#7D7178]">/{m.assignedResCount}</span>
                        </td>
                        <td className="px-2.5 py-3 text-right font-mono tabular-nums">
                          <div className="font-semibold text-[#221A1F]">{m.totalServices}</div>
                          <div className="text-[10px] text-[#7D7178]">
                            {m.avgDurMin ? `${m.avgDurMin} mnt` : '-'}
                          </div>
                        </td>
                        <td className="px-2.5 py-3 text-right font-mono tabular-nums">
                          <span className="font-semibold text-[#221A1F]">{m.taskDone}</span>
                          <span className="text-[#7D7178]">/{m.taskTotal}</span>
                        </td>
                        <td
                          className={`px-2.5 py-3 text-right font-mono tabular-nums ${
                            m.taskOverdue > 0 ? 'font-bold text-[#9A1F18]' : 'text-[#8F8289]'
                          }`}
                        >
                          {m.taskOverdue}
                        </td>
                        <td className="px-1.5 py-2 text-center">
                          <span
                            className={`block rounded-md py-1 font-mono font-bold tabular-nums ${softCellTone(
                              m.finalScore,
                            )}`}
                          >
                            {m.finalScore}%
                          </span>
                        </td>
                        <td
                          className={`px-4 py-3 font-semibold whitespace-nowrap ${
                            m.grade === 'Sangat baik'
                              ? 'text-[#0B574A]'
                              : m.grade === 'Baik'
                                ? 'text-[#1B4B91]'
                                : 'text-[#8C5300]'
                          }`}
                        >
                          {m.grade}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Member Deep-Dive Side Panel */}
        <aside className="rounded-xl border border-[#E4DEE1] bg-white p-5 xl:col-span-4 space-y-4">
          {!selectedMember ? (
            <p className="text-xs text-[#6B5F66]">Pilih salah satu anggota tim untuk melihat rincian.</p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2 border-b border-[#EFEBED] pb-3">
                <div>
                  <div className="text-[11px] font-medium text-[#6B5F66]">
                    {selectedMember.departmentName} · {selectedMember.branchName}
                  </div>
                  <h3 className="text-lg font-bold text-[#221A1F]">
                    {selectedMember.emp.name}
                  </h3>
                  <div className="text-xs text-[#5C4F56]">{selectedMember.positionName}</div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-2xl font-bold tabular-nums text-[#221A1F]">
                    {selectedMember.finalScore}%
                  </div>
                  <div
                    className={`text-[11px] font-semibold ${
                      selectedMember.grade === 'Sangat baik'
                        ? 'text-[#0B574A]'
                        : selectedMember.grade === 'Baik'
                          ? 'text-[#1B4B91]'
                          : 'text-[#8C5300]'
                    }`}
                  >
                    {selectedMember.grade}
                  </div>
                </div>
              </div>

              {/* 4 KPI Component Scores */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                {[
                  { label: `Layanan (${memberPerformance.weights.layananPct}%)`, val: selectedMember.layananScore },
                  { label: `Waktu (${memberPerformance.weights.waktuPct}%)`, val: selectedMember.waktuScore },
                  { label: `Tugas (${memberPerformance.weights.taskPct}%)`, val: selectedMember.taskScore },
                  { label: `Hadir (${memberPerformance.weights.hadirPct}%)`, val: selectedMember.hadirScore },
                ].map((s) => (
                  <div key={s.label} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#6B5F66]">{s.label}</span>
                      <span className="font-mono font-bold tabular-nums text-[#221A1F]">
                        {s.val}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${s.val}%`,
                          backgroundColor:
                            s.val >= 90 ? '#0B574A' : s.val >= 80 ? '#1B4B91' : '#C87A00',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Operational Numbers */}
              <dl className="divide-y divide-[#EFEBED] border-y border-[#EFEBED] text-xs">
                {[
                  ['Total sesi salon', `${selectedMember.totalServices} sesi (${selectedMember.totalMinutes} mnt)`],
                  ['Reservasi selesai', `${selectedMember.resDoneCount} / ${selectedMember.assignedResCount} (${selectedMember.resCompletionPct}%)`],
                  ['Reservasi batal / no-show', `${selectedMember.resCancelCount} pelanggan`],
                  ['Estimasi omzet layanan', formatIDR(selectedMember.estRevenue)],
                  ['Tugas Kanban', `${selectedMember.taskDone} selesai · ${selectedMember.taskProg} jalan · ${selectedMember.taskPending} review`],
                  ['Tugas melewati tenggat', `${selectedMember.taskOverdue} tugas`],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-2 py-2">
                    <dt className="text-[#6B5F66]">{k}</dt>
                    <dd className="text-right font-mono font-semibold tabular-nums text-[#221A1F]">
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>

              {/* Recent completed reservations */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#221A1F]">Riwayat layanan selesai terbaru</h4>
                {selectedMember.doneRes.length === 0 && selectedMember.manual.length === 0 ? (
                  <p className="text-xs text-[#6B5F66]">Belum ada layanan selesai pada periode ini.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {selectedMember.doneRes.slice(0, 4).map((r) => (
                      <div key={r.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-[#3A3035]">
                          {db.services.find((s) => s.id === r.serviceId)?.name || '-'} · {r.customerName}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#6B5F66]">
                          {formatDateID(r.date)} {formatMinToTime(r.scheduledMin)}
                        </span>
                      </div>
                    ))}
                    {selectedMember.manual.slice(0, 2).map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-[#3A3035]">
                          {m.serviceName} · {m.customerLabel}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#6B5F66]">
                          {m.durationMin} mnt (manual)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {selectedMember.note && (
                <div className="rounded-lg bg-[#FAF8F9] p-3 text-xs text-[#4A3F45]">
                  <div className="font-semibold text-[#221A1F]">Catatan supervisi</div>
                  <p className="mt-1 leading-relaxed">{selectedMember.note}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1 no-print">
                <button
                  type="button"
                  onClick={() => onNavigate('kpi')}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#A81E55] py-2 text-xs font-semibold text-white hover:bg-[#8C1746]"
                >
                  Evaluasi KPI
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('tugas')}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#CFC6CB] bg-white py-2 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55]"
                >
                  Lihat Kanban
                </button>
              </div>
            </>
          )}
        </aside>
      </section>
    </div>
  );
}
