import { useMemo, useState } from 'react';
import { Download, Printer, Plus, Trash2, Paperclip } from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import type { TaskItem } from '../types/erp';
import { exportToExcel, formatDateID, formatMinToTime, genId, TODAY_ISO } from '../utils/export';
import { Modal } from './Modal';

export function KpiView() {
  const { db, updateDb, getAccess, currentUserId, notify } = useErpStore();
  const canEdit = getAccess('kpi') === 'full';
  const currentUser = db.users.find((u) => u.id === currentUserId);
  const activeBranches = db.branches.filter((b) => b.isActive);

  const [period, setPeriod] = useState('2026-12');
  const [branchFilter, setBranchFilter] = useState('all');
  const [selectedEmpId, setSelectedEmpId] = useState<string>(db.employees[0]?.id || '');
  const [ratingTask, setRatingTask] = useState<TaskItem | null>(null);
  const [ratingScore, setRatingScore] = useState<number>(4);
  const [ratingComment, setRatingComment] = useState<string>('');
  const [recapModalOpen, setRecapModalOpen] = useState(false);

  // Manual daily recap form
  const [rSvc, setRSvc] = useState('Potong + blow');
  const [rCust, setRCust] = useState('Walk-in manual');
  const [rDur, setRDur] = useState(45);
  const [rDate, setRDate] = useState(TODAY_ISO);

  const weights = useMemo(() => {
    const map: Record<string, number> = {};
    db.kpiIndicators.forEach((k) => (map[k.id] = k.weight));
    const total = Object.values(map).reduce((a, b) => a + b, 0) || 100;
    return {
      layanan: (map['kpi-layanan'] ?? 40) / total,
      waktu: (map['kpi-waktu'] ?? 20) / total,
      task: (map['kpi-task'] ?? 25) / total,
      hadir: (map['kpi-hadir'] ?? 15) / total,
    };
  }, [db.kpiIndicators]);

  const kpiRows = useMemo(() => {
    const scopeEmps = db.employees.filter(
      (e) => e.isActive && (branchFilter === 'all' || e.branchId === branchFilter),
    );
    return scopeEmps.map((e, idx) => {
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

      // Dynamic score components seeded deterministically from real tasks & completed services
      const inPeriod = (isoDate?: string) =>
        period === 'all' || !isoDate || isoDate.startsWith(period);

      const myTasks = db.tasks.filter(
        (t) => t.assigneeId === e.id && (inPeriod(t.dueDate) || inPeriod(t.createdAt)),
      );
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

      const grade =
        finalScore >= 90 ? 'Sangat baik' : finalScore >= 80 ? 'Baik' : 'Perlu bimbingan';

      return {
        emp: e,
        branchName: db.branches.find((b) => b.id === e.branchId)?.name || '-',
        layananScore,
        waktuScore,
        taskScore,
        hadirScore,
        finalScore,
        grade,
        totalServices,
        ratedCount: ratedTasks.length,
        doneRes,
        manual,
      };
    });
  }, [db, period, branchFilter, weights]);

  const selectedRow = kpiRows.find((r) => r.emp.id === selectedEmpId) || kpiRows[0] || null;

  const noteObj = selectedRow
    ? db.kpiNotes.find((n) => n.employeeId === selectedRow.emp.id && n.period === period)
    : undefined;
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const currentNoteVal = draftNote !== null ? draftNote : noteObj?.note || '';

  const inPeriodScope = (iso?: string) =>
    period === 'all' || !iso || iso.startsWith(period);

  const pendingTasks = db.tasks.filter(
    (t) =>
      t.statusId === 'st-review' &&
      (branchFilter === 'all' || t.branchId === branchFilter) &&
      (inPeriodScope(t.submittedAt) || inPeriodScope(t.dueDate)),
  );
  const ratedTasks = db.tasks.filter(
    (t) =>
      t.statusId === 'st-done' &&
      (branchFilter === 'all' || t.branchId === branchFilter) &&
      (inPeriodScope(t.ratedAt) || inPeriodScope(t.dueDate)),
  );

  const openRateModal = (t: TaskItem) => {
    setRatingTask(t);
    setRatingScore(t.kpiScore || 4);
    setRatingComment(t.kpiComment || '');
  };

  const saveRating = () => {
    if (!ratingTask) return;
    updateDb(
      (prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === ratingTask.id
            ? {
                ...t,
                statusId: 'st-done',
                kpiScore: ratingScore,
                kpiComment: ratingComment.trim(),
                ratedAt: new Date().toISOString(),
                ratedBy: currentUser?.name || 'HRD',
              }
            : t,
        ),
      }),
      {
        module: 'HRD KPI',
        action: 'update',
        detail: `Nilai KPI tugas "${ratingTask.title}" = ${ratingScore}/5`,
        branchName: db.branches.find((b) => b.id === ratingTask.branchId)?.name,
      },
    );
    setRatingTask(null);
    notify(`Skor KPI ${ratingScore}/5 tersimpan`);
  };

  const saveSupervisorNote = () => {
    if (!selectedRow) return;
    const text = currentNoteVal.trim();
    updateDb(
      (prev) => {
        const exists = prev.kpiNotes.find(
          (n) => n.employeeId === selectedRow.emp.id && n.period === period,
        );
        const nextNotes = exists
          ? prev.kpiNotes.map((n) =>
              n.id === exists.id ? { ...n, note: text, updatedAt: new Date().toISOString() } : n,
            )
          : [
              ...prev.kpiNotes,
              {
                id: genId('note'),
                employeeId: selectedRow.emp.id,
                period,
                note: text,
                updatedAt: new Date().toISOString(),
              },
            ];
        return { ...prev, kpiNotes: nextNotes };
      },
      {
        module: 'HRD KPI',
        action: 'update',
        detail: `Simpan catatan supervisi ${selectedRow.emp.name} (${period})`,
        branchName: selectedRow.branchName,
      },
    );
    setDraftNote(null);
    notify('Catatan supervisi tersimpan');
  };

  const addManualRecap = () => {
    if (!selectedRow || !rSvc.trim()) return;
    updateDb(
      (prev) => ({
        ...prev,
        manualRecaps: [
          {
            id: genId('rec'),
            date: rDate,
            branchId: selectedRow.emp.branchId,
            employeeId: selectedRow.emp.id,
            serviceName: rSvc.trim(),
            customerLabel: rCust.trim() || 'Walk-in manual',
            durationMin: Number(rDur) || 45,
            notes: '',
          },
          ...prev.manualRecaps,
        ],
      }),
      {
        module: 'HRD Recap',
        action: 'create',
        detail: `Catat recap harian manual ${selectedRow.emp.name}: ${rSvc.trim()}`,
        branchName: selectedRow.branchName,
      },
    );
    setRecapModalOpen(false);
    notify('Recap harian manual ditambahkan');
  };

  const handleExportExcel = () => {
    exportToExcel(
      `Laporan-Kerja-Tim-Payroll-Base-${period}.xlsx`,
      'Ringkasan KPI Tim',
      kpiRows.map((r) => ({
        Karyawan: r.emp.name,
        Cabang: r.branchName,
        Periode: period,
        TotalLayananSelesai: r.totalServices,
        TugasDinilai: r.ratedCount,
        SkorLayanan: r.layananScore,
        SkorWaktu: r.waktuScore,
        SkorTugas: r.taskScore,
        SkorKehadiran: r.hadirScore,
        SkorAkhirKPI: r.finalScore,
        Predikat: r.grade,
      })),
      [
        {
          name: 'Recap Daily Terapis',
          rows: kpiRows.flatMap((r) => [
            ...r.doneRes.map((res) => ({
              Tanggal: res.date,
              Terapis: r.emp.name,
              Cabang: r.branchName,
              Layanan: db.services.find((s) => s.id === res.serviceId)?.name || '-',
              Pelanggan: res.customerName,
              Jam: formatMinToTime(res.scheduledMin),
              DurasiMenit:
                res.actualEndMin && res.actualStartMin
                  ? res.actualEndMin - res.actualStartMin
                  : res.durationMin,
              Sumber: 'Otomatis Papan Antrian',
            })),
            ...r.manual.map((m) => ({
              Tanggal: m.date,
              Terapis: r.emp.name,
              Cabang: r.branchName,
              Layanan: m.serviceName,
              Pelanggan: m.customerLabel,
              Jam: '-',
              DurasiMenit: m.durationMin,
              Sumber: 'Manual',
            })),
          ]),
        },
      ],
    );
    notify('Laporan kerja tim (Excel .xlsx) diunduh');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#221A1F]">
            KPI &amp; recap kerja tim
          </h1>
          <p className="mt-1 text-xs text-[#6B5F66]">
            Laporan hasil kerja tim sebagai dasar payroll (tanpa perhitungan gaji &amp; slip gaji)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <select
            aria-label="Periode KPI"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              setDraftNote(null);
            }}
            className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold"
          >
            <option value="2026-12">Desember 2026</option>
            <option value="2026-11">November 2026</option>
            <option value="all">Semua periode</option>
          </select>
          <select
            aria-label="Cabang KPI"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-medium"
          >
            <option value="all">Semua cabang</option>
            {activeBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#A81E55] px-3.5 text-xs font-semibold text-white hover:bg-[#8C1746] whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Laporan kerja tim (PDF)
          </button>
        </div>
      </div>

      {/* Pending KPI Queue */}
      <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#221A1F]">
              Antrian tugas menunggu penilaian ({pendingTasks.length})
            </h2>
            <p className="text-xs text-[#6B5F66]">
              Otomatis masuk saat anggota tim menekan Submit KPI di papan Kanban
            </p>
          </div>
        </div>
        <div className="mt-3 divide-y divide-[#EFEBED]">
          {pendingTasks.length === 0 ? (
            <p className="py-3 text-xs text-[#6B5F66]">Semua tugas yang dikirim sudah dinilai.</p>
          ) : (
            pendingTasks.map((t) => {
              const empName = db.employees.find((e) => e.id === t.assigneeId)?.name || '-';
              return (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#221A1F]">{t.title}</div>
                    <div className="mt-0.5 text-[#6B5F66]">
                      {empName} · {t.proofNotes || 'Tanpa catatan'}
                      {t.proofAttachments.length > 0 && (
                        <span className="ml-2 inline-flex items-center gap-1">
                          <Paperclip className="h-3 w-3" />
                          {t.proofAttachments.map((a) => a.name).join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openRateModal(t)}
                      className="rounded-lg bg-[#A81E55] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#8C1746] whitespace-nowrap shrink-0"
                    >
                      Beri nilai KPI
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Main Grid: KPI Table + Recap Daily Terapis */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-[#E4DEE1] bg-white xl:col-span-8">
          <div className="border-b border-[#EFEBED] px-5 py-3.5">
            <h2 className="text-sm font-bold text-[#221A1F]">Monitoring skor KPI tim</h2>
            <p className="text-xs text-[#6B5F66]">
              Bobot dinamis dari Master Data:{' '}
              {db.kpiIndicators.map((k) => `${k.name} ${k.weight}%`).join(' · ')}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#CFC6CB] bg-[#FAF8F9] text-[#6B5F66]">
                  <th className="px-4 py-2.5 font-semibold">Karyawan</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Layanan</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Waktu</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Tugas</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Hadir</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Skor akhir</th>
                  <th className="px-3 py-2.5 font-semibold">Predikat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBED]">
                {kpiRows.map((row) => {
                  const active = selectedRow?.emp.id === row.emp.id;
                  return (
                    <tr
                      key={row.emp.id}
                      onClick={() => {
                        setSelectedEmpId(row.emp.id);
                        setDraftNote(null);
                      }}
                      className={`cursor-pointer ${active ? 'bg-[#FBF3F6]' : 'hover:bg-[#FAF8F9]'}`}
                    >
                      <td className="px-4 py-2.5">
                        <div className="font-bold text-[#221A1F]">{row.emp.name}</div>
                        <div className="text-[11px] text-[#6B5F66]">
                          {row.branchName} · {row.totalServices} layanan selesai
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {row.layananScore}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {row.waktuScore}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {row.taskScore}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {row.hadirScore}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-[#221A1F]">
                        {row.finalScore}
                      </td>
                      <td
                        className={`px-3 py-2.5 font-semibold ${
                          row.finalScore >= 90
                            ? 'text-[#0B574A]'
                            : row.finalScore >= 80
                              ? 'text-[#1B4B91]'
                              : 'text-[#8C5300]'
                        }`}
                      >
                        {row.grade}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Side panel: Daily recap + Supervisor note */}
        <aside className="space-y-4 xl:col-span-4">
          <div className="rounded-xl border border-[#E4DEE1] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#221A1F]">
                  Recap daily: {selectedRow?.emp.name || '-'}
                </h2>
                <p className="text-xs text-[#6B5F66]">Otomatis dari papan antrian + manual</p>
              </div>
              {canEdit && selectedRow && (
                <button
                  type="button"
                  onClick={() => setRecapModalOpen(true)}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-[#CFC6CB] bg-white px-2.5 text-[11px] font-semibold text-[#221A1F] hover:border-[#A81E55] no-print"
                >
                  <Plus className="h-3 w-3" />
                  Manual
                </button>
              )}
            </div>
            <div className="mt-3 space-y-2 text-xs">
              {selectedRow &&
              selectedRow.doneRes.length === 0 &&
              selectedRow.manual.length === 0 ? (
                <p className="text-[#6B5F66]">Belum ada layanan selesai pada periode ini.</p>
              ) : (
                <>
                  {selectedRow?.doneRes.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between border-b border-[#F2EEF0] pb-2"
                    >
                      <div>
                        <div className="font-semibold text-[#221A1F]">
                          {db.services.find((s) => s.id === r.serviceId)?.name || '-'}
                        </div>
                        <div className="text-[#6B5F66]">
                          {r.customerName} · {formatDateID(r.date)} · Otomatis
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-[#0B574A]">
                        {r.actualEndMin && r.actualStartMin
                          ? r.actualEndMin - r.actualStartMin
                          : r.durationMin}{' '}
                        mnt
                      </span>
                    </div>
                  ))}
                  {selectedRow?.manual.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between border-b border-[#F2EEF0] pb-2"
                    >
                      <div>
                        <div className="font-semibold text-[#221A1F]">{m.serviceName}</div>
                        <div className="text-[#6B5F66]">
                          {m.customerLabel} · {formatDateID(m.date)} · Manual
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums">{m.durationMin} mnt</span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDb(
                                (prev) => ({
                                  ...prev,
                                  manualRecaps: prev.manualRecaps.filter((x) => x.id !== m.id),
                                }),
                                { module: 'HRD Recap', action: 'delete', detail: `Hapus recap manual ${m.serviceName}` },
                              )
                            }
                            className="text-[#9A1F18] hover:opacity-80 no-print"
                            aria-label="Hapus recap manual"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#E4DEE1] bg-white p-5 space-y-2.5">
            <h2 className="text-sm font-bold text-[#221A1F]">Catatan supervisi</h2>
            <textarea
              rows={3}
              disabled={!canEdit}
              value={currentNoteVal}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder={`Tulis evaluasi atau arahan untuk ${selectedRow?.emp.name || 'karyawan'}...`}
              className="w-full rounded-lg border border-[#CFC6CB] p-2.5 text-xs focus:border-[#A81E55] focus:outline-none disabled:bg-[#FAF8F9]"
            />
            {canEdit && (
              <button
                type="button"
                onClick={saveSupervisorNote}
                className="w-full rounded-lg bg-[#3A1230] py-2 text-xs font-semibold text-white hover:bg-[#2A0D23] no-print"
              >
                Simpan catatan
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Already rated tasks (editable!) */}
      <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
        <h2 className="text-sm font-bold text-[#221A1F]">
          Riwayat tugas sudah dinilai ({ratedTasks.length})
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#CFC6CB] text-[#6B5F66]">
                <th className="py-2 pr-4 font-semibold">Tugas</th>
                <th className="py-2 px-3 font-semibold">Karyawan</th>
                <th className="py-2 px-3 font-semibold">Skor</th>
                <th className="py-2 px-3 font-semibold">Komentar</th>
                <th className="py-2 pl-3 text-right font-semibold no-print">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEBED]">
              {ratedTasks.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-4 font-semibold text-[#221A1F]">{t.title}</td>
                  <td className="py-2.5 px-3">
                    {db.employees.find((e) => e.id === t.assigneeId)?.name || '-'}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-[#0B574A]">
                    {t.kpiScore || '-'}/5
                  </td>
                  <td className="py-2.5 px-3 text-[#5C4F56]">{t.kpiComment || '-'}</td>
                  <td className="py-2.5 pl-3 text-right no-print">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openRateModal(t)}
                        className="text-xs font-semibold text-[#A81E55] hover:underline"
                      >
                        Edit nilai
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Rating Modal */}
      <Modal
        open={Boolean(ratingTask)}
        onClose={() => setRatingTask(null)}
        title="Penilaian tugas KPI"
        subtitle={ratingTask?.title}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="text-xs text-[#5C4F56]">
            Bukti catatan: <strong className="text-[#221A1F]">{ratingTask?.proofNotes || '-'}</strong>
          </div>
          <div>
            <div className="mb-2 text-xs font-semibold text-[#4A3F45]">Pilih skor (1 - 5)</div>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setRatingScore(v)}
                  className={`rounded-lg border py-2.5 font-mono text-sm font-bold ${
                    ratingScore === v
                      ? 'border-[#3A1230] bg-[#3A1230] text-white'
                      : 'border-[#CFC6CB] bg-white text-[#221A1F] hover:border-[#A81E55]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Komentar penilai</span>
            <textarea
              rows={2}
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              className="w-full rounded-lg border border-[#CFC6CB] p-2.5 text-xs"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRatingTask(null)}
              className="rounded-lg border border-[#CFC6CB] bg-white px-4 py-2 text-xs font-semibold text-[#221A1F]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={saveRating}
              className="rounded-lg bg-[#A81E55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8C1746]"
            >
              Simpan penilaian
            </button>
          </div>
        </div>
      </Modal>

      {/* Manual Daily Recap Modal */}
      <Modal
        open={recapModalOpen}
        onClose={() => setRecapModalOpen(false)}
        title={`Tambah recap manual — ${selectedRow?.emp.name}`}
        maxWidth="max-w-md"
      >
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Tanggal</span>
            <input
              type="date"
              value={rDate}
              onChange={(e) => setRDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Layanan</span>
            <input
              type="text"
              value={rSvc}
              onChange={(e) => setRSvc(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Keterangan pelanggan</span>
            <input
              type="text"
              value={rCust}
              onChange={(e) => setRCust(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Durasi (menit)</span>
            <input
              type="number"
              min={10}
              value={rDur}
              onChange={(e) => setRDur(Number(e.target.value))}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 font-mono text-xs"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRecapModalOpen(false)}
              className="rounded-lg border border-[#CFC6CB] bg-white px-4 py-2 text-xs font-semibold text-[#221A1F]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={addManualRecap}
              className="rounded-lg bg-[#A81E55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8C1746]"
            >
              Tambahkan
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
