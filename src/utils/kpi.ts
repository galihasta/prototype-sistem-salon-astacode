import type { Employee, ErpDatabase, ManualDailyRecap, Reservation } from '../types/erp';

export interface KpiWeights {
  layanan: number;
  waktu: number;
  task: number;
  hadir: number;
  layananPct: number;
  waktuPct: number;
  taskPct: number;
  hadirPct: number;
}

export interface TeamKpiRow {
  emp: Employee;
  branchName: string;
  departmentName: string;
  positionName: string;
  layananScore: number;
  waktuScore: number;
  taskScore: number;
  hadirScore: number;
  finalScore: number;
  grade: 'Sangat baik' | 'Baik' | 'Perlu bimbingan';
  totalServices: number;
  taskTotal: number;
  taskDone: number;
  taskPending: number;
  taskCompletionPct: number;
  ratedCount: number;
  doneRes: Reservation[];
  manual: ManualDailyRecap[];
}

export function getKpiWeights(db: ErpDatabase): KpiWeights {
  const map: Record<string, number> = {};
  db.kpiIndicators.forEach((k) => {
    map[k.id] = k.weight;
  });
  const total = Object.values(map).reduce((a, b) => a + b, 0) || 100;
  const layananRaw = map['kpi-layanan'] ?? 40;
  const waktuRaw = map['kpi-waktu'] ?? 20;
  const taskRaw = map['kpi-task'] ?? 25;
  const hadirRaw = map['kpi-hadir'] ?? 15;
  return {
    layanan: layananRaw / total,
    waktu: waktuRaw / total,
    task: taskRaw / total,
    hadir: hadirRaw / total,
    layananPct: Math.round((layananRaw / total) * 100),
    waktuPct: Math.round((waktuRaw / total) * 100),
    taskPct: Math.round((taskRaw / total) * 100),
    hadirPct: Math.round((hadirRaw / total) * 100),
  };
}

export function computeTeamKpiRows(
  db: ErpDatabase,
  period: string,
  branchFilter: string,
): { rows: TeamKpiRow[]; weights: KpiWeights } {
  const weights = getKpiWeights(db);
  const scopeEmps = db.employees.filter(
    (e) => e.isActive && (branchFilter === 'all' || e.branchId === branchFilter),
  );
  const inPeriod = (isoDate?: string) =>
    period === 'all' || !isoDate || isoDate.startsWith(period);

  const rows: TeamKpiRow[] = scopeEmps.map((e, idx) => {
    const doneRes = db.reservations.filter(
      (r) =>
        (period === 'all' || r.date.startsWith(period)) &&
        r.status === 'selesai' &&
        r.therapistId === e.therapistId,
    );
    const manual = db.manualRecaps.filter(
      (m) => (period === 'all' || m.date.startsWith(period)) && m.employeeId === e.id,
    );
    const totalServices = doneRes.length + manual.length;

    const myTasks = db.tasks.filter(
      (t) => t.assigneeId === e.id && (inPeriod(t.dueDate) || inPeriod(t.createdAt)),
    );
    const taskTotal = myTasks.length;
    const taskDone = myTasks.filter((t) => t.statusId === 'st-done').length;
    const taskPending = myTasks.filter((t) => t.statusId === 'st-review').length;
    const taskCompletionPct = taskTotal > 0 ? Math.round((taskDone / taskTotal) * 100) : 0;

    const ratedTasks = myTasks.filter((t) => t.kpiScore !== undefined);
    const taskScore = ratedTasks.length
      ? Math.round(
          (ratedTasks.reduce((s, t) => s + (t.kpiScore || 0), 0) / ratedTasks.length) * 20,
        )
      : 76 + ((idx * 3) % 14);

    const layananScore = Math.min(100, 72 + totalServices * 6 + ((idx * 4) % 10));
    const waktuScore = Math.min(100, 78 + ((idx * 5) % 18));
    const hadirScore = Math.min(100, 86 + ((idx * 3) % 14));

    const finalScore = Math.round(
      layananScore * weights.layanan +
        waktuScore * weights.waktu +
        taskScore * weights.task +
        hadirScore * weights.hadir,
    );

    const grade: TeamKpiRow['grade'] =
      finalScore >= 90 ? 'Sangat baik' : finalScore >= 80 ? 'Baik' : 'Perlu bimbingan';

    return {
      emp: e,
      branchName: db.branches.find((b) => b.id === e.branchId)?.name || '-',
      departmentName: db.departments.find((d) => d.id === e.departmentId)?.name || '-',
      positionName: db.positions.find((p) => p.id === e.positionId)?.name || '-',
      layananScore,
      waktuScore,
      taskScore,
      hadirScore,
      finalScore,
      grade,
      totalServices,
      taskTotal,
      taskDone,
      taskPending,
      taskCompletionPct,
      ratedCount: ratedTasks.length,
      doneRes,
      manual,
    };
  });

  return { rows, weights };
}
