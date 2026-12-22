import { useEffect, useMemo, useState } from 'react';
import { Plus, Undo2, Trash2, Edit3, Clock } from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import type { Reservation, ReservationStatus } from '../types/erp';
import { formatIDR, formatMinToTime, genId, TODAY_ISO } from '../utils/export';
import { Modal, ConfirmDialog } from './Modal';
import { TimeInput } from './TimeInput';

const STATUS_META: Record<ReservationStatus, { label: string; bg: string; fg: string }> = {
  booked: { label: 'Booked', bg: '#E5EEFA', fg: '#1B4B91' },
  checkin: { label: 'Check-in', bg: '#FFF1D6', fg: '#7A4900' },
  dilayani: { label: 'Dilayani', bg: '#A81E55', fg: '#FFFFFF' },
  selesai: { label: 'Selesai', bg: '#E1F2EE', fg: '#0B574A' },
  batal: { label: 'Batal', bg: '#EEEBED', fg: '#4E484C' },
  tidak_datang: { label: 'Tidak datang', bg: '#FCE9E7', fg: '#9A1F18' },
};

const HOURS = ['09', '10', '11', '12', '13', '14', '15', '16', '17'];

export function ReservasiView() {
  const {
    db,
    currentUserId,
    updateDb,
    getAccess,
    queueClockMin,
    setQueueClockMin,
    autoAssign,
    setAutoAssign,
    pushReservationUndo,
    undoReservations,
    canUndoReservations,
    nextQueueCode,
    postReservationRevenueDraft,
    notify,
  } = useErpStore();

  const canEdit = getAccess('reservasi') === 'full';
  const activeBranches = db.branches.filter((b) => b.isActive);
  const currentUser = db.users.find((u) => u.id === currentUserId);

  const [branchId, setBranchId] = useState<string>(activeBranches[0]?.id || 'cab-dad');
  const [date, setDate] = useState<string>(TODAY_ISO);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser || !currentUser.branchId || currentUser.branchId === 'all') return;
    if (activeBranches.some((b) => b.id === currentUser.branchId)) {
      setBranchId(currentUser.branchId);
      setSelectedId(null);
    }
  }, [currentUserId, currentUser?.branchId]);
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Reservation | null>(null);
  const [finishTarget, setFinishTarget] = useState<Reservation | null>(null);
  const [payMethod, setPayMethod] = useState<'cash' | 'bank'>('bank');

  // Form state for create/edit reservation (Admin / Walk-in)
  const [fCustomer, setFCustomer] = useState('');
  const [fMemberId, setFMemberId] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fServiceId, setFServiceId] = useState('');
  const [fTherapistId, setFTherapistId] = useState('');
  const [fDate, setFDate] = useState(date);
  const [fTimeMin, setFTimeMin] = useState(840);
  const [fSource, setFSource] = useState<Reservation['source']>('walkin');
  const [fNotes, setFNotes] = useState('');

  const branchTherapists = useMemo(
    () => db.therapists.filter((t) => t.isActive && t.branchId === branchId),
    [db.therapists, branchId],
  );

  const dayReservations = useMemo(
    () => db.reservations.filter((r) => r.branchId === branchId && r.date === date),
    [db.reservations, branchId, date],
  );

  // Safe selection fallback (never throws after Undo!)
  const selected = useMemo(() => {
    if (selectedId) {
      const hit = dayReservations.find((r) => r.id === selectedId);
      if (hit) return hit;
    }
    return dayReservations[0] || null;
  }, [dayReservations, selectedId]);

  const busyTherapistNow = (thId: string, list = dayReservations) =>
    list.find((r) => r.status === 'dilayani' && r.therapistId === thId);

  const availability = useMemo(() => {
    return branchTherapists
      .map((t) => {
        const current = busyTherapistNow(t.id);
        const estAt = current
          ? Math.max(queueClockMin, (current.actualStartMin ?? current.scheduledMin) + current.durationMin)
          : queueClockMin;
        return {
          therapist: t,
          estAt,
          label: estAt <= queueClockMin ? 'Siap sekarang' : `Sekitar ${formatMinToTime(estAt)}`,
        };
      })
      .sort((a, b) => a.estAt - b.estAt);
  }, [branchTherapists, dayReservations, queueClockMin]);

  // Waiting queue separates Check-in (active wait estimate) vs Booked unassigned (no skew!)
  const waitingCheckedIn = useMemo(() => {
    const plan = new Map<string, number>();
    availability.forEach((a) => plan.set(a.therapist.id, a.estAt));

    return dayReservations
      .filter((r) => r.status === 'checkin')
      .sort((a, b) => a.arrivedOrder - b.arrivedOrder)
      .map((r) => {
        const candidates = r.preferredTherapistId
          ? branchTherapists.filter((t) => t.id === r.preferredTherapistId)
          : branchTherapists;
        const best = [...candidates].sort((a, b) => (plan.get(a.id) ?? 9999) - (plan.get(b.id) ?? 9999))[0];
        const est = best ? plan.get(best.id) ?? queueClockMin : queueClockMin;
        if (best) plan.set(best.id, est + r.durationMin);
        return {
          res: r,
          estLabel: est <= queueClockMin ? `Siap di ${best?.name || '-'}` : `${formatMinToTime(est)} di ${best?.name || '-'}`,
        };
      });
  }, [availability, branchTherapists, dayReservations, queueClockMin]);

  const bookedUnassigned = useMemo(
    () => dayReservations.filter((r) => r.status === 'booked' && !r.therapistId),
    [dayReservations],
  );

  const inactiveRes = useMemo(
    () =>
      dayReservations.filter(
        (r) => r.status === 'batal' || r.status === 'tidak_datang',
      ),
    [dayReservations],
  );

  const runWithAutoAssign = (
    mutator: (list: Reservation[]) => Reservation[],
    auditDetail: string,
    nextClock = queueClockMin,
  ) => {
    pushReservationUndo(db.reservations);
    updateDb(
      (prev) => {
        let updated = mutator(prev.reservations.map((r) => ({ ...r })));
        if (autoAssign) {
          const scope = updated.filter((r) => r.branchId === branchId && r.date === date);
          branchTherapists.forEach((t) => {
            const isBusy = scope.some((r) => r.status === 'dilayani' && r.therapistId === t.id);
            if (isBusy) return;
            const candidate = scope
              .filter(
                (r) =>
                  r.status === 'checkin' &&
                  (!r.preferredTherapistId || r.preferredTherapistId === t.id),
              )
              .sort((a, b) => a.arrivedOrder - b.arrivedOrder)[0];
            if (candidate) {
              updated = updated.map((r) =>
                r.id === candidate.id
                  ? { ...r, status: 'dilayani', therapistId: t.id, actualStartMin: nextClock }
                  : r,
              );
              scope.push({ ...candidate, status: 'dilayani', therapistId: t.id });
            }
          });
        }
        return { ...prev, reservations: updated };
      },
      {
        module: 'Reservasi',
        action: 'status',
        detail: auditDetail,
        branchName: db.branches.find((b) => b.id === branchId)?.name,
      },
    );
  };

  const openCreateModal = () => {
    setEditing(null);
    setFCustomer('');
    setFMemberId('');
    setFPhone('');
    setFServiceId(db.services.find((s) => s.isActive)?.id || '');
    setFTherapistId('');
    setFDate(date);
    setFTimeMin(Math.max(540, Math.min(1020, Math.round(queueClockMin / 30) * 30)));
    setFSource('walkin');
    setFNotes('');
    setFormOpen(true);
  };

  const openEditModal = (r: Reservation) => {
    setEditing(r);
    setFCustomer(r.customerName);
    setFMemberId(r.memberId || '');
    setFPhone(r.phone);
    setFServiceId(r.serviceId);
    setFTherapistId(r.therapistId || '');
    setFDate(r.date);
    setFTimeMin(r.scheduledMin);
    setFSource(r.source);
    setFNotes(r.notes);
    setFormOpen(true);
  };

  const saveReservation = () => {
    const svc = db.services.find((s) => s.id === fServiceId);
    if (!fCustomer.trim() || !svc) {
      notify('Nama pelanggan dan layanan wajib diisi.', 'err');
      return;
    }
    const member = db.vipMembers.find((m) => m.id === fMemberId);
    const tierLabel = member
      ? db.membershipTiers.find((t) => t.id === member.tierId)?.name || 'VIP'
      : fSource === 'walkin'
        ? 'Walk-in'
        : 'Reguler';
    const price = svc.prices[branchId] ?? 0;

    pushReservationUndo(db.reservations);
    if (editing) {
      updateDb(
        (prev) => ({
          ...prev,
          reservations: prev.reservations.map((r) =>
            r.id === editing.id
              ? {
                  ...r,
                  customerName: fCustomer.trim(),
                  memberId: fMemberId || undefined,
                  tierLabel,
                  phone: fPhone.trim(),
                  serviceId: svc.id,
                  therapistId: fTherapistId || null,
                  preferredTherapistId: fTherapistId || null,
                  date: fDate,
                  scheduledMin: fTimeMin,
                  durationMin: svc.durationMin,
                  price,
                  source: fSource,
                  notes: fNotes.trim(),
                }
              : r,
          ),
        }),
        {
          module: 'Reservasi',
          action: 'update',
          detail: `Ubah jadwal ${editing.queueCode} (${fCustomer.trim()}, ${svc.name})`,
          branchName: db.branches.find((b) => b.id === branchId)?.name,
        },
      );
      notify(`Reservasi ${editing.queueCode} diperbarui`);
    } else {
      const code = nextQueueCode(branchId, fDate);
      const created: Reservation = {
        id: genId('res'),
        queueCode: code,
        date: fDate,
        branchId,
        memberId: fMemberId || undefined,
        customerName: fCustomer.trim(),
        tierLabel,
        phone: fPhone.trim(),
        serviceId: svc.id,
        therapistId: fTherapistId || null,
        preferredTherapistId: fTherapistId || null,
        scheduledMin: fTimeMin,
        durationMin: svc.durationMin,
        price,
        status: fSource === 'walkin' ? 'checkin' : 'booked',
        actualStartMin: null,
        actualEndMin: null,
        arrivedOrder: Date.now(),
        source: fSource,
        notes: fNotes.trim(),
      };
      updateDb(
        (prev) => ({ ...prev, reservations: [...prev.reservations, created] }),
        {
          module: 'Reservasi',
          action: 'create',
          detail: `Tambah reservasi ${code} (${created.customerName}, ${svc.name})`,
          branchName: db.branches.find((b) => b.id === branchId)?.name,
        },
      );
      setDate(fDate);
      setSelectedId(created.id);
      notify(`Reservasi ${code} ditambahkan`);
    }
    setFormOpen(false);
  };

  const confirmFinish = () => {
    if (!finishTarget) return;
    const endedRes: Reservation = {
      ...finishTarget,
      status: 'selesai',
      actualStartMin: finishTarget.actualStartMin ?? finishTarget.scheduledMin,
      actualEndMin: Math.max(
        (finishTarget.actualStartMin ?? finishTarget.scheduledMin) + 10,
        queueClockMin,
      ),
    };
    runWithAutoAssign(
      (list) => list.map((r) => (r.id === finishTarget.id ? endedRes : r)),
      `Selesai layanan ${finishTarget.queueCode} (${finishTarget.customerName})`,
    );
    postReservationRevenueDraft(endedRes, payMethod);
    setFinishTarget(null);
    notify(`Layanan ${finishTarget.queueCode} selesai, masuk recap harian & draf jurnal`);
  };

  const selFreeTh =
    selected?.status === 'checkin'
      ? branchTherapists.find(
          (t) =>
            !busyTherapistNow(t.id) &&
            (!selected.preferredTherapistId || selected.preferredTherapistId === t.id),
        )
      : null;

  const nowLeftPct = Math.max(0, Math.min(100, ((queueClockMin - 540) / 540) * 100));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#221A1F]">
            Papan antrian &amp; jadwal terapis
          </h1>
          <p className="mt-1 text-xs text-[#6B5F66]">
            Cabang {db.branches.find((b) => b.id === branchId)?.name} · Tanggal {date} · Jam operasional{' '}
            <span className="font-mono font-semibold text-[#221A1F] tabular-nums">
              {formatMinToTime(queueClockMin)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih cabang antrian"
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setSelectedId(null);
            }}
            className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold text-[#221A1F]"
          >
            {activeBranches.map((b) => (
              <option key={b.id} value={b.id}>
                Cabang {b.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Tanggal jadwal"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setSelectedId(null);
            }}
            className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-medium text-[#221A1F]"
          />
          <button
            type="button"
            onClick={() => {
              const next = Math.min(1080, queueClockMin + 10);
              setQueueClockMin(next);
              if (autoAssign) {
                runWithAutoAssign((l) => l, `Maju jam operasional ke ${formatMinToTime(next)}`, next);
              }
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55] whitespace-nowrap shrink-0"
          >
            <Clock className="h-3.5 w-3.5" />
            +10 menit
          </button>
          <button
            type="button"
            onClick={() => setAutoAssign((a) => !a)}
            className={`h-9 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap shrink-0 ${
              autoAssign
                ? 'border-[#3A1230] bg-[#3A1230] text-white'
                : 'border-[#CFC6CB] bg-white text-[#221A1F]'
            }`}
          >
            Panggil otomatis: {autoAssign ? 'aktif' : 'mati'}
          </button>
          <button
            type="button"
            disabled={!canUndoReservations}
            onClick={() => undoReservations()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold text-[#221A1F] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#A81E55] px-3.5 text-xs font-semibold text-white hover:bg-[#8C1746] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Booking / Walk-in
            </button>
          )}
        </div>
      </div>

      {/* Availability strip */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E4DEE1] bg-white p-4">
          <div className="text-xs font-medium text-[#6B5F66]">Terapis tercepat tersedia</div>
          <div className="mt-1 text-lg font-bold text-[#221A1F]">
            {availability[0]?.therapist.name || '-'}
          </div>
          <div className="font-mono text-xs text-[#0B574A] tabular-nums">
            {availability[0]?.label || '-'}
          </div>
        </div>
        <div className="rounded-xl border border-[#E4DEE1] bg-white p-4 lg:col-span-3">
          <div className="text-xs font-medium text-[#6B5F66]">Urutan estimasi ketersediaan terapis</div>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
            {availability.map((a) => (
              <div key={a.therapist.id} className="text-xs">
                <span className="font-bold text-[#221A1F]">{a.therapist.name}</span>{' '}
                <span className="text-[#6B5F66]">· {a.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Board + Side Detail */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className="rounded-xl border border-[#E4DEE1] bg-white p-4 xl:col-span-8">
          <div className="overflow-x-auto">
            <div className="min-w-[680px]">
              {/* Hours header */}
              <div className="flex border-b border-[#CFC6CB] pb-2">
                <div className="w-32 shrink-0 text-xs font-semibold text-[#6B5F66]">Terapis</div>
                <div className="relative flex flex-1">
                  {HOURS.map((h) => (
                    <div
                      key={h}
                      className="flex-1 font-mono text-[11px] text-[#6B5F66] tabular-nums"
                    >
                      {h}.00
                    </div>
                  ))}
                </div>
              </div>

              {/* Therapist lanes */}
              <div className="divide-y divide-[#EFEBED]">
                {branchTherapists.map((th) => {
                  const shift = db.shifts.find((s) => s.id === th.shiftId);
                  const blocks = dayReservations.filter(
                    (r) =>
                      r.therapistId === th.id &&
                      r.status !== 'batal' &&
                      r.status !== 'tidak_datang',
                  );
                  return (
                    <div key={th.id} className="flex min-h-[62px] items-stretch">
                      <div className="flex w-32 shrink-0 flex-col justify-center pr-3">
                        <span className="text-sm font-bold text-[#221A1F]">{th.name}</span>
                        <span className="font-mono text-[11px] text-[#6B5F66] tabular-nums">
                          {shift ? `${shift.startHour}-${shift.endHour}` : '-'}
                        </span>
                      </div>
                      <div className="relative flex-1 py-2">
                        {/* Vertical hour hairlines */}
                        <div className="pointer-events-none absolute inset-0 flex">
                          {HOURS.map((h) => (
                            <div key={h} className="flex-1 border-l border-[#F2EEF0]" />
                          ))}
                        </div>
                        {/* Current clock indicator */}
                        <div
                          className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-[#A81E55]/70"
                          style={{ left: `${nowLeftPct}%` }}
                        />
                        {blocks.map((b) => {
                          const start = b.actualStartMin ?? b.scheduledMin;
                          const end =
                            b.actualEndMin ??
                            (b.status === 'dilayani'
                              ? Math.max(queueClockMin, start + b.durationMin)
                              : start + b.durationMin);
                          const left = Math.max(0, ((start - 540) / 540) * 100);
                          const width = Math.min(100 - left, (Math.max(end - start, 45) / 540) * 100);
                          const meta = STATUS_META[b.status];
                          const svcName = db.services.find((s) => s.id === b.serviceId)?.name || '-';
                          const active = selected?.id === b.id;
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => setSelectedId(b.id)}
                              className="absolute top-2 bottom-2 z-20 flex flex-col justify-center overflow-hidden rounded-md px-2 text-left transition-transform hover:z-30"
                              style={{
                                left: `${left}%`,
                                width: `${width}%`,
                                backgroundColor: meta.bg,
                                color: meta.fg,
                                outline: active ? '2px solid #221A1F' : 'none',
                              }}
                            >
                              <div className="truncate text-[11px] font-bold">
                                {b.queueCode} · {b.customerName}
                              </div>
                              <div className="truncate text-[10px] opacity-90">
                                {svcName} · {meta.label}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Waiting queues */}
          <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#EAE5E7] pt-4 md:grid-cols-2">
            <div>
              <h3 className="text-xs font-bold text-[#221A1F]">
                Antrian sudah check-in ({waitingCheckedIn.length})
              </h3>
              <div className="mt-2 space-y-2">
                {waitingCheckedIn.length === 0 ? (
                  <p className="text-xs text-[#6B5F66]">Tidak ada member menunggu saat ini.</p>
                ) : (
                  waitingCheckedIn.map(({ res, estLabel }) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => setSelectedId(res.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs ${
                        selected?.id === res.id
                          ? 'border-[#A81E55] bg-[#FBF3F6]'
                          : 'border-[#E4DEE1] bg-white hover:border-[#A81E55]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#221A1F]">
                          {res.queueCode} · {res.customerName}
                        </div>
                        <div className="text-[#6B5F66]">
                          {db.services.find((s) => s.id === res.serviceId)?.name} ·{' '}
                          {formatMinToTime(res.scheduledMin)}
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-[#7A4900] whitespace-nowrap">
                        {estLabel}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold text-[#221A1F]">
                Booking online belum check-in ({bookedUnassigned.length})
              </h3>
              <div className="mt-2 space-y-2">
                {bookedUnassigned.length === 0 ? (
                  <p className="text-xs text-[#6B5F66]">Semua booking online sudah terjadwal.</p>
                ) : (
                  bookedUnassigned.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => setSelectedId(res.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs ${
                        selected?.id === res.id
                          ? 'border-[#A81E55] bg-[#FBF3F6]'
                          : 'border-[#E4DEE1] bg-white hover:border-[#A81E55]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#221A1F]">
                          {res.queueCode} · {res.customerName}
                        </div>
                        <div className="text-[#6B5F66]">
                          {db.services.find((s) => s.id === res.serviceId)?.name} ·{' '}
                          {formatMinToTime(res.scheduledMin)}
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-[#1B4B91] whitespace-nowrap">
                        Belum check-in
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {inactiveRes.length > 0 && (
            <div className="mt-4 border-t border-[#EAE5E7] pt-3">
              <h3 className="text-xs font-bold text-[#6B5F66]">
                Batal / tidak datang ({inactiveRes.length})
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {inactiveRes.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => setSelectedId(res.id)}
                    className={`rounded-lg border px-3 py-1.5 text-left text-xs ${
                      selected?.id === res.id
                        ? 'border-[#A81E55] bg-[#FBF3F6]'
                        : 'border-[#E4DEE1] bg-[#FAF8F9] hover:border-[#A81E55]'
                    }`}
                  >
                    <span className="font-mono font-semibold text-[#221A1F]">
                      {res.queueCode}
                    </span>{' '}
                    · {res.customerName}{' '}
                    <span className="font-semibold text-[#9A1F18]">
                      ({res.status === 'batal' ? 'Batal' : 'Tidak datang'})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Detail Panel */}
        <aside className="rounded-xl border border-[#E4DEE1] bg-white p-5 xl:col-span-4">
          <h2 className="text-sm font-bold text-[#221A1F]">Detail reservasi terpilih</h2>
          {!selected ? (
            <p className="mt-3 text-xs text-[#6B5F66]">
              Belum ada reservasi pada tanggal dan cabang ini. Klik Booking / Walk-in untuk menambah.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-xs text-[#6B5F66]">
                    {selected.queueCode} · {selected.tierLabel}
                  </div>
                  <div className="text-lg font-bold text-[#221A1F]">{selected.customerName}</div>
                  <div className="font-mono text-xs text-[#6B5F66]">{selected.phone || '-'}</div>
                </div>
                <span
                  className="text-xs font-bold"
                  style={{ color: STATUS_META[selected.status].fg }}
                >
                  {STATUS_META[selected.status].label}
                </span>
              </div>

              <dl className="divide-y divide-[#EFEBED] border-y border-[#EFEBED] text-xs">
                {[
                  ['Layanan', db.services.find((s) => s.id === selected.serviceId)?.name || '-'],
                  [
                    'Terapis',
                    selected.therapistId
                      ? db.therapists.find((t) => t.id === selected.therapistId)?.name || '-'
                      : 'Tercepat tersedia',
                  ],
                  [
                    'Jadwal',
                    `${formatMinToTime(selected.scheduledMin)} - ${formatMinToTime(selected.scheduledMin + selected.durationMin)}`,
                  ],
                  ['Biaya', formatIDR(selected.price)],
                  [
                    'Durasi aktual',
                    selected.status === 'selesai' && selected.actualStartMin !== null && selected.actualEndMin !== null
                      ? `${selected.actualEndMin - selected.actualStartMin} menit`
                      : selected.status === 'dilayani' && selected.actualStartMin !== null
                        ? `Berjalan ${Math.max(0, queueClockMin - selected.actualStartMin)} menit`
                        : '-',
                  ],
                  ['Catatan', selected.notes || '-'],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-2 py-2">
                    <dt className="text-[#6B5F66]">{k}</dt>
                    <dd className="text-right font-semibold text-[#221A1F] tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>

              {canEdit && (
                <div className="space-y-2">
                  {selected.status === 'booked' && (
                    <button
                      type="button"
                      onClick={() =>
                        runWithAutoAssign(
                          (list) =>
                            list.map((r) =>
                              r.id === selected.id
                                ? { ...r, status: 'checkin', arrivedOrder: Date.now() }
                                : r,
                            ),
                          `Check-in ${selected.queueCode} (${selected.customerName})`,
                        )
                      }
                      className="w-full rounded-lg bg-[#A81E55] py-2.5 text-xs font-semibold text-white hover:bg-[#8C1746]"
                    >
                      Check-in pelanggan
                    </button>
                  )}

                  {selected.status === 'checkin' && selFreeTh && (
                    <button
                      type="button"
                      onClick={() =>
                        runWithAutoAssign(
                          (list) =>
                            list.map((r) =>
                              r.id === selected.id
                                ? {
                                    ...r,
                                    status: 'dilayani',
                                    therapistId: selFreeTh.id,
                                    actualStartMin: queueClockMin,
                                  }
                                : r,
                            ),
                          `Mulai layani ${selected.queueCode} oleh ${selFreeTh.name}`,
                        )
                      }
                      className="w-full rounded-lg bg-[#A81E55] py-2.5 text-xs font-semibold text-white hover:bg-[#8C1746]"
                    >
                      Mulai layani di {selFreeTh.name}
                    </button>
                  )}

                  {selected.status === 'dilayani' && (
                    <button
                      type="button"
                      onClick={() => setFinishTarget(selected)}
                      className="w-full rounded-lg bg-[#0B574A] py-2.5 text-xs font-semibold text-white hover:bg-[#084439]"
                    >
                      Selesai layanan
                    </button>
                  )}

                  {(selected.status === 'booked' || selected.status === 'checkin') && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          runWithAutoAssign(
                            (list) =>
                              list.map((r) =>
                                r.id === selected.id ? { ...r, status: 'tidak_datang' } : r,
                              ),
                            `Tandai tidak datang ${selected.queueCode}`,
                          )
                        }
                        className="rounded-lg border border-[#CFC6CB] bg-white py-2 text-xs font-semibold text-[#9A1F18] hover:bg-[#FDF1F0]"
                      >
                        Tidak datang
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runWithAutoAssign(
                            (list) =>
                              list.map((r) =>
                                r.id === selected.id ? { ...r, status: 'batal' } : r,
                              ),
                            `Batalkan reservasi ${selected.queueCode}`,
                          )
                        }
                        className="rounded-lg border border-[#CFC6CB] bg-white py-2 text-xs font-semibold text-[#4A3F45] hover:bg-[#F5F3F4]"
                      >
                        Batalkan
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(selected)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#CFC6CB] bg-white py-2 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Ubah jadwal
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(selected)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#CFC6CB] bg-white py-2 text-xs font-semibold text-[#9A1F18] hover:bg-[#FDF1F0]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Create/Edit Reservation Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Ubah reservasi ${editing.queueCode}` : 'Tambah reservasi / Walk-in'}
        subtitle={`Cabang ${db.branches.find((b) => b.id === branchId)?.name}`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-[#4A3F45]">Pilih member VIP (opsional)</span>
            <select
              value={fMemberId}
              onChange={(e) => {
                setFMemberId(e.target.value);
                const m = db.vipMembers.find((x) => x.id === e.target.value);
                if (m) {
                  setFCustomer(m.name);
                  setFPhone(m.phone);
                  setFSource('vip_portal');
                }
              }}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-2.5 text-xs"
            >
              <option value="">— Pelanggan walk-in / manual —</option>
              {db.vipMembers
                .filter((m) => m.isActive)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.phone})
                  </option>
                ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Nama pelanggan</span>
            <input
              type="text"
              value={fCustomer}
              onChange={(e) => setFCustomer(e.target.value)}
              placeholder="Contoh: Ibu Rini"
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Nomor HP</span>
            <input
              type="text"
              value={fPhone}
              onChange={(e) => setFPhone(e.target.value)}
              placeholder="0812-xxxx-xxxx"
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 font-mono text-xs"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Layanan</span>
            <select
              value={fServiceId}
              onChange={(e) => setFServiceId(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-2.5 text-xs"
            >
              {db.services
                .filter((s) => s.isActive)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.durationMin} mnt - {formatIDR(s.prices[branchId] ?? 0)})
                  </option>
                ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Terapis</span>
            <select
              value={fTherapistId}
              onChange={(e) => setFTherapistId(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-2.5 text-xs"
            >
              <option value="">Tercepat tersedia</option>
              {branchTherapists.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.specialty})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Tanggal</span>
            <input
              type="date"
              value={fDate}
              onChange={(e) => setFDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs"
            />
          </label>
          <div className="space-y-1 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#4A3F45]">Jam jadwal</span>
              <span className="text-[11px] text-[#6B5F66]">Pilih dropdown atau ketik manual</span>
            </div>
            <TimeInput
              valueMin={fTimeMin}
              onChangeMin={setFTimeMin}
              startMin={540}
              endMin={1080}
              stepMin={30}
              ariaLabel="Jam jadwal reservasi"
            />
          </div>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-[#4A3F45]">Sumber reservasi</span>
            <select
              value={fSource}
              onChange={(e) => setFSource(e.target.value as Reservation['source'])}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-2.5 text-xs"
            >
              <option value="walkin">Walk-in (langsung check-in)</option>
              <option value="admin">Input admin telepon/WA</option>
              <option value="vip_portal">Member VIP portal</option>
            </select>
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-[#4A3F45]">Catatan</span>
            <input
              type="text"
              value={fNotes}
              onChange={(e) => setFNotes(e.target.value)}
              placeholder="Catatan preferensi pelanggan"
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs"
            />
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
            onClick={saveReservation}
            className="rounded-lg bg-[#A81E55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8C1746]"
          >
            {editing ? 'Simpan perubahan' : 'Tambahkan'}
          </button>
        </div>
      </Modal>

      {/* Finish Reservation + Auto Draft Journal */}
      <Modal
        open={Boolean(finishTarget)}
        onClose={() => setFinishTarget(null)}
        title="Selesaikan layanan pelanggan"
        subtitle={
          finishTarget
            ? `${finishTarget.queueCode} · ${finishTarget.customerName} (${formatIDR(finishTarget.price)})`
            : ''
        }
        maxWidth="max-w-md"
      >
        <div className="space-y-3 text-xs text-[#4A3F45]">
          <p>
            Durasi aktual akan dihitung otomatis dan dicatat ke <strong>Recap Daily Terapis</strong>.
            Sistem juga menyiapkan draf jurnal pendapatan sesuai mapping akun.
          </p>
          <div className="space-y-1.5">
            <div className="font-semibold text-[#221A1F]">Metode pembayaran</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPayMethod('bank')}
                className={`rounded-lg border py-2.5 font-semibold ${
                  payMethod === 'bank'
                    ? 'border-[#A81E55] bg-[#FBE8EF] text-[#8C1746]'
                    : 'border-[#CFC6CB] bg-white text-[#221A1F]'
                }`}
              >
                Transfer / QRIS
              </button>
              <button
                type="button"
                onClick={() => setPayMethod('cash')}
                className={`rounded-lg border py-2.5 font-semibold ${
                  payMethod === 'cash'
                    ? 'border-[#A81E55] bg-[#FBE8EF] text-[#8C1746]'
                    : 'border-[#CFC6CB] bg-white text-[#221A1F]'
                }`}
              >
                Tunai (Kas)
              </button>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFinishTarget(null)}
              className="rounded-lg border border-[#CFC6CB] bg-white px-4 py-2 font-semibold text-[#221A1F]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={confirmFinish}
              className="rounded-lg bg-[#0B574A] px-4 py-2 font-semibold text-white hover:bg-[#084439]"
            >
              Konfirmasi selesai
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus reservasi"
        message={`Hapus antrian ${deleteTarget?.queueCode} (${deleteTarget?.customerName}) dari database lokal?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          pushReservationUndo(db.reservations);
          updateDb(
            (prev) => ({
              ...prev,
              reservations: prev.reservations.filter((r) => r.id !== deleteTarget.id),
            }),
            {
              module: 'Reservasi',
              action: 'delete',
              detail: `Hapus reservasi ${deleteTarget.queueCode} (${deleteTarget.customerName})`,
              branchName: db.branches.find((b) => b.id === deleteTarget.branchId)?.name,
            },
          );
          setDeleteTarget(null);
          notify('Reservasi dihapus');
        }}
      />
    </div>
  );
}
