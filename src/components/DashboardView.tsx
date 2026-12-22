import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import type { ModuleKey, ReservationStatus } from '../types/erp';
import {
  formatDateID,
  formatIDR,
  formatMinToTime,
  formatPeriodLabel,
  PERIOD_OPTIONS,
  TODAY_ISO,
} from '../utils/export';
import { computeTeamKpiRows } from '../utils/kpi';

interface DashboardViewProps {
  onNavigate: (mod: ModuleKey) => void;
}

type DashTab = 'ringkasan' | 'reservasi' | 'kpi';
type GradeFilter = 'all' | 'Sangat baik' | 'Baik' | 'Perlu bimbingan';
type SortMode = 'score_desc' | 'score_asc' | 'services_desc' | 'name_asc';

const RES_STATUS_STYLE: Record<
  ReservationStatus,
  { label: string; bar: string; text: string }
> = {
  booked: { label: 'Booked', bar: '#1B4B91', text: '#1B4B91' },
  checkin: { label: 'Check-in', bar: '#C87A00', text: '#8C5300' },
  dilayani: { label: 'Dilayani', bar: '#A81E55', text: '#A81E55' },
  selesai: { label: 'Selesai', bar: '#0B574A', text: '#0B574A' },
  tidak_datang: { label: 'Tidak datang', bar: '#9A1F18', text: '#9A1F18' },
  batal: { label: 'Batal', bar: '#9E9399', text: '#5C4F56' },
};

function scoreCellStyle(score: number): string {
  if (score >= 90) return 'bg-[#EAF5F2] text-[#0B574A]';
  if (score >= 80) return 'bg-[#EEF3FB] text-[#1B4B91]';
  return 'bg-[#FFF4E3] text-[#8C5300]';
}

function gradeTextClass(grade: string): string {
  if (grade === 'Sangat baik') return 'text-[#0B574A]';
  if (grade === 'Baik') return 'text-[#1B4B91]';
  return 'text-[#8C5300]';
}

export function DashboardView({ onNavigate }: DashboardViewProps) {
  const { db, currentUserId } = useErpStore();
  const [activeTab, setActiveTab] = useState<DashTab>('ringkasan');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>(TODAY_ISO);
  const [kpiPeriod, setKpiPeriod] = useState<string>('2026-12');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  // KPI matrix filters
  const [kpiSearch, setKpiSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('score_desc');

  const activeBranches = db.branches.filter((b) => b.isActive);
  const currentUser = db.users.find((u) => u.id === currentUserId);

  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.branchId && currentUser.branchId !== 'all') {
      setBranchFilter(currentUser.branchId);
    } else {
      setBranchFilter('all');
    }
  }, [currentUserId, currentUser?.branchId]);

  // --- Reservation Metrics ---
  const resMetrics = useMemo(() => {
    const scopeRes = db.reservations.filter(
      (r) => r.date === dateFilter && (branchFilter === 'all' || r.branchId === branchFilter),
    );
    const total = scopeRes.length;
    const booked = scopeRes.filter((r) => r.status === 'booked').length;
    const checkin = scopeRes.filter((r) => r.status === 'checkin').length;
    const dilayani = scopeRes.filter((r) => r.status === 'dilayani').length;
    const selesai = scopeRes.filter((r) => r.status === 'selesai').length;
    const noShow = scopeRes.filter((r) => r.status === 'tidak_datang').length;
    const batal = scopeRes.filter((r) => r.status === 'batal').length;
    const selesaiPct = total > 0 ? Math.round((selesai / total) * 100) : 0;
    const noShowPct = total > 0 ? Math.round(((noShow + batal) / total) * 100) : 0;

    const activeTherapists = db.therapists.filter(
      (t) => t.isActive && (branchFilter === 'all' || t.branchId === branchFilter),
    );
    const totalShiftMin = activeTherapists.length * 480;
    const filledMin = scopeRes
      .filter((r) => r.status === 'dilayani' || r.status === 'selesai')
      .reduce(
        (acc, r) =>
          acc +
          (r.actualEndMin && r.actualStartMin
            ? Math.max(10, r.actualEndMin - r.actualStartMin)
            : r.durationMin),
        0,
      );
    const util = totalShiftMin > 0 ? Math.min(100, Math.round((filledMin / totalShiftMin) * 100)) : 0;

    const dayJournals = db.journals.filter(
      (j) => j.date === dateFilter && (branchFilter === 'all' || j.branchId === branchFilter),
    );
    const revAccIds = new Set(
      db.accounts
        .filter((a) => {
          const sub = db.accountSubcategories.find((s) => s.id === a.subcategoryId);
          const cat = db.accountCategories.find((c) => c.id === sub?.categoryId);
          return cat?.name === 'Pendapatan';
        })
        .map((a) => a.id),
    );
    const revenue = dayJournals.reduce(
      (sum, j) =>
        sum +
        j.lines.reduce(
          (ls, l) => ls + (revAccIds.has(l.accountId) ? l.credit - l.debit : 0),
          0,
        ),
      0,
    );
    const draftCount = dayJournals.filter((j) => j.status === 'draft').length;

    const hours = Array.from({ length: 9 }, (_, i) => 9 + i).map((h) => {
      const count = scopeRes.filter(
        (r) => Math.floor(r.scheduledMin / 60) === h && r.status !== 'batal',
      ).length;
      return { hour: String(h).padStart(2, '0'), count };
    });
    const maxHour = Math.max(1, ...hours.map((h) => h.count));

    const statusBreakdown: { key: ReservationStatus; count: number; pct: number }[] = (
      ['selesai', 'dilayani', 'checkin', 'booked', 'tidak_datang', 'batal'] as ReservationStatus[]
    ).map((key) => {
      const count = scopeRes.filter((r) => r.status === key).length;
      return { key, count, pct: total > 0 ? Math.round((count / total) * 100) : 0 };
    });

    const sortedDayList = [...scopeRes].sort((a, b) => a.scheduledMin - b.scheduledMin);

    return {
      total,
      booked,
      checkin,
      dilayani,
      selesai,
      noShow,
      batal,
      selesaiPct,
      noShowPct,
      util,
      revenue,
      draftCount,
      hours,
      maxHour,
      statusBreakdown,
      sortedDayList,
    };
  }, [db, branchFilter, dateFilter]);

  // --- Monthly Service Achievement (Honest live DB aggregation) ---
  const monthlyServiceData = useMemo(() => {
    const scopeRes = db.reservations.filter(
      (r) => branchFilter === 'all' || r.branchId === branchFilter,
    );
    const scopeManual = db.manualRecaps.filter(
      (m) => branchFilter === 'all' || m.branchId === branchFilter,
    );
    const anchorYm =
      /^\d{4}-\d{2}$/.test(kpiPeriod) ? kpiPeriod : TODAY_ISO.slice(0, 7);
    const [anchorY, anchorM] = anchorYm.split('-').map(Number);
    const months: string[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(anchorY, anchorM - 1 - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }

    const shortMonth = (ym: string) => {
      const [y, m] = ym.split('-').map(Number);
      const names = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      return `${names[(m - 1) % 12]} ${String(y).slice(2)}`;
    };

    const series = months.map((ym) => {
      const mRes = scopeRes.filter((r) => r.date.startsWith(ym) && r.status !== 'batal');
      const doneRes = mRes.filter((r) => r.status === 'selesai').length;
      const manualCnt = scopeManual.filter((m) => m.date.startsWith(ym)).length;
      const totalBooked = mRes.length + manualCnt;
      const totalDone = doneRes + manualCnt;
      const achievePct = totalBooked > 0 ? Math.round((totalDone / totalBooked) * 100) : 0;
      const estRevenue = mRes
        .filter((r) => r.status === 'selesai')
        .reduce((s, r) => s + r.price, 0);
      return { ym, label: shortMonth(ym), totalBooked, totalDone, achievePct, estRevenue };
    });

    const rawMax = Math.max(1, ...series.map((s) => Math.max(s.totalBooked, s.totalDone)));
    const maxVal = Math.max(10, Math.ceil(rawMax / 5) * 5);
    const peakBooked = Math.max(0, ...series.map((s) => s.totalBooked));
    const peakYm = peakBooked > 0 ? series.find((s) => s.totalBooked === peakBooked)?.ym || null : null;

    // Category breakdown for selected kpiPeriod
    const catRes = scopeRes.filter(
      (r) =>
        r.status !== 'batal' &&
        (kpiPeriod === 'all' || r.date.startsWith(kpiPeriod)),
    );
    const catCounts = db.serviceCategories
      .filter((c) => c.isActive)
      .map((c) => {
        const svcIds = new Set(
          db.services.filter((s) => s.categoryId === c.id).map((s) => s.id),
        );
        const total = catRes.filter((r) => svcIds.has(r.serviceId)).length;
        const doneRows = catRes.filter(
          (r) => svcIds.has(r.serviceId) && r.status === 'selesai',
        );
        const done = doneRows.length;
        const revenue = doneRows.reduce((s, r) => s + r.price, 0);
        return {
          id: c.id,
          name: c.name,
          total,
          done,
          revenue,
          pct: total > 0 ? Math.round((done / total) * 100) : 0,
        };
      });
    const maxCatTotal = Math.max(1, ...catCounts.map((c) => c.total));

    const totalAllBooked = series.reduce((s, x) => s + x.totalBooked, 0);
    const totalAllDone = series.reduce((s, x) => s + x.totalDone, 0);
    const overallPct =
      totalAllBooked > 0 ? Math.round((totalAllDone / totalAllBooked) * 100) : 0;

    return { series, maxVal, peakYm, catCounts, maxCatTotal, totalAllBooked, totalAllDone, overallPct };
  }, [db, branchFilter, kpiPeriod]);

  // --- Shared KPI & Team Matrix Metrics ---
  const { rows: kpiRows, weights: kpiWeights } = useMemo(
    () => computeTeamKpiRows(db, kpiPeriod, branchFilter),
    [db, kpiPeriod, branchFilter],
  );

  const kpiSummary = useMemo(() => {
    const count = kpiRows.length || 1;
    const avgScore = kpiRows.length
      ? Math.round(kpiRows.reduce((s, r) => s + r.finalScore, 0) / count)
      : 0;
    const avgLayanan = kpiRows.length
      ? Math.round(kpiRows.reduce((s, r) => s + r.layananScore, 0) / count)
      : 0;
    const avgWaktu = kpiRows.length
      ? Math.round(kpiRows.reduce((s, r) => s + r.waktuScore, 0) / count)
      : 0;
    const avgTask = kpiRows.length
      ? Math.round(kpiRows.reduce((s, r) => s + r.taskScore, 0) / count)
      : 0;
    const avgHadir = kpiRows.length
      ? Math.round(kpiRows.reduce((s, r) => s + r.hadirScore, 0) / count)
      : 0;

    const topCount = kpiRows.filter((r) => r.grade === 'Sangat baik').length;
    const goodCount = kpiRows.filter((r) => r.grade === 'Baik').length;
    const coachCount = kpiRows.filter((r) => r.grade === 'Perlu bimbingan').length;

    const totalTasks = kpiRows.reduce((s, r) => s + r.taskTotal, 0);
    const doneTasks = kpiRows.reduce((s, r) => s + r.taskDone, 0);
    const taskPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
    const totalServices = kpiRows.reduce((s, r) => s + r.totalServices, 0);

    const indicatorBars = [
      { key: 'layanan', label: 'Kualitas & volume layanan', weight: kpiWeights.layananPct, avg: avgLayanan },
      { key: 'waktu', label: 'Ketepatan waktu & durasi', weight: kpiWeights.waktuPct, avg: avgWaktu },
      { key: 'task', label: 'Penyelesaian & mutu tugas', weight: kpiWeights.taskPct, avg: avgTask },
      { key: 'hadir', label: 'Kedisiplinan & kehadiran', weight: kpiWeights.hadirPct, avg: avgHadir },
    ];

    const byBranch = activeBranches.map((b) => {
      const bRows = computeTeamKpiRows(db, kpiPeriod, b.id).rows;
      const bAvg = bRows.length
        ? Math.round(bRows.reduce((s, r) => s + r.finalScore, 0) / bRows.length)
        : 0;
      const bTasks = bRows.reduce((s, r) => s + r.taskTotal, 0);
      const bDone = bRows.reduce((s, r) => s + r.taskDone, 0);
      return {
        id: b.id,
        name: b.name,
        members: bRows.length,
        avg: bAvg,
        taskPct: bTasks > 0 ? Math.round((bDone / bTasks) * 100) : 0,
      };
    });

    const deptMap = new Map<string, { name: string; scores: number[]; count: number }>();
    kpiRows.forEach((r) => {
      const entry = deptMap.get(r.emp.departmentId) || {
        name: r.departmentName,
        scores: [],
        count: 0,
      };
      entry.scores.push(r.finalScore);
      entry.count += 1;
      deptMap.set(r.emp.departmentId, entry);
    });
    const byDept = [...deptMap.values()].map((d) => ({
      name: d.name,
      count: d.count,
      avg: Math.round(d.scores.reduce((a, b) => a + b, 0) / (d.scores.length || 1)),
    }));

    const sortedTop = [...kpiRows].sort((a, b) => b.finalScore - a.finalScore);

    return {
      avgScore,
      topCount,
      goodCount,
      coachCount,
      totalTasks,
      doneTasks,
      taskPct,
      totalServices,
      indicatorBars,
      byBranch,
      byDept,
      sortedTop,
    };
  }, [kpiRows, kpiWeights, activeBranches, db, kpiPeriod]);

  const filteredMatrixRows = useMemo(() => {
    const q = kpiSearch.trim().toLowerCase();
    const list = kpiRows.filter((r) => {
      if (gradeFilter !== 'all' && r.grade !== gradeFilter) return false;
      if (
        q &&
        !`${r.emp.name} ${r.positionName} ${r.branchName} ${r.departmentName}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortMode === 'score_asc') return a.finalScore - b.finalScore;
      if (sortMode === 'services_desc') return b.totalServices - a.totalServices;
      if (sortMode === 'name_asc') return a.emp.name.localeCompare(b.emp.name);
      return b.finalScore - a.finalScore;
    });
  }, [kpiRows, kpiSearch, gradeFilter, sortMode]);

  // --- Branch comparison combining Reservation + KPI ---
  const branchComparison = useMemo(() => {
    return activeBranches.map((b) => {
      const res = db.reservations.filter((r) => r.branchId === b.id && r.date === dateFilter);
      const selesaiRes = res.filter((r) => r.status === 'selesai');
      const avgDur = selesaiRes.length
        ? Math.round(
            selesaiRes.reduce(
              (acc, r) =>
                acc +
                (r.actualEndMin && r.actualStartMin
                  ? r.actualEndMin - r.actualStartMin
                  : r.durationMin),
              0,
            ) / selesaiRes.length,
          )
        : 0;
      const thCount = db.therapists.filter((t) => t.isActive && t.branchId === b.id).length;
      const filledMin = res
        .filter((r) => r.status === 'selesai' || r.status === 'dilayani')
        .reduce(
          (acc, r) =>
            acc +
            (r.actualEndMin && r.actualStartMin
              ? Math.max(10, r.actualEndMin - r.actualStartMin)
              : r.durationMin),
          0,
        );
      const util = thCount ? Math.min(100, Math.round((filledMin / (thCount * 480)) * 100)) : 0;
      const bKpi = kpiSummary.byBranch.find((x) => x.id === b.id)?.avg ?? 0;
      return {
        id: b.id,
        name: b.name,
        booking: res.length,
        selesai: selesaiRes.length,
        noShow: res.filter((r) => r.status === 'tidak_datang').length,
        util,
        avgDur,
        kpiAvg: bKpi,
      };
    });
  }, [activeBranches, db.reservations, db.therapists, dateFilter, kpiSummary.byBranch]);

  const topServices = useMemo(() => {
    const scopeRes = db.reservations.filter(
      (r) => r.status !== 'batal' && (branchFilter === 'all' || r.branchId === branchFilter),
    );
    const counts = new Map<string, number>();
    scopeRes.forEach((r) => counts.set(r.serviceId, (counts.get(r.serviceId) || 0) + 1));
    const list = [...counts.entries()]
      .map(([serviceId, n]) => ({
        name: db.services.find((s) => s.id === serviceId)?.name || serviceId,
        n,
      }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 5);
    const totalCount = list.reduce((s, x) => s + x.n, 0) || 1;
    const maxN = Math.max(1, list[0]?.n || 1);
    return list.map((item) => ({
      ...item,
      sharePct: Math.round((item.n / totalCount) * 100),
      barPct: Math.round((item.n / maxN) * 100),
    }));
  }, [db.reservations, db.services, branchFilter]);

  const alerts = useMemo(() => {
    const pendingKpi = db.tasks.filter(
      (t) =>
        t.statusId === 'st-review' && (branchFilter === 'all' || t.branchId === branchFilter),
    ).length;
    const overdueTasks = db.tasks.filter(
      (t) =>
        t.dueDate < TODAY_ISO &&
        (t.statusId === 'st-todo' || t.statusId === 'st-prog') &&
        (branchFilter === 'all' || t.branchId === branchFilter),
    ).length;
    const draftJournals = db.journals.filter(
      (j) =>
        j.status === 'draft' && (branchFilter === 'all' || j.branchId === branchFilter),
    ).length;
    return [
      {
        label: 'Antrian',
        title: `${resMetrics.checkin} member menunggu dilayani`,
        detail: 'Siap dipanggil pada papan antrian terapis',
        target: 'reservasi' as ModuleKey,
        tone: 'text-[#8C5300]',
      },
      {
        label: 'KPI',
        title: `${pendingKpi} tugas menunggu penilaian`,
        detail: 'Sudah dikirim tim untuk review skor KPI',
        target: 'kpi' as ModuleKey,
        tone: 'text-[#A81E55]',
      },
      {
        label: 'Tugas',
        title: `${overdueTasks} tugas melewati tenggat`,
        detail: 'Periksa progres Kanban dan tindak lanjut',
        target: 'tugas' as ModuleKey,
        tone: 'text-[#9A1F18]',
      },
      {
        label: 'Akuntansi',
        title: `${draftJournals} jurnal masih berstatus draf`,
        detail: 'Posting seluruh jurnal sebelum tutup buku periode',
        target: 'akuntansi' as ModuleKey,
        tone: 'text-[#1B4B91]',
      },
    ];
  }, [db.journals, db.tasks, branchFilter, resMetrics.checkin]);

  const branchLabel =
    branchFilter === 'all'
      ? 'Semua cabang'
      : `Cabang ${db.branches.find((b) => b.id === branchFilter)?.name || ''}`;
  const periodLabel = formatPeriodLabel(kpiPeriod);

  return (
    <div className="space-y-6">
      {/* Header & Clean Global Toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#221A1F]">
            Dashboard manajemen
          </h1>
          <p className="mt-1 text-xs text-[#6B5F66]">
            {branchLabel} · Jadwal {formatDateID(dateFilter)} · Periode KPI {periodLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-[#E4DEE1] bg-white p-1">
            <button
              type="button"
              onClick={() => setBranchFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                branchFilter === 'all'
                  ? 'bg-[#3A1230] text-white'
                  : 'text-[#4F4349] hover:bg-[#F5F1F3]'
              }`}
            >
              Semua
            </button>
            {activeBranches.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBranchFilter(b.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  branchFilter === b.id
                    ? 'bg-[#3A1230] text-white'
                    : 'text-[#4F4349] hover:bg-[#F5F1F3]'
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>
          <input
            type="date"
            aria-label="Tanggal reservasi"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-medium text-[#221A1F] focus:border-[#A81E55] focus:outline-none"
          />
          <select
            aria-label="Periode KPI"
            value={kpiPeriod}
            onChange={(e) => setKpiPeriod(e.target.value)}
            className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-medium text-[#221A1F] focus:border-[#A81E55] focus:outline-none"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                KPI {opt.shortLabel}
              </option>
            ))}
            <option value="all">Semua periode</option>
          </select>
        </div>
      </div>

      {/* Focused Mode Switcher (prevents visual overload) */}
      <div className="flex flex-wrap items-center gap-6 border-b border-[#E4DEE1]">
        {(
          [
            ['ringkasan', 'Ringkasan utama'],
            ['reservasi', 'Reservasi & antrian'],
            ['kpi', 'Performa & matrix KPI tim'],
          ] as [DashTab, string][]
        ).map(([key, label]) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`relative pb-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active ? 'text-[#221A1F]' : 'text-[#7D7178] hover:text-[#221A1F]'
              }`}
            >
              {label}
              {active && (
                <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-[#A81E55]" />
              )}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: RINGKASAN UTAMA ==================== */}
      {activeTab === 'ringkasan' && (
        <div className="space-y-6">
          {/* 4 Calm Primary KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-[#E4DEE1] bg-white p-5">
              <div className="text-xs font-medium text-[#6B5F66]">Reservasi tanggal ini</div>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="font-mono text-3xl font-semibold tabular-nums text-[#221A1F]">
                  {resMetrics.total}
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-[#0B574A]">
                  {resMetrics.selesaiPct}% selesai
                </span>
              </div>
              <div className="mt-2 text-xs text-[#6B5F66]">
                {resMetrics.selesai} selesai · {resMetrics.checkin} menunggu · {resMetrics.dilayani} dilayani
              </div>
            </div>

            <div className="rounded-xl border border-[#E4DEE1] bg-white p-5">
              <div className="text-xs font-medium text-[#6B5F66]">Utilisasi terapis</div>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="font-mono text-3xl font-semibold tabular-nums text-[#221A1F]">
                  {resMetrics.util}%
                </span>
                <span className="text-xs text-[#6B5F66]">jam shift terisi</span>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                <div
                  className="h-full rounded-full bg-[#A81E55] transition-all"
                  style={{ width: `${resMetrics.util}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#E4DEE1] bg-white p-5">
              <div className="text-xs font-medium text-[#6B5F66]">Rata-rata KPI tim</div>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="font-mono text-3xl font-semibold tabular-nums text-[#221A1F]">
                  {kpiSummary.avgScore}%
                </span>
                <span
                  className={`text-xs font-semibold ${gradeTextClass(
                    kpiSummary.avgScore >= 90
                      ? 'Sangat baik'
                      : kpiSummary.avgScore >= 80
                        ? 'Baik'
                        : 'Perlu bimbingan',
                  )}`}
                >
                  {kpiSummary.topCount} sangat baik
                </span>
              </div>
              <div className="mt-2 text-xs text-[#6B5F66]">
                Tugas Kanban {kpiSummary.taskPct}% selesai ({kpiSummary.doneTasks}/{kpiSummary.totalTasks})
              </div>
            </div>

            <div className="rounded-xl border border-[#E4DEE1] bg-white p-5">
              <div className="text-xs font-medium text-[#6B5F66]">Pendapatan jurnal</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#221A1F]">
                {formatIDR(resMetrics.revenue)}
              </div>
              <div className="mt-3 text-xs text-[#6B5F66]">
                {resMetrics.draftCount > 0
                  ? `${resMetrics.draftCount} draf jurnal menunggu posting`
                  : 'Seluruh jurnal tanggal ini diposting'}
              </div>
            </div>
          </div>

          {/* GRAFIK 1 (PALING ATAS): MONITOR PENCAPAIAN LAYANAN PER BULAN */}
          <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F2EEF0] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#221A1F]">
                  Monitor pencapaian layanan (6 bulan berjalan)
                </h2>
                <p className="mt-0.5 text-xs text-[#6B5F66]">
                  Perbandingan jadwal masuk vs layanan selesai · klik bulan untuk melihat detail kategori &amp; KPI
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-[#6B5F66]">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#E6DCE1]" />
                  Terjadwal
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-[#221A1F]">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#3A1230]" />
                  Selesai
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#A81E55]">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#A81E55]" />
                  Bulan aktif
                </span>
              </div>
            </div>

            {(() => {
              const focusMonth =
                monthlyServiceData.series.find((s) => s.ym === hoveredMonth) ||
                monthlyServiceData.series.find((s) => s.ym === kpiPeriod) ||
                monthlyServiceData.series[monthlyServiceData.series.length - 1];
              const catPalette = [
                { solid: '#A81E55', track: '#F4E5EC' },
                { solid: '#3A1230', track: '#EAE1E6' },
                { solid: '#7A5468', track: '#EEE8EB' },
                { solid: '#B28A9E', track: '#F2ECEF' },
              ];
              return (
                <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Clean Paired Enterprise Columns */}
                  <div className="lg:col-span-7">
                    {/* Single Quiet Executive Summary Strip */}
                    {focusMonth && (
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F0E9EC] bg-[#FAF8F9] px-3.5 py-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#221A1F]">{focusMonth.label}</span>
                          {focusMonth.ym === monthlyServiceData.peakYm && (
                            <span className="text-[11px] font-medium text-[#A81E55]">
                              · Volume tertinggi
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[11px] tabular-nums">
                          <span className="text-[#6B5F66]">
                            Masuk <strong className="text-[#221A1F]">{focusMonth.totalBooked}</strong>
                          </span>
                          <span className="text-[#6B5F66]">
                            Selesai <strong className="text-[#221A1F]">{focusMonth.totalDone}</strong>
                          </span>
                          <span
                            className={`font-bold ${
                              focusMonth.achievePct >= 85 ? 'text-[#0B574A]' : 'text-[#A81E55]'
                            }`}
                          >
                            {focusMonth.achievePct}% tercapai
                          </span>
                          <span className="text-[#6B5F66]">
                            Omzet <strong className="text-[#221A1F]">{formatIDR(focusMonth.estRevenue)}</strong>
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2">
                      {/* Clean Y-axis ticks */}
                      <div className="flex h-52 w-7 flex-col justify-between text-right font-mono text-[10px] tabular-nums text-[#8A7D84]">
                        <span>{monthlyServiceData.maxVal}</span>
                        <span>{Math.round(monthlyServiceData.maxVal * 0.5)}</span>
                        <span>0</span>
                      </div>

                      <div className="relative flex-1">
                        {/* Subtle Horizontal Gridlines */}
                        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                          <div className="w-full border-b border-dashed border-[#EFE9EC]" />
                          <div className="w-full border-b border-dashed border-[#EFE9EC]" />
                          <div className="w-full border-b border-[#CFC6CB]" />
                        </div>

                        {/* Bar columns */}
                        <div className="relative flex h-52 items-end gap-3 px-1 sm:gap-5">
                          {monthlyServiceData.series.map((m) => {
                            const bookedH = m.totalBooked
                              ? Math.max(8, Math.round((m.totalBooked / monthlyServiceData.maxVal) * 90))
                              : 2;
                            const doneH = m.totalDone
                              ? Math.max(8, Math.round((m.totalDone / monthlyServiceData.maxVal) * 90))
                              : 2;
                            const isSelectedMonth = m.ym === kpiPeriod;

                            return (
                              <button
                                key={m.ym}
                                type="button"
                                onMouseEnter={() => setHoveredMonth(m.ym)}
                                onMouseLeave={() => setHoveredMonth(null)}
                                onClick={() => setKpiPeriod(m.ym)}
                                className={`group relative flex h-full flex-1 flex-col items-center justify-end rounded-t-md px-1 transition-colors ${
                                  isSelectedMonth
                                    ? 'bg-[#A81E55]/[0.04]'
                                    : 'hover:bg-[#3A1230]/[0.025]'
                                }`}
                                title={`${m.label}: ${m.totalDone} dari ${m.totalBooked} selesai (${m.achievePct}%)`}
                              >
                                <div className="flex h-full w-full max-w-[68px] items-end justify-center gap-1.5">
                                  <div
                                    className="w-1/2 rounded-t-sm transition-opacity group-hover:opacity-90"
                                    style={{
                                      height: `${bookedH}%`,
                                      backgroundColor: isSelectedMonth ? '#E2C9D6' : '#EAE0E5',
                                    }}
                                  />
                                  <div
                                    className="relative w-1/2 rounded-t-sm transition-opacity group-hover:opacity-90"
                                    style={{
                                      height: `${doneH}%`,
                                      backgroundColor:
                                        m.totalDone === 0
                                          ? '#F2EEF0'
                                          : isSelectedMonth
                                            ? '#A81E55'
                                            : '#3A1230',
                                    }}
                                  >
                                    {m.totalDone > 0 && (
                                      <span
                                        className={`absolute -top-4 left-1/2 -translate-x-1/2 font-mono text-[10px] font-semibold tabular-nums ${
                                          isSelectedMonth ? 'text-[#A81E55]' : 'text-[#4A3F45]'
                                        }`}
                                      >
                                        {m.totalDone}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* X-axis Month Labels + Calm % Realisasi */}
                    <div className="mt-2.5 flex gap-3 pl-9 pr-1 sm:gap-5">
                      {monthlyServiceData.series.map((m) => (
                        <button
                          key={`lbl-${m.ym}`}
                          type="button"
                          onClick={() => setKpiPeriod(m.ym)}
                          className="flex-1 text-center"
                        >
                          <div
                            className={`text-xs ${
                              m.ym === kpiPeriod
                                ? 'font-bold text-[#A81E55]'
                                : 'font-medium text-[#5C4F56]'
                            }`}
                          >
                            {m.label}
                          </div>
                          <div
                            className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                              m.totalBooked === 0
                                ? 'text-[#A69AA0]'
                                : m.achievePct >= 85
                                  ? 'font-semibold text-[#0B574A]'
                                  : m.achievePct >= 70
                                    ? 'text-[#6B5F66]'
                                    : 'font-semibold text-[#8C5300]'
                            }`}
                          >
                            {m.totalBooked > 0 ? `${m.achievePct}%` : '-'}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Right Column: Category Share & Completion */}
                  <div className="flex flex-col justify-between lg:col-span-5 lg:border-l lg:border-[#F2EEF0] lg:pl-6">
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-xs font-bold text-[#221A1F]">
                          Pencapaian per kategori ({periodLabel})
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('reservasi')}
                          className="text-[11px] font-semibold text-[#A81E55] hover:underline whitespace-nowrap"
                        >
                          Lihat rincian
                        </button>
                      </div>
                      <div className="mt-4 space-y-4">
                        {monthlyServiceData.catCounts.map((c, idx) => {
                          const pal = catPalette[idx % catPalette.length];
                          const shareWidth = c.total
                            ? Math.max(8, Math.round((c.total / monthlyServiceData.maxCatTotal) * 100))
                            : 0;
                          const doneWidth = c.total ? Math.round((c.done / c.total) * 100) : 0;
                          const allCatTotal = Math.max(
                            1,
                            monthlyServiceData.catCounts.reduce((s, x) => s + x.total, 0),
                          );
                          return (
                            <div key={c.id} className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="inline-flex items-center gap-2 font-semibold text-[#221A1F]">
                                  <span
                                    className="h-2.5 w-2.5 rounded-xs"
                                    style={{ backgroundColor: pal.solid }}
                                  />
                                  {c.name}
                                </span>
                                <span className="font-mono text-[11px] tabular-nums text-[#5C4F56]">
                                  <strong className="text-[#221A1F]">{c.done}</strong>/{c.total} ({c.pct}%)
                                </span>
                              </div>
                              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#F4F0F2]">
                                <div
                                  className="h-full rounded-full"
                                  style={{ width: `${shareWidth}%`, backgroundColor: pal.track }}
                                >
                                  <div
                                    className="h-full rounded-full"
                                    style={{ width: `${doneWidth}%`, backgroundColor: pal.solid }}
                                  />
                                </div>
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-[#7D7178]">
                                <span>Porsi {Math.round((c.total / allCatTotal) * 100)}% dari total</span>
                                <span className="font-mono tabular-nums text-[#5C4F56]">
                                  {formatIDR(c.revenue)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="mt-5 flex items-center justify-between border-t border-[#F2EEF0] pt-3 text-xs">
                      <span className="text-[#6B5F66]">Total 6 bulan berjalan</span>
                      <span className="font-mono font-bold tabular-nums text-[#221A1F]">
                        {monthlyServiceData.overallPct}%{' '}
                        <span className="font-normal text-[#6B5F66]">
                          ({monthlyServiceData.totalAllDone}/{monthlyServiceData.totalAllBooked})
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>

          {/* GRAFIK 2 (KEDUA): GRAFIK KPI PERFORMA TIM */}
          <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F2EEF0] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#221A1F]">
                  Grafik performa &amp; capaian KPI tim
                </h2>
                <p className="mt-0.5 text-xs text-[#6B5F66]">
                  Rata-rata 4 indikator berbobot &amp; skor tiap anggota terhadap target 85% · {periodLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('kpi')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#A81E55] hover:underline whitespace-nowrap shrink-0"
              >
                Buka matrix KPI lengkap
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Calm 2-State Indicator Bars (On Track vs Below Target) */}
              <div className="space-y-4 lg:col-span-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#221A1F]">Rata-rata per indikator (%)</span>
                  <span className="font-mono text-[11px] text-[#7D7178]">Garis target 85%</span>
                </div>
                {kpiSummary.indicatorBars.map((ind) => {
                  const met = ind.avg >= 85;
                  return (
                    <div key={ind.key} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#3A3035]">
                          {ind.label}{' '}
                          <span className="font-normal text-[#7D7178]">({ind.weight}%)</span>
                        </span>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            met ? 'text-[#0B574A]' : 'text-[#8C5300]'
                          }`}
                        >
                          {ind.avg}%
                        </span>
                      </div>
                      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#F1ECEE]">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${ind.avg}%`,
                            backgroundColor: met ? '#0B574A' : '#3A1230',
                          }}
                        />
                        <div
                          className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#221A1F]/45"
                          style={{ left: '85%' }}
                          title="Target 85%"
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[#F2EEF0] pt-3 font-mono text-[11px] tabular-nums">
                  <span className="font-semibold text-[#0B574A]">
                    {kpiSummary.topCount} sangat baik (≥90%)
                  </span>
                  <span className="text-[#5C4F56]">
                    {kpiSummary.goodCount} baik (80–89%)
                  </span>
                  <span className="font-semibold text-[#8C5300]">
                    {kpiSummary.coachCount} bimbingan (&lt;80%)
                  </span>
                </div>
              </div>

              {/* Clean Enterprise Team KPI Column Chart */}
              <div className="lg:col-span-7 lg:border-l lg:border-[#F2EEF0] lg:pl-6">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#221A1F]">Skor KPI per anggota tim (%)</span>
                  <span className="font-mono text-[11px] tabular-nums text-[#6B5F66]">
                    Rata-rata tim: <strong className="text-[#221A1F]">{kpiSummary.avgScore}%</strong>
                  </span>
                </div>
                {kpiSummary.sortedTop.length === 0 ? (
                  <p className="mt-6 text-xs text-[#6B5F66]">
                    Belum ada karyawan aktif pada cabang ini.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <div className="min-w-[460px]">
                      <div className="relative flex h-44 items-end gap-2.5 border-b border-[#CFC6CB]">
                        <div
                          className="pointer-events-none absolute right-0 left-0 border-t border-dashed border-[#EFE9EC]"
                          style={{ bottom: '50%' }}
                        />
                        <div
                          className="pointer-events-none absolute right-0 left-0 z-10 border-t border-dashed border-[#A81E55]/50"
                          style={{ bottom: '85%' }}
                        >
                          <span className="absolute -top-3.5 right-0 font-mono text-[9px] font-semibold text-[#A81E55]">
                            Target 85
                          </span>
                        </div>
                        {kpiSummary.sortedTop.map((r) => {
                          const barColor =
                            r.finalScore >= 90
                              ? '#0B574A'
                              : r.finalScore >= 80
                                ? '#5B3850'
                                : '#C87A00';
                          return (
                            <button
                              key={r.emp.id}
                              type="button"
                              onClick={() => setActiveTab('kpi')}
                              className="group relative flex h-full flex-1 flex-col items-center justify-end gap-1"
                              title={`${r.emp.name} (${r.branchName}): ${r.finalScore}% — ${r.grade}`}
                            >
                              <span className="font-mono text-[10px] font-semibold tabular-nums text-[#4A3F45] group-hover:text-[#A81E55]">
                                {r.finalScore}
                              </span>
                              <div className="flex w-full max-w-[32px] flex-1 items-end">
                                <div
                                  className="w-full rounded-t-sm transition-opacity group-hover:opacity-80"
                                  style={{
                                    height: `${Math.max(12, r.finalScore)}%`,
                                    backgroundColor: barColor,
                                  }}
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <div className="mt-2 flex gap-2.5">
                        {kpiSummary.sortedTop.map((r) => (
                          <div
                            key={r.emp.id}
                            className="flex-1 truncate text-center text-[10px] font-medium text-[#5C4F56]"
                          >
                            {r.emp.name}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* GRAFIK 3 (KETIGA): GRAFIK KEPADATAN RESERVASI PER JAM + TINDAK LANJUT */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-[#E4DEE1] bg-white p-5 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#221A1F]">
                    Grafik kepadatan reservasi per jam
                  </h2>
                  <p className="text-xs text-[#6B5F66]">
                    Distribusi jadwal layanan pukul 09.00 - 17.00 · {formatDateID(dateFilter)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('reservasi')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#A81E55] hover:underline whitespace-nowrap shrink-0"
                >
                  Detail reservasi
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {(() => {
                const avgHour =
                  resMetrics.hours.reduce((s, x) => s + x.count, 0) /
                  Math.max(1, resMetrics.hours.length);
                const avgLineBottom = Math.round((avgHour / resMetrics.maxHour) * 90);

                return (
                  <>
                    <div className="relative mt-6 h-44">
                      <div
                        className="pointer-events-none absolute right-0 left-0 border-t border-dashed border-[#EFE9EC]"
                        style={{ bottom: '50%' }}
                      />
                      {avgHour > 0 && (
                        <div
                          className="pointer-events-none absolute right-0 left-0 z-10 border-t border-dashed border-[#3A1230]/40"
                          style={{ bottom: `${avgLineBottom}%` }}
                        >
                          <span className="absolute -top-3.5 right-0 font-mono text-[9px] font-medium text-[#5C4F56]">
                            Rata-rata {avgHour.toFixed(1)}/jam
                          </span>
                        </div>
                      )}

                      <div className="relative flex h-full items-end gap-3 border-b border-[#CFC6CB]">
                        {resMetrics.hours.map((h) => {
                          const ratio = h.count / resMetrics.maxHour;
                          const heightPct =
                            h.count > 0 ? Math.max(12, Math.round(ratio * 90)) : 3;
                          const isPeak = h.count > 0 && h.count === resMetrics.maxHour;
                          const barColor =
                            h.count === 0
                              ? '#EFEBED'
                              : isPeak
                                ? '#3A1230'
                                : ratio >= 0.6
                                  ? '#A81E55'
                                  : '#D8B9C7';
                          return (
                            <div
                              key={h.hour}
                              className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                              title={`Pukul ${h.hour}.00: ${h.count} reservasi`}
                            >
                              <span
                                className={`font-mono text-[11px] tabular-nums ${
                                  isPeak ? 'font-bold text-[#3A1230]' : 'text-[#5C4F56]'
                                }`}
                              >
                                {h.count}
                              </span>
                              <div className="flex w-full max-w-[44px] flex-1 items-end">
                                <div
                                  className="w-full rounded-t-sm transition-opacity group-hover:opacity-85"
                                  style={{ height: `${heightPct}%`, backgroundColor: barColor }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="mt-2 flex gap-3">
                      {resMetrics.hours.map((h) => {
                        const isPeak = h.count > 0 && h.count === resMetrics.maxHour;
                        return (
                          <div
                            key={h.hour}
                            className={`flex-1 text-center font-mono text-[11px] tabular-nums ${
                              isPeak ? 'font-bold text-[#3A1230]' : 'text-[#6B5F66]'
                            }`}
                          >
                            {h.hour}.00
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}

              {/* Compact Status Proportion Bar */}
              <div className="mt-5 space-y-2 border-t border-[#F2EEF0] pt-4">
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                  {resMetrics.statusBreakdown
                    .filter((s) => s.count > 0)
                    .map((s) => (
                      <div
                        key={s.key}
                        style={{
                          width: `${(s.count / (resMetrics.total || 1)) * 100}%`,
                          backgroundColor: RES_STATUS_STYLE[s.key].bar,
                        }}
                        title={`${RES_STATUS_STYLE[s.key].label}: ${s.count}`}
                      />
                    ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#5C4F56]">
                  {resMetrics.statusBreakdown.map((s) => (
                    <span key={s.key} className="font-mono tabular-nums">
                      <span
                        className="font-sans font-semibold"
                        style={{ color: RES_STATUS_STYLE[s.key].text }}
                      >
                        {RES_STATUS_STYLE[s.key].label}
                      </span>{' '}
                      {s.count} ({s.pct}%)
                    </span>
                  ))}
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
              <h2 className="text-sm font-bold text-[#221A1F]">Perlu ditindaklanjuti</h2>
              <div className="mt-3 divide-y divide-[#EFEBED]">
                {alerts.map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    onClick={() => onNavigate(a.target)}
                    className="flex w-full items-start justify-between gap-3 py-3 text-left transition-colors hover:bg-[#FAF8F9]"
                  >
                    <div className="min-w-0">
                      <div className={`text-xs font-semibold ${a.tone}`}>{a.label}</div>
                      <div className="mt-0.5 text-sm font-semibold text-[#221A1F]">{a.title}</div>
                      <div className="mt-0.5 text-xs text-[#6B5F66]">{a.detail}</div>
                    </div>
                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[#8F8289]" />
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Perbandingan Antar Cabang */}
          <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
            <h2 className="text-sm font-bold text-[#221A1F]">Perbandingan antar cabang</h2>
            <p className="text-xs text-[#6B5F66]">
              Ringkasan operasional reservasi &amp; skor KPI per cabang
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#CFC6CB] text-[#6B5F66]">
                    <th className="py-2 pr-3 font-semibold">Cabang</th>
                    <th className="py-2 px-3 text-right font-semibold">Booking</th>
                    <th className="py-2 px-3 text-right font-semibold">Selesai</th>
                    <th className="py-2 px-3 text-right font-semibold">Tidak datang</th>
                    <th className="py-2 px-3 text-right font-semibold">Utilisasi</th>
                    <th className="py-2 px-3 text-right font-semibold">Rata-rata durasi</th>
                    <th className="py-2 pl-3 text-right font-semibold">KPI tim</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEBED] font-mono tabular-nums">
                  {branchComparison.map((row) => (
                    <tr key={row.id} className="hover:bg-[#FAF8F9]">
                      <td className="py-3 pr-3 font-sans text-sm font-semibold text-[#221A1F]">
                        {row.name}
                      </td>
                      <td className="py-3 px-3 text-right">{row.booking}</td>
                      <td className="py-3 px-3 text-right text-[#0B574A]">{row.selesai}</td>
                      <td className="py-3 px-3 text-right text-[#9A1F18]">{row.noShow}</td>
                      <td className="py-3 px-3 text-right">{row.util}%</td>
                      <td className="py-3 px-3 text-right">
                        {row.avgDur ? `${row.avgDur} mnt` : '-'}
                      </td>
                      <td className="py-3 pl-3 text-right font-bold text-[#221A1F]">
                        {row.kpiAvg}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 2: RESERVASI & ANTRIAN ==================== */}
      {activeTab === 'reservasi' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            {[
              { label: 'Total booking', value: String(resMetrics.total), sub: 'Semua status', tone: 'text-[#221A1F]' },
              { label: 'Check-in menunggu', value: String(resMetrics.checkin), sub: 'Siap dipanggil', tone: 'text-[#8C5300]' },
              { label: 'Sedang dilayani', value: String(resMetrics.dilayani), sub: 'Terapis aktif', tone: 'text-[#A81E55]' },
              { label: 'Selesai', value: `${resMetrics.selesaiPct}%`, sub: `${resMetrics.selesai} pelanggan`, tone: 'text-[#0B574A]' },
              { label: 'Batal / no-show', value: `${resMetrics.noShowPct}%`, sub: `${resMetrics.noShow + resMetrics.batal} reservasi`, tone: 'text-[#9A1F18]' },
            ].map((card) => (
              <div key={card.label} className="rounded-xl border border-[#E4DEE1] bg-white p-4">
                <div className="text-xs font-medium text-[#6B5F66]">{card.label}</div>
                <div className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${card.tone}`}>
                  {card.value}
                </div>
                <div className="mt-1 text-xs text-[#7D7178]">{card.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-[#E4DEE1] bg-white p-5 lg:col-span-2">
              <h2 className="text-sm font-bold text-[#221A1F]">Perbandingan operasional cabang</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#CFC6CB] text-[#6B5F66]">
                      <th className="py-2 pr-4 font-semibold">Cabang</th>
                      <th className="py-2 px-3 text-right font-semibold">Booking</th>
                      <th className="py-2 px-3 text-right font-semibold">Selesai</th>
                      <th className="py-2 px-3 text-right font-semibold">Tidak datang</th>
                      <th className="py-2 px-3 text-right font-semibold">Utilisasi</th>
                      <th className="py-2 pl-3 text-right font-semibold">Rata-rata durasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEBED] font-mono tabular-nums">
                    {branchComparison.map((row) => (
                      <tr key={row.id} className="hover:bg-[#FAF8F9]">
                        <td className="py-2.5 pr-4 font-sans text-sm font-semibold text-[#221A1F]">
                          {row.name}
                        </td>
                        <td className="py-2.5 px-3 text-right">{row.booking}</td>
                        <td className="py-2.5 px-3 text-right text-[#0B574A]">{row.selesai}</td>
                        <td className="py-2.5 px-3 text-right text-[#9A1F18]">{row.noShow}</td>
                        <td className="py-2.5 px-3 text-right">{row.util}%</td>
                        <td className="py-2.5 pl-3 text-right">
                          {row.avgDur ? `${row.avgDur} mnt` : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-6 border-t border-[#F2EEF0] pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#221A1F]">
                    Proporsi status reservasi ({formatDateID(dateFilter)})
                  </h3>
                </div>
                <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                  {resMetrics.statusBreakdown
                    .filter((s) => s.count > 0)
                    .map((s) => (
                      <div
                        key={s.key}
                        style={{
                          width: `${(s.count / (resMetrics.total || 1)) * 100}%`,
                          backgroundColor: RES_STATUS_STYLE[s.key].bar,
                        }}
                      />
                    ))}
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                  {resMetrics.statusBreakdown.map((s) => (
                    <div key={s.key} className="flex items-center justify-between gap-2">
                      <span
                        className="font-semibold"
                        style={{ color: RES_STATUS_STYLE[s.key].text }}
                      >
                        {RES_STATUS_STYLE[s.key].label}
                      </span>
                      <span className="font-mono tabular-nums text-[#4A3F45]">
                        {s.count} ({s.pct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
              <h2 className="text-sm font-bold text-[#221A1F]">Layanan paling diminati</h2>
              <p className="text-xs text-[#6B5F66]">Porsi dari seluruh riwayat reservasi aktif</p>
              <div className="mt-4 space-y-3.5">
                {topServices.length === 0 ? (
                  <p className="text-xs text-[#6B5F66]">Belum ada data reservasi untuk cabang ini.</p>
                ) : (
                  topServices.map((s) => (
                    <div key={s.name}>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-[#221A1F]">{s.name}</span>
                        <span className="shrink-0 font-mono tabular-nums text-[#6B5F66]">
                          {s.n} ({s.sharePct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                        <div
                          className="h-full rounded-full bg-[#A81E55]"
                          style={{ width: `${s.barPct}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#221A1F]">
                  Daftar jadwal &amp; antrian ({resMetrics.sortedDayList.length})
                </h2>
                <p className="text-xs text-[#6B5F66]">
                  Diurutkan berdasarkan jam kedatangan untuk {formatDateID(dateFilter)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reservasi')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#A81E55] px-3.5 text-xs font-semibold text-white hover:bg-[#8C1746] whitespace-nowrap shrink-0"
              >
                Kelola papan antrian
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#CFC6CB] text-[#6B5F66]">
                    <th className="py-2 pr-3 font-semibold">Antrian</th>
                    <th className="py-2 px-3 font-semibold">Jam</th>
                    <th className="py-2 px-3 font-semibold">Pelanggan</th>
                    <th className="py-2 px-3 font-semibold">Layanan</th>
                    <th className="py-2 px-3 font-semibold">Terapis</th>
                    <th className="py-2 px-3 font-semibold">Status</th>
                    <th className="py-2 pl-3 text-right font-semibold">Biaya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEBED]">
                  {resMetrics.sortedDayList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#6B5F66]">
                        Tidak ada reservasi pada tanggal dan cabang terpilih.
                      </td>
                    </tr>
                  ) : (
                    resMetrics.sortedDayList.slice(0, 12).map((r) => (
                      <tr key={r.id} className="hover:bg-[#FAF8F9]">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-[#221A1F]">
                          {r.queueCode}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[#4A3F45]">
                          {formatMinToTime(r.scheduledMin)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-semibold text-[#221A1F]">{r.customerName}</span>
                          <span className="text-[#7D7178]"> · {r.tierLabel}</span>
                        </td>
                        <td className="py-2.5 px-3 text-[#4A3F45]">
                          {db.services.find((s) => s.id === r.serviceId)?.name || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-[#4A3F45]">
                          {r.therapistId
                            ? db.therapists.find((t) => t.id === r.therapistId)?.name || '-'
                            : 'Tercepat tersedia'}
                        </td>
                        <td
                          className="py-2.5 px-3 font-semibold whitespace-nowrap"
                          style={{ color: RES_STATUS_STYLE[r.status].text }}
                        >
                          {RES_STATUS_STYLE[r.status].label}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[#221A1F]">
                          {formatIDR(r.price)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 3: PERFORMA & MATRIX KPI TIM ==================== */}
      {activeTab === 'kpi' && (
        <div className="space-y-6">
          {/* KPI Executive Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-[#E4DEE1] bg-white p-5">
              <div className="text-xs font-medium text-[#6B5F66]">Rata-rata skor KPI tim</div>
              <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#221A1F]">
                {kpiSummary.avgScore}%
              </div>
              <div className="mt-2 text-xs text-[#6B5F66]">
                {kpiRows.length} anggota aktif · {periodLabel}
              </div>
            </div>

            <div className="rounded-xl border border-[#E4DEE1] bg-white p-5">
              <div className="text-xs font-medium text-[#6B5F66]">Penyelesaian tugas Kanban</div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-semibold tabular-nums text-[#221A1F]">
                  {kpiSummary.taskPct}%
                </span>
                <span className="font-mono text-xs tabular-nums text-[#6B5F66]">
                  {kpiSummary.doneTasks}/{kpiSummary.totalTasks} tugas
                </span>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                <div
                  className="h-full rounded-full bg-[#A81E55]"
                  style={{ width: `${kpiSummary.taskPct}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#E4DEE1] bg-white p-5">
              <div className="text-xs font-medium text-[#6B5F66]">Distribusi predikat tim</div>
              <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                {kpiRows.length > 0 && (
                  <>
                    <div
                      className="bg-[#0B574A]"
                      style={{ width: `${(kpiSummary.topCount / kpiRows.length) * 100}%` }}
                    />
                    <div
                      className="bg-[#1B4B91]"
                      style={{ width: `${(kpiSummary.goodCount / kpiRows.length) * 100}%` }}
                    />
                    <div
                      className="bg-[#C87A00]"
                      style={{ width: `${(kpiSummary.coachCount / kpiRows.length) * 100}%` }}
                    />
                  </>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums">
                <span className="text-[#0B574A] font-semibold">
                  {kpiSummary.topCount} sangat baik
                </span>
                <span className="text-[#1B4B91] font-semibold">
                  {kpiSummary.goodCount} baik
                </span>
                <span className="text-[#8C5300] font-semibold">
                  {kpiSummary.coachCount} bimbingan
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-[#E4DEE1] bg-white p-5">
              <div className="text-xs font-medium text-[#6B5F66]">Total layanan diselesaikan</div>
              <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#221A1F]">
                {kpiSummary.totalServices}
              </div>
              <div className="mt-2 text-xs text-[#6B5F66]">
                Otomatis papan antrian + recap manual
              </div>
            </div>
          </div>

          {/* Indicator Breakdown + Branch/Dept Comparison */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-[#E4DEE1] bg-white p-5 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#221A1F]">
                    Capaian rata-rata per indikator KPI
                  </h2>
                  <p className="text-xs text-[#6B5F66]">
                    Menggunakan bobot aktif dari Master Data Indikator KPI
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('kpi')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#A81E55] hover:underline whitespace-nowrap shrink-0"
                >
                  Nilai &amp; recap KPI
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-5 space-y-4">
                {kpiSummary.indicatorBars.map((ind) => (
                  <div key={ind.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-[#221A1F]">{ind.label}</span>
                        <span className="text-[#7D7178]"> · bobot {ind.weight}%</span>
                      </div>
                      <span
                        className={`font-mono text-sm font-bold tabular-nums ${
                          ind.avg >= 90
                            ? 'text-[#0B574A]'
                            : ind.avg >= 80
                              ? 'text-[#1B4B91]'
                              : 'text-[#8C5300]'
                        }`}
                      >
                        {ind.avg}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${ind.avg}%`,
                          backgroundColor:
                            ind.avg >= 90
                              ? '#0B574A'
                              : ind.avg >= 80
                                ? '#1B4B91'
                                : '#C87A00',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-[#E4DEE1] bg-white p-5 space-y-5">
              <div>
                <h2 className="text-sm font-bold text-[#221A1F]">Performa per cabang</h2>
                <div className="mt-3 space-y-3">
                  {kpiSummary.byBranch.map((b) => (
                    <div key={b.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#221A1F]">
                          {b.name} <span className="font-normal text-[#7D7178]">({b.members} staf)</span>
                        </span>
                        <span className="font-mono font-bold tabular-nums text-[#221A1F]">
                          {b.avg}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                        <div
                          className="h-full rounded-full bg-[#3A1230]"
                          style={{ width: `${b.avg}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[#F2EEF0] pt-4">
                <h3 className="text-sm font-bold text-[#221A1F]">Performa per departemen</h3>
                <div className="mt-3 space-y-2.5">
                  {kpiSummary.byDept.length === 0 ? (
                    <p className="text-xs text-[#6B5F66]">Belum ada data departemen.</p>
                  ) : (
                    kpiSummary.byDept.map((d) => (
                      <div key={d.name} className="flex items-center justify-between text-xs">
                        <span className="text-[#4A3F45]">
                          {d.name} <span className="text-[#7D7178]">· {d.count} org</span>
                        </span>
                        <span className="font-mono font-bold tabular-nums text-[#221A1F]">
                          {d.avg}%
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Full Team KPI Matrix Heatmap Table */}
          <section className="overflow-hidden rounded-xl border border-[#E4DEE1] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEBED] px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-[#221A1F]">Matrix KPI per anggota tim</h2>
                <p className="mt-0.5 text-xs text-[#6B5F66]">
                  Klik baris untuk membuka detail evaluasi &amp; catatan supervisi ·{' '}
                  <span className="font-semibold text-[#0B574A]">≥ 90% Sangat baik</span> ·{' '}
                  <span className="font-semibold text-[#1B4B91]">80–89% Baik</span> ·{' '}
                  <span className="font-semibold text-[#8C5300]">&lt; 80% Bimbingan</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8F8289]" />
                  <input
                    type="search"
                    value={kpiSearch}
                    onChange={(e) => setKpiSearch(e.target.value)}
                    placeholder="Cari nama / jabatan..."
                    className="h-9 rounded-lg border border-[#CFC6CB] pl-8 pr-3 text-xs focus:border-[#A81E55] focus:outline-none"
                  />
                </div>
                <select
                  aria-label="Filter predikat KPI"
                  value={gradeFilter}
                  onChange={(e) => setGradeFilter(e.target.value as GradeFilter)}
                  className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-2.5 text-xs font-medium"
                >
                  <option value="all">Semua predikat</option>
                  <option value="Sangat baik">Sangat baik (≥90%)</option>
                  <option value="Baik">Baik (80–89%)</option>
                  <option value="Perlu bimbingan">Perlu bimbingan (&lt;80%)</option>
                </select>
                <select
                  aria-label="Urutkan matrix KPI"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-2.5 text-xs font-medium"
                >
                  <option value="score_desc">Skor tertinggi</option>
                  <option value="score_asc">Skor terendah</option>
                  <option value="services_desc">Layanan terbanyak</option>
                  <option value="name_asc">Nama A–Z</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#CFC6CB] bg-[#FAF8F9] text-[#6B5F66]">
                    <th className="px-5 py-3 font-semibold">Anggota tim</th>
                    <th className="px-3 py-3 text-center font-semibold">
                      Layanan ({kpiWeights.layananPct}%)
                    </th>
                    <th className="px-3 py-3 text-center font-semibold">
                      Waktu ({kpiWeights.waktuPct}%)
                    </th>
                    <th className="px-3 py-3 text-center font-semibold">
                      Tugas ({kpiWeights.taskPct}%)
                    </th>
                    <th className="px-3 py-3 text-center font-semibold">
                      Hadir ({kpiWeights.hadirPct}%)
                    </th>
                    <th className="px-3 py-3 text-right font-semibold">Task selesai</th>
                    <th className="px-3 py-3 text-center font-semibold">Skor akhir</th>
                    <th className="px-5 py-3 font-semibold">Predikat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEBED]">
                  {filteredMatrixRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-8 text-center text-[#6B5F66]">
                        Tidak ada anggota tim yang cocok dengan filter.
                      </td>
                    </tr>
                  ) : (
                    filteredMatrixRows.map((row) => (
                      <tr
                        key={row.emp.id}
                        onClick={() => onNavigate('kpi')}
                        className="cursor-pointer transition-colors hover:bg-[#FAF8F9]"
                      >
                        <td className="px-5 py-3">
                          <div className="font-bold text-[#221A1F]">{row.emp.name}</div>
                          <div className="text-[11px] text-[#6B5F66]">
                            {row.positionName} · {row.branchName} · {row.totalServices} sesi
                          </div>
                        </td>
                        <td className="px-1.5 py-2 text-center">
                          <span
                            className={`block rounded-md py-1.5 font-mono font-semibold tabular-nums ${scoreCellStyle(
                              row.layananScore,
                            )}`}
                          >
                            {row.layananScore}%
                          </span>
                        </td>
                        <td className="px-1.5 py-2 text-center">
                          <span
                            className={`block rounded-md py-1.5 font-mono font-semibold tabular-nums ${scoreCellStyle(
                              row.waktuScore,
                            )}`}
                          >
                            {row.waktuScore}%
                          </span>
                        </td>
                        <td className="px-1.5 py-2 text-center">
                          <span
                            className={`block rounded-md py-1.5 font-mono font-semibold tabular-nums ${scoreCellStyle(
                              row.taskScore,
                            )}`}
                          >
                            {row.taskScore}%
                          </span>
                        </td>
                        <td className="px-1.5 py-2 text-center">
                          <span
                            className={`block rounded-md py-1.5 font-mono font-semibold tabular-nums ${scoreCellStyle(
                              row.hadirScore,
                            )}`}
                          >
                            {row.hadirScore}%
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[#4A3F45]">
                          {row.taskTotal > 0 ? `${row.taskCompletionPct}%` : '-'}
                          <span className="ml-1 text-[11px] text-[#8F8289]">
                            ({row.taskDone}/{row.taskTotal})
                          </span>
                        </td>
                        <td className="px-1.5 py-2 text-center">
                          <span
                            className={`block rounded-md py-1.5 font-mono text-sm font-bold tabular-nums ${scoreCellStyle(
                              row.finalScore,
                            )}`}
                          >
                            {row.finalScore}%
                          </span>
                        </td>
                        <td
                          className={`px-5 py-3 font-semibold whitespace-nowrap ${gradeTextClass(
                            row.grade,
                          )}`}
                        >
                          {row.grade}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
