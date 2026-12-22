import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Calendar, Clock, AlertCircle } from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import type { Reservation, VipMember } from '../types/erp';
import {
  digitsOnly,
  formatDateID,
  formatIDR,
  formatMinToTime,
  genId,
  TODAY_ISO,
} from '../utils/export';
import { TimeInput } from './TimeInput';

interface BookingViewProps {
  onDoneGoQueue: () => void;
  doneLabel?: string;
}

const SLOTS = [540, 600, 660, 720, 780, 840, 900, 960, 1020]; // 09:00..17:00

export function BookingView({
  onDoneGoQueue,
  doneLabel = 'Lihat di papan antrian',
}: BookingViewProps) {
  const {
    db,
    updateDb,
    bookingPrefill,
    setBookingPrefill,
    nextQueueCode,
    notify,
  } = useErpStore();

  const activeBranches = db.branches.filter((b) => b.isActive);
  const activeServices = db.services.filter((s) => s.isActive);

  const editingRes = bookingPrefill.editingReservationId
    ? db.reservations.find((r) => r.id === bookingPrefill.editingReservationId)
    : undefined;

  const [step, setStep] = useState<number>(editingRes ? 4 : 0);
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [member, setMember] = useState<VipMember | null>(null);

  const [branchId, setBranchId] = useState<string>(
    editingRes?.branchId || bookingPrefill.branchId || activeBranches[0]?.id || '',
  );
  const [serviceId, setServiceId] = useState<string>(
    editingRes?.serviceId || bookingPrefill.serviceId || activeServices[0]?.id || '',
  );
  const [therapistId, setTherapistId] = useState<string>(
    editingRes?.preferredTherapistId || '',
  ); // '' = tercepat tersedia
  const [date, setDate] = useState<string>(editingRes?.date || TODAY_ISO);
  const [slotMin, setSlotMin] = useState<number>(editingRes?.scheduledMin || 960);
  const [notes, setNotes] = useState<string>(editingRes?.notes || '');
  const [confirmedRes, setConfirmedRes] = useState<Reservation | null>(null);
  const [cancelled, setCancelled] = useState<boolean>(false);

  useEffect(() => {
    if (bookingPrefill.branchId) setBranchId(bookingPrefill.branchId);
    if (bookingPrefill.serviceId) setServiceId(bookingPrefill.serviceId);
  }, [bookingPrefill.branchId, bookingPrefill.serviceId]);

  const branchTherapists = useMemo(
    () => db.therapists.filter((t) => t.isActive && t.branchId === branchId),
    [db.therapists, branchId],
  );

  const selectedService = activeServices.find((s) => s.id === serviceId) || activeServices[0];
  const selectedBranch = activeBranches.find((b) => b.id === branchId) || activeBranches[0];
  const selectedPrice = selectedService?.prices[selectedBranch?.id || ''] ?? 0;
  const tierName =
    db.membershipTiers.find((t) => t.id === member?.tierId)?.name ||
    editingRes?.tierLabel ||
    'VIP';

  const getSlotConflict = (min: number) => {
    const dur = selectedService?.durationMin || 60;
    const end = min + dur;
    const sameDay = db.reservations.filter(
      (r) =>
        r.id !== editingRes?.id &&
        r.date === date &&
        r.branchId === branchId &&
        r.status !== 'batal' &&
        r.status !== 'tidak_datang' &&
        r.status !== 'selesai',
    );
    const overlaps = (r: Reservation) => {
      const rStart = r.actualStartMin ?? r.scheduledMin;
      const rEnd = rStart + r.durationMin;
      return min < rEnd && end > rStart;
    };
    if (therapistId) {
      return sameDay.some((r) => r.therapistId === therapistId && overlaps(r));
    }
    // Fastest available: conflict only if ALL therapists busy at that time
    const busySet = new Set(sameDay.filter(overlaps).map((r) => r.therapistId).filter(Boolean));
    return branchTherapists.length > 0 && busySet.size >= branchTherapists.length;
  };

  const presetSlotList = useMemo(() => {
    const list: number[] = [];
    for (let m = 540; m <= 1080; m += 30) list.push(m);
    return list;
  }, []);
  const busyPresetSlots = useMemo(
    () => new Set(presetSlotList.filter((m) => getSlotConflict(m))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.reservations, branchId, date, therapistId, serviceId, editingRes?.id],
  );
  const allSlotsFull = SLOTS.every((m) => getSlotConflict(m));
  const selectedSlotBusy = getSlotConflict(slotMin);

  useEffect(() => {
    if (step !== 4) return;
    if (getSlotConflict(slotMin)) {
      const firstFree = SLOTS.find((m) => !getSlotConflict(m));
      if (firstFree !== undefined) setSlotMin(firstFree);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, date, therapistId, serviceId, step]);

  const handleLogin = () => {
    const clean = digitsOnly(phoneInput);
    if (!clean) {
      setAuthError('Masukkan nomor HP member VIP yang terdaftar.');
      return;
    }
    const found = db.vipMembers.find((m) => m.isActive && digitsOnly(m.phone) === clean);
    if (!found) {
      setAuthError(
        'Nomor belum terdaftar sebagai member VIP aktif. Tambahkan di menu Member & laporan atau Master Data.',
      );
      return;
    }
    setMember(found);
    setAuthError('');
    setStep(bookingPrefill.serviceId ? 3 : 1);
  };

  const handleConfirm = () => {
    if (!selectedService || !selectedBranch) return;
    if (getSlotConflict(slotMin)) {
      notify('Slot jam tersebut sudah penuh / bentrok. Pilih jam atau terapis lain.', 'err');
      return;
    }

    const qCode = editingRes?.queueCode || nextQueueCode(selectedBranch.id, date);
    const record: Reservation = {
      id: editingRes?.id || genId('res'),
      queueCode: qCode,
      date,
      branchId: selectedBranch.id,
      memberId: editingRes?.memberId || member?.id,
      customerName: editingRes?.customerName || member?.name || 'Member VIP',
      tierLabel: tierName,
      phone: editingRes?.phone || member?.phone || phoneInput,
      serviceId: selectedService.id,
      therapistId: therapistId || null,
      preferredTherapistId: therapistId || null,
      scheduledMin: slotMin,
      durationMin: selectedService.durationMin,
      price: selectedPrice,
      status: editingRes?.status || 'booked',
      actualStartMin: editingRes?.actualStartMin ?? null,
      actualEndMin: editingRes?.actualEndMin ?? null,
      arrivedOrder: editingRes?.arrivedOrder || Date.now(),
      source: editingRes?.source || 'vip_portal',
      notes: notes.trim(),
    };

    updateDb(
      (prev) => ({
        ...prev,
        reservations: editingRes
          ? prev.reservations.map((r) => (r.id === editingRes.id ? record : r))
          : [...prev.reservations, record],
      }),
      {
        module: 'Booking VIP',
        action: editingRes ? 'update' : 'create',
        detail: `${editingRes ? 'Ubah jadwal' : 'Booking baru'} ${record.queueCode} — ${record.customerName} (${selectedService.name}, ${formatDateID(date)} ${formatMinToTime(slotMin)})`,
        branchName: selectedBranch.name,
      },
    );

    setConfirmedRes(record);
    setCancelled(false);
    setBookingPrefill({});
    setStep(6);
    notify(editingRes ? 'Jadwal booking diperbarui' : `Booking berhasil (${record.queueCode})`);
  };

  const handleCancelBooking = () => {
    if (!confirmedRes) return;
    updateDb(
      (prev) => ({
        ...prev,
        reservations: prev.reservations.map((r) =>
          r.id === confirmedRes.id ? { ...r, status: 'batal' } : r,
        ),
      }),
      {
        module: 'Booking VIP',
        action: 'status',
        detail: `Member membatalkan booking ${confirmedRes.queueCode}`,
        branchName: selectedBranch?.name,
      },
    );
    setCancelled(true);
    notify(`Booking ${confirmedRes.queueCode} dibatalkan`);
  };

  const stepLabels = ['Masuk', 'Cabang', 'Layanan', 'Terapis', 'Tanggal & jam', 'Konfirmasi'];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#221A1F]">
            {editingRes ? `Ubah jadwal booking ${editingRes.queueCode}` : 'Booking antrian member VIP'}
          </h1>
          <p className="text-xs text-[#6B5F66]">
            {member
              ? `${member.name} · ${tierName}`
              : editingRes
                ? `${editingRes.customerName} · ${editingRes.tierLabel}`
                : 'Khusus member VIP aktif dengan pengecekan bentrok jadwal otomatis'}
          </p>
        </div>
        {step >= 1 && step <= 5 && (
          <div className="text-xs font-mono tabular-nums text-[#6B5F66]">
            Langkah {step} / 5
          </div>
        )}
      </div>

      {/* Progress strip */}
      {step <= 5 && (
        <div className="grid grid-cols-6 gap-1.5">
          {stepLabels.map((lbl, idx) => (
            <div key={lbl} className="space-y-1">
              <div
                className={`h-1.5 rounded-full ${
                  idx <= step ? 'bg-[#A81E55]' : 'bg-[#E4DEE1]'
                }`}
              />
              <div className="hidden text-[11px] text-[#6B5F66] sm:block">{lbl}</div>
            </div>
          ))}
        </div>
      )}

      <section className="rounded-2xl border border-[#E4DEE1] bg-white p-6">
        {step === 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#221A1F]">Masuk dengan nomor HP member</h2>
            <p className="text-sm text-[#5C4F56]">
              Terhubung langsung ke tabel Member VIP lokal. Contoh akun aktif:{' '}
              <span className="font-mono text-[#221A1F]">0812-0000-1101</span> (Platinum),{' '}
              <span className="font-mono text-[#221A1F]">0812-0000-1102</span> (Gold),{' '}
              <span className="font-mono text-[#221A1F]">0812-0000-1104</span> (Silver).
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  setAuthError('');
                }}
                onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                placeholder="Contoh: 081200001101"
                className="h-10 flex-1 min-w-[220px] rounded-lg border border-[#CFC6CB] px-3 font-mono text-sm focus:border-[#A81E55] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleLogin}
                className="rounded-lg bg-[#A81E55] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#8C1746]"
              >
                Masuk
              </button>
            </div>
            {authError && (
              <div className="flex items-start gap-2 rounded-lg border border-[#F0C8C5] bg-[#FDF1F0] p-3 text-xs text-[#9A1F18]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#221A1F]">Pilih cabang salon</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {activeBranches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setBranchId(b.id);
                    setTherapistId('');
                  }}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    branchId === b.id
                      ? 'border-[#A81E55] bg-[#FBE8EF]'
                      : 'border-[#E4DEE1] bg-white hover:border-[#A81E55]'
                  }`}
                >
                  <div className="text-sm font-bold text-[#221A1F]">Cabang {b.name}</div>
                  <div className="mt-1 text-xs text-[#6B5F66]">{b.address}</div>
                  <div className="mt-2 font-mono text-xs text-[#4A3F45]">
                    {db.therapists.filter((t) => t.isActive && t.branchId === b.id).length} terapis aktif · Buka {b.openHours}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#221A1F]">
              Pilih layanan ({selectedBranch?.name})
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {activeServices.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setServiceId(s.id)}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    serviceId === s.id
                      ? 'border-[#A81E55] bg-[#FBE8EF]'
                      : 'border-[#E4DEE1] bg-white hover:border-[#A81E55]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold text-[#221A1F]">{s.name}</div>
                    <div className="text-xs text-[#6B5F66]">{s.durationMin} menit</div>
                  </div>
                  <div className="font-mono text-xs font-semibold tabular-nums text-[#221A1F]">
                    {formatIDR(s.prices[selectedBranch?.id || ''] ?? 0)}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#221A1F]">
              Pilih terapis ({branchTherapists.length} aktif di {selectedBranch?.name})
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setTherapistId('')}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  therapistId === ''
                    ? 'border-[#A81E55] bg-[#FBE8EF]'
                    : 'border-[#E4DEE1] bg-white hover:border-[#A81E55]'
                }`}
              >
                <div className="text-sm font-bold text-[#221A1F]">Tercepat tersedia</div>
                <div className="text-xs text-[#6B5F66]">
                  Dipilihkan otomatis oleh sistem antrian
                </div>
              </button>
              {branchTherapists.map((t) => {
                const shift = db.shifts.find((s) => s.id === t.shiftId);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTherapistId(t.id)}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      therapistId === t.id
                        ? 'border-[#A81E55] bg-[#FBE8EF]'
                        : 'border-[#E4DEE1] bg-white hover:border-[#A81E55]'
                    }`}
                  >
                    <div className="text-sm font-bold text-[#221A1F]">{t.name}</div>
                    <div className="text-xs text-[#6B5F66]">
                      {t.specialty} · {shift ? `${shift.startHour}-${shift.endHour}` : '-'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-[#221A1F]">Pilih tanggal &amp; jam kunjungan</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#4A3F45]">
                  <Calendar className="h-3.5 w-3.5 text-[#A81E55]" />
                  Tanggal kunjungan
                </span>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#CFC6CB] px-3 text-sm focus:border-[#A81E55] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#4A3F45]">Catatan (opsional)</span>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: fokus pijat bahu"
                  className="h-10 w-full rounded-lg border border-[#CFC6CB] px-3 text-sm focus:border-[#A81E55] focus:outline-none"
                />
              </label>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#4A3F45]">
                <Clock className="h-3.5 w-3.5 text-[#A81E55]" />
                Slot jam tersedia ({selectedService?.durationMin} menit)
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {SLOTS.map((m) => {
                  const busy = getSlotConflict(m);
                  const active = slotMin === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      disabled={busy}
                      onClick={() => setSlotMin(m)}
                      className={`rounded-lg border px-3 py-2 font-mono text-xs font-semibold tabular-nums transition-colors ${
                        busy
                          ? 'cursor-not-allowed border-[#E4DEE1] bg-[#F5F3F4] text-[#B3A7AE] line-through'
                          : active
                            ? 'border-[#3A1230] bg-[#3A1230] text-white'
                            : 'border-[#CFC6CB] bg-white text-[#221A1F] hover:border-[#A81E55]'
                      }`}
                    >
                      {formatMinToTime(m)}
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 space-y-1.5 rounded-lg border border-[#EAE5E7] bg-[#FAF8F9] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#4A3F45]">
                    Pilih jam lewat dropdown atau ketik manual
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#221A1F]">
                    Terpilih: {formatMinToTime(slotMin)}
                  </span>
                </div>
                <TimeInput
                  valueMin={slotMin}
                  onChangeMin={setSlotMin}
                  startMin={540}
                  endMin={1080}
                  stepMin={30}
                  disabledValues={busyPresetSlots}
                  ariaLabel="Jam kunjungan booking"
                />
                {selectedSlotBusy && (
                  <p className="text-xs font-semibold text-[#9A1F18]">
                    Jam {formatMinToTime(slotMin)} bentrok dengan jadwal aktif. Pilih jam atau terapis lain.
                  </p>
                )}
              </div>
              <p className="mt-2 text-xs text-[#6B5F66]">
                Slot bertanda coret sudah terisi/bentrok dengan jadwal aktif di Papan Antrian.
              </p>
              {allSlotsFull && selectedSlotBusy && (
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-[#F0C8C5] bg-[#FDF1F0] px-3 py-2 text-xs font-semibold text-[#9A1F18]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Semua slot pada tanggal dan terapis ini sudah penuh. Pilih tanggal atau terapis lain.</span>
                </div>
              )}
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#221A1F]">Periksa ringkasan booking</h2>
            <dl className="divide-y divide-[#EFEBED] rounded-xl border border-[#E4DEE1]">
              {[
                ['Member VIP', `${editingRes?.customerName || member?.name || '-'} (${tierName})`],
                ['Cabang', selectedBranch?.name || '-'],
                ['Layanan', `${selectedService?.name || '-'} (${selectedService?.durationMin || 0} menit)`],
                [
                  'Terapis',
                  therapistId
                    ? branchTherapists.find((t) => t.id === therapistId)?.name || '-'
                    : 'Tercepat tersedia',
                ],
                ['Jadwal', `${formatDateID(date)}, pukul ${formatMinToTime(slotMin)}`],
                ['Estimasi harga', formatIDR(selectedPrice)],
                ['Catatan', notes.trim() || '-'],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <dt className="text-[#6B5F66]">{k}</dt>
                  <dd className="text-right font-semibold text-[#221A1F] tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {step === 6 && confirmedRes && (
          <div className="space-y-4 text-center">
            <CheckCircle2
              className={`mx-auto h-10 w-10 ${cancelled ? 'text-[#8F8289]' : 'text-[#0B574A]'}`}
            />
            <h2 className="text-xl font-bold text-[#221A1F]">
              {cancelled ? 'Booking dibatalkan' : 'Booking berhasil dikonfirmasi'}
            </h2>
            <div className="mx-auto max-w-sm rounded-xl border border-[#E4DEE1] bg-[#FAF8F9] p-4">
              <div className="text-xs text-[#6B5F66]">Nomor antrian</div>
              <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#A81E55]">
                {confirmedRes.queueCode}
              </div>
              <div className="mt-2 text-xs text-[#4A3F45]">
                {selectedBranch?.name} · {formatDateID(confirmedRes.date)} ·{' '}
                {formatMinToTime(confirmedRes.scheduledMin)}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {!cancelled && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setBookingPrefill({ editingReservationId: confirmedRes.id });
                      setStep(4);
                    }}
                    className="rounded-lg border border-[#CFC6CB] bg-white px-4 py-2 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55]"
                  >
                    Ubah jadwal
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelBooking}
                    className="rounded-lg border border-[#E6B8B5] bg-white px-4 py-2 text-xs font-semibold text-[#9A1F18] hover:bg-[#FDF1F0]"
                  >
                    Batalkan booking
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onDoneGoQueue}
                className="rounded-lg bg-[#3A1230] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2B0C23]"
              >
                {doneLabel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmedRes(null);
                  setCancelled(false);
                  setBookingPrefill({});
                  setStep(1);
                }}
                className="rounded-lg bg-[#A81E55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8C1746]"
              >
                Booking lagi
              </button>
            </div>
          </div>
        )}

        {/* Footer step controls */}
        {step >= 1 && step <= 5 && (
          <div className="mt-6 flex items-center justify-between border-t border-[#EFEBED] pt-4">
            <button
              type="button"
              onClick={() => setStep((prev) => Math.max(editingRes ? 4 : 0, prev - 1))}
              className="rounded-lg border border-[#CFC6CB] bg-white px-4 py-2 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55]"
            >
              Kembali
            </button>
            <button
              type="button"
              disabled={step === 4 && selectedSlotBusy}
              onClick={() => {
                if (step === 5) handleConfirm();
                else setStep((prev) => prev + 1);
              }}
              className="rounded-lg bg-[#A81E55] px-5 py-2 text-xs font-semibold text-white hover:bg-[#8C1746] disabled:opacity-40"
            >
              {step === 5 ? (editingRes ? 'Simpan perubahan' : 'Konfirmasi booking') : 'Lanjut'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
