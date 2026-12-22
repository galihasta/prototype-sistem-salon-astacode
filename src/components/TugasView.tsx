import { useMemo, useState } from 'react';
import { Plus, Paperclip, Search, Edit3, Trash2, ArrowRight } from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import type { AttachmentMeta, TaskItem } from '../types/erp';
import { formatDateID, genId, TODAY_ISO } from '../utils/export';
import { Modal, ConfirmDialog } from './Modal';

export function TugasView() {
  const { db, updateDb, getAccess, notify } = useErpStore();
  const canEdit = getAccess('tugas') === 'full';
  const activeBranches = db.branches.filter((b) => b.isActive);
  const statuses = [...db.taskStatuses]
    .filter((s) => s.isActive)
    .sort((a, b) => a.order - b.order);

  const [branchFilter, setBranchFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TaskItem | null>(null);
  const [submitTarget, setSubmitTarget] = useState<TaskItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);

  // Task CRUD form fields
  const [fTitle, setFTitle] = useState('');
  const [fDesc, setFDesc] = useState('');
  const [fBranchId, setFBranchId] = useState(activeBranches[0]?.id || 'cab-dad');
  const [fAssigneeId, setFAssigneeId] = useState(db.employees[0]?.id || '');
  const [fDueDate, setFDueDate] = useState('2026-12-26');
  const [fKpiId, setFKpiId] = useState(db.kpiIndicators[0]?.id || 'kpi-task');
  const [fAttachments, setFAttachments] = useState<AttachmentMeta[]>([]);

  // Submit KPI form fields
  const [pNotes, setPNotes] = useState('');
  const [pFiles, setPFiles] = useState<AttachmentMeta[]>([]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.tasks.filter((t) => {
      if (branchFilter !== 'all' && t.branchId !== branchFilter) return false;
      if (assigneeFilter !== 'all' && t.assigneeId !== assigneeFilter) return false;
      if (q && !`${t.title} ${t.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [db.tasks, branchFilter, assigneeFilter, search]);

  const progressByPerson = useMemo(() => {
    const scopeEmp = db.employees.filter(
      (e) => e.isActive && (branchFilter === 'all' || e.branchId === branchFilter),
    );
    return scopeEmp.map((e) => {
      const mine = db.tasks.filter((t) => t.assigneeId === e.id);
      const done = mine.filter((t) => t.statusId === 'st-done').length;
      return {
        emp: e,
        done,
        total: mine.length,
        pct: mine.length ? Math.round((done / mine.length) * 100) : 0,
      };
    });
  }, [db.employees, db.tasks, branchFilter]);

  const handleFilesPick = (
    fileList: FileList | null,
    setter: React.Dispatch<React.SetStateAction<AttachmentMeta[]>>,
  ) => {
    if (!fileList?.length) return;
    const metas: AttachmentMeta[] = Array.from(fileList).map((f) => ({
      name: f.name,
      size: f.size,
      type: f.type || 'application/octet-stream',
      uploadedAt: new Date().toISOString(),
    }));
    setter((prev) => [...prev, ...metas]);
  };

  const openCreate = () => {
    setEditing(null);
    setFTitle('');
    setFDesc('');
    const targetBranch = branchFilter !== 'all' ? branchFilter : activeBranches[0]?.id || 'cab-dad';
    setFBranchId(targetBranch);
    const branchEmp = db.employees.find((e) => e.isActive && e.branchId === targetBranch);
    setFAssigneeId(branchEmp?.id || db.employees.find((e) => e.isActive)?.id || '');
    setFDueDate('2026-12-26');
    setFKpiId(db.kpiIndicators[0]?.id || 'kpi-task');
    setFAttachments([]);
    setFormOpen(true);
  };

  const openEdit = (t: TaskItem) => {
    setEditing(t);
    setFTitle(t.title);
    setFDesc(t.description);
    setFBranchId(t.branchId);
    setFAssigneeId(t.assigneeId);
    setFDueDate(t.dueDate);
    setFKpiId(t.kpiIndicatorId);
    setFAttachments(t.attachments);
    setFormOpen(true);
  };

  const saveTask = () => {
    if (!fTitle.trim() || !fAssigneeId) {
      notify('Judul tugas dan penerima tugas wajib diisi.', 'err');
      return;
    }
    if (editing) {
      updateDb(
        (prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === editing.id
              ? {
                  ...t,
                  title: fTitle.trim(),
                  description: fDesc.trim(),
                  branchId: fBranchId,
                  assigneeId: fAssigneeId,
                  dueDate: fDueDate,
                  kpiIndicatorId: fKpiId,
                  attachments: fAttachments,
                }
              : t,
          ),
        }),
        {
          module: 'HRD Tugas',
          action: 'update',
          detail: `Ubah tugas "${fTitle.trim()}"`,
          branchName: db.branches.find((b) => b.id === fBranchId)?.name,
        },
      );
      notify('Tugas diperbarui');
    } else {
      const created: TaskItem = {
        id: genId('tsk'),
        title: fTitle.trim(),
        description: fDesc.trim(),
        branchId: fBranchId,
        assigneeId: fAssigneeId,
        dueDate: fDueDate,
        kpiIndicatorId: fKpiId,
        statusId: statuses[0]?.id || 'st-todo',
        attachments: fAttachments,
        proofNotes: '',
        proofAttachments: [],
        createdAt: new Date().toISOString(),
      };
      updateDb(
        (prev) => ({ ...prev, tasks: [created, ...prev.tasks] }),
        {
          module: 'HRD Tugas',
          action: 'create',
          detail: `Upload & tugaskan "${created.title}" ke ${db.employees.find((e) => e.id === created.assigneeId)?.name || '-'}`,
          branchName: db.branches.find((b) => b.id === fBranchId)?.name,
        },
      );
      notify('Tugas baru ditambahkan ke Kanban');
    }
    setFormOpen(false);
  };

  const moveStatus = (t: TaskItem, nextStatusId: string) => {
    updateDb(
      (prev) => ({
        ...prev,
        tasks: prev.tasks.map((x) => (x.id === t.id ? { ...x, statusId: nextStatusId } : x)),
      }),
      {
        module: 'HRD Tugas',
        action: 'status',
        detail: `Status tugas "${t.title}" diubah ke ${statuses.find((s) => s.id === nextStatusId)?.name || nextStatusId}`,
        branchName: db.branches.find((b) => b.id === t.branchId)?.name,
      },
    );
  };

  const confirmSubmitKpi = () => {
    if (!submitTarget) return;
    updateDb(
      (prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === submitTarget.id
            ? {
                ...t,
                statusId: 'st-review',
                proofNotes: pNotes.trim() || 'Tugas selesai dikerjakan.',
                proofAttachments: pFiles,
                submittedAt: new Date().toISOString(),
              }
            : t,
        ),
      }),
      {
        module: 'HRD KPI',
        action: 'status',
        detail: `Submit KPI tugas "${submitTarget.title}" beserta ${pFiles.length} bukti lampiran`,
        branchName: db.branches.find((b) => b.id === submitTarget.branchId)?.name,
      },
    );
    setSubmitTarget(null);
    notify('Tugas berhasil dikirim ke antrian penilaian KPI');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#221A1F]">
            Task management Kanban &amp; progres tim
          </h1>
          <p className="mt-1 text-xs text-[#6B5F66]">
            Upload tugas, lampiran, tenggat waktu, indikator KPI, dan pengiriman bukti hasil ke modul penilaian KPI
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#A81E55] px-4 text-xs font-semibold text-white hover:bg-[#8C1746] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Upload &amp; tugaskan
          </button>
        )}
      </div>

      {/* Team Progress Strip */}
      <section className="rounded-xl border border-[#E4DEE1] bg-white p-4">
        <h2 className="text-xs font-bold text-[#221A1F]">Monitoring progres kerja tim</h2>
        <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {progressByPerson.map((p) => (
            <div key={p.emp.id} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#221A1F] truncate">{p.emp.name}</span>
                <span className="font-mono text-[11px] tabular-nums text-[#6B5F66]">
                  {p.done}/{p.total}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                <div className="h-full rounded-full bg-[#A81E55]" style={{ width: `${p.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E4DEE1] bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8F8289]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul atau deskripsi tugas..."
            className="h-9 w-full rounded-lg border border-[#CFC6CB] pl-9 pr-3 text-xs"
          />
        </div>
        <select
          aria-label="Filter cabang tugas"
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
        <select
          aria-label="Filter anggota tim"
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-medium"
        >
          <option value="all">Semua anggota tim</option>
          {db.employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </div>

      {/* Kanban Board */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        {statuses.map((col, colIdx) => {
          const cards = filteredTasks.filter((t) => t.statusId === col.id);
          return (
            <section
              key={col.id}
              className="flex flex-col rounded-xl border border-[#E4DEE1] bg-[#FAF8F9] p-3"
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <h2 className="text-xs font-bold text-[#221A1F]">{col.name}</h2>
                <span className="font-mono text-xs font-semibold tabular-nums text-[#6B5F66]">
                  {cards.length}
                </span>
              </div>
              <div className="space-y-2.5 flex-1">
                {cards.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#D8CFD4] p-4 text-center text-xs text-[#8F8289]">
                    Kosong
                  </div>
                ) : (
                  cards.map((t) => {
                    const empName = db.employees.find((e) => e.id === t.assigneeId)?.name || '-';
                    const kpiName =
                      db.kpiIndicators.find((k) => k.id === t.kpiIndicatorId)?.name || 'KPI';
                    const isLate =
                      (t.statusId === 'st-todo' || t.statusId === 'st-prog') &&
                      t.dueDate < TODAY_ISO;
                    const attachCount = t.attachments.length + t.proofAttachments.length;
                    return (
                      <article
                        key={t.id}
                        className="rounded-lg border border-[#E4DEE1] bg-white p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-xs font-bold leading-snug text-[#221A1F]">
                            {t.title}
                          </h3>
                          {canEdit && (
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => openEdit(t)}
                                className="rounded p-1 text-[#6B5F66] hover:bg-[#F5F1F3]"
                                aria-label={`Edit ${t.title}`}
                              >
                                <Edit3 className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(t)}
                                className="rounded p-1 text-[#9A1F18] hover:bg-[#FDF1F0]"
                                aria-label={`Hapus ${t.title}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                        {t.description && (
                          <p className="text-[11px] leading-relaxed text-[#5C4F56]">
                            {t.description}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#6B5F66]">
                          <span className="font-semibold text-[#221A1F]">{empName}</span>
                          <span>·</span>
                          <span>{kpiName}</span>
                          <span>·</span>
                          <span className={isLate ? 'font-semibold text-[#9A1F18]' : ''}>
                            {isLate ? `Lewat ${formatDateID(t.dueDate)}` : formatDateID(t.dueDate)}
                          </span>
                        </div>
                        {attachCount > 0 && (
                          <div className="flex items-center gap-1 text-[11px] text-[#5C4F56]">
                            <Paperclip className="h-3 w-3" />
                            <span>{attachCount} lampiran</span>
                          </div>
                        )}
                        {t.kpiScore ? (
                          <div className="font-mono text-[11px] font-semibold text-[#0B574A]">
                            Skor KPI: {t.kpiScore}/5
                          </div>
                        ) : null}

                        {canEdit && t.statusId === 'st-todo' && (
                          <button
                            type="button"
                            onClick={() => moveStatus(t, statuses[Math.min(colIdx + 1, statuses.length - 1)].id)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#CFC6CB] bg-white py-1.5 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55]"
                          >
                            Mulai kerjakan
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}

                        {canEdit && t.statusId === 'st-prog' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSubmitTarget(t);
                              setPNotes(t.proofNotes || '');
                              setPFiles(t.proofAttachments || []);
                            }}
                            className="w-full rounded-md bg-[#A81E55] py-1.5 text-xs font-semibold text-white hover:bg-[#8C1746]"
                          >
                            Submit KPI &amp; bukti
                          </button>
                        )}

                        {canEdit && t.statusId === 'st-review' && (
                          <button
                            type="button"
                            onClick={() => moveStatus(t, 'st-prog')}
                            className="w-full rounded-md border border-[#CFC6CB] bg-white py-1.5 text-xs font-semibold text-[#5C4F56] hover:border-[#A81E55]"
                          >
                            Kembalikan untuk revisi
                          </button>
                        )}

                        {canEdit &&
                          t.statusId !== 'st-todo' &&
                          t.statusId !== 'st-prog' &&
                          t.statusId !== 'st-review' &&
                          t.statusId !== 'st-done' &&
                          colIdx < statuses.length - 1 && (
                            <button
                              type="button"
                              onClick={() => moveStatus(t, statuses[colIdx + 1].id)}
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#CFC6CB] bg-white py-1.5 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55]"
                            >
                              Lanjut ke {statuses[colIdx + 1].name}
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Create/Edit Task Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit tugas' : 'Upload & tugaskan pekerjaan baru'}
        subtitle="Seluruh field tersimpan di database lokal termasuk metadata lampiran"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-[#4A3F45]">Judul tugas</span>
            <input
              type="text"
              value={fTitle}
              onChange={(e) => setFTitle(e.target.value)}
              placeholder="Contoh: Sterilisasi ruang facial"
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-[#4A3F45]">Deskripsi / instruksi</span>
            <textarea
              rows={2}
              value={fDesc}
              onChange={(e) => setFDesc(e.target.value)}
              placeholder="Rincian SOP atau target tugas"
              className="w-full rounded-lg border border-[#CFC6CB] p-2.5 text-xs"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Cabang</span>
            <select
              value={fBranchId}
              onChange={(e) => setFBranchId(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-2.5 text-xs"
            >
              {activeBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Penerima tugas</span>
            <select
              value={fAssigneeId}
              onChange={(e) => setFAssigneeId(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-2.5 text-xs"
            >
              {db.employees
                .filter((e) => e.isActive)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({db.branches.find((b) => b.id === e.branchId)?.name || '-'})
                  </option>
                ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Tenggat waktu</span>
            <input
              type="date"
              value={fDueDate}
              onChange={(e) => setFDueDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Indikator KPI</span>
            <select
              value={fKpiId}
              onChange={(e) => setFKpiId(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-2.5 text-xs"
            >
              {db.kpiIndicators.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name} ({k.weight}%)
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-[#4A3F45]">Lampiran tugas (SOP / referensi)</span>
            <input
              type="file"
              multiple
              onChange={(e) => handleFilesPick(e.target.files, setFAttachments)}
              className="block w-full rounded-lg border border-[#CFC6CB] bg-[#FAF8F9] p-2 text-xs"
            />
            {fAttachments.length > 0 && (
              <ul className="mt-1 space-y-1 text-[11px] text-[#5C4F56]">
                {fAttachments.map((a, idx) => (
                  <li key={`${a.name}-${idx}`} className="flex items-center justify-between">
                    <span className="truncate">{a.name}</span>
                    <button
                      type="button"
                      onClick={() => setFAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[#9A1F18] hover:underline"
                    >
                      Hapus
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </label>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setFormOpen(false)}
            className="rounded-lg border border-[#CFC6CB] bg-white px-4 py-2 text-xs font-semibold text-[#221A1F]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={saveTask}
            className="rounded-lg bg-[#A81E55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8C1746]"
          >
            {editing ? 'Simpan perubahan' : 'Upload & tugaskan'}
          </button>
        </div>
      </Modal>

      {/* Submit KPI Proof Modal */}
      <Modal
        open={Boolean(submitTarget)}
        onClose={() => setSubmitTarget(null)}
        title="Submit hasil tugas untuk penilaian KPI"
        subtitle={submitTarget?.title}
        maxWidth="max-w-md"
      >
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Catatan hasil pengerjaan</span>
            <textarea
              rows={3}
              value={pNotes}
              onChange={(e) => setPNotes(e.target.value)}
              placeholder="Jelaskan ringkasan hasil yang telah diselesaikan..."
              className="w-full rounded-lg border border-[#CFC6CB] p-2.5 text-xs"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Unggah bukti (foto / dokumen)</span>
            <input
              type="file"
              multiple
              onChange={(e) => handleFilesPick(e.target.files, setPFiles)}
              className="block w-full rounded-lg border border-[#CFC6CB] bg-[#FAF8F9] p-2 text-xs"
            />
            {pFiles.length > 0 && (
              <ul className="mt-1 space-y-1 text-[11px] text-[#5C4F56]">
                {pFiles.map((a, idx) => (
                  <li key={`${a.name}-${idx}`} className="flex items-center justify-between">
                    <span className="truncate">{a.name}</span>
                    <button
                      type="button"
                      onClick={() => setPFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[#9A1F18] hover:underline"
                    >
                      Hapus
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSubmitTarget(null)}
              className="rounded-lg border border-[#CFC6CB] bg-white px-4 py-2 text-xs font-semibold text-[#221A1F]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={confirmSubmitKpi}
              className="rounded-lg bg-[#A81E55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8C1746]"
            >
              Kirim ke penilaian KPI
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus tugas"
        message={`Hapus tugas "${deleteTarget?.title}" dari papan Kanban?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          updateDb(
            (prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== deleteTarget.id) }),
            { module: 'HRD Tugas', action: 'delete', detail: `Hapus tugas "${deleteTarget.title}"` },
          );
          setDeleteTarget(null);
          notify('Tugas dihapus');
        }}
      />
    </div>
  );
}
