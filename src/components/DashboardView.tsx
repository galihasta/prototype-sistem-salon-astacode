import { useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import type { ModuleKey } from '../types/erp';
import { formatIDR, TODAY_ISO } from '../utils/export';

interface DashboardViewProps {
  onNavigate: (mod: ModuleKey) => void;
}

export function DashboardView({ onNavigate }: DashboardViewProps) {
  const { db, currentUserId } = useErpStore();
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>(TODAY_ISO);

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

  const metrics = useMemo(() => {
    const scopeRes = db.reservations.filter(
      (r) =>
        r.date === dateFilter && (branchFilter === 'all' || r.branchId === branchFilter),
    );
    const total = scopeRes.length;
    const selesai = scopeRes.filter((r) => r.status === 'selesai').length;
    const noShow = scopeRes.filter((r) => r.status === 'tidak_datang').length;
    const waiting = scopeRes.filter((r) => r.status === 'checkin').length;

    const activeTherapists = db.therapists.filter(
      (t) => t.isActive && (branchFilter === 'all' || t.branchId === branchFilter),
    );
    const totalShiftMin = activeTherapists.length * 480; // 8 jam per shift
    const filledMin = scopeRes
      .filter((r) => r.status === 'dilayani' || r.status === 'selesai')
      .reduce((acc, r) => acc + (r.actualEndMin && r.actualStartMin ? Math.max(10, r.actualEndMin - r.actualStartMin) : r.durationMin), 0);
    const util = totalShiftMin > 0 ? Math.min(100, Math.round((filledMin / totalShiftMin) * 100)) : 0;

    // Revenue from journals on selected date (including draft indicator)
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

    return { total, selesai, noShow, waiting, util, revenue, draftCount, hours, maxHour };
  }, [db, branchFilter, dateFilter]);

  const branchRows = useMemo(() => {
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
      return {
        id: b.id,
        name: b.name,
        booking: res.length,
        selesai: selesaiRes.length,
        noShow: res.filter((r) => r.status === 'tidak_datang').length,
        util,
        avgDur,
      };
    });
  }, [activeBranches, db.reservations, db.therapists, dateFilter]);

  const topServices = useMemo(() => {
    const scopeRes = db.reservations.filter(
      (r) =>
        r.status !== 'batal' && (branchFilter === 'all' || r.branchId === branchFilter),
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
    const maxN = Math.max(1, list[0]?.n || 1);
    return list.map((item) => ({ ...item, pct: Math.round((item.n / maxN) * 100) }));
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
    const items: { label: string; title: string; detail: string; target: ModuleKey; tone: string }[] = [
      {
        label: 'Antrian',
        title: `${metrics.waiting} member menunggu dilayani`,
        detail: 'Siap dipanggil pada papan antrian terapis',
        target: 'reservasi',
        tone: 'text-[#8C5300]',
      },
      {
        label: 'KPI',
        title: `${pendingKpi} tugas menunggu penilaian`,
        detail: 'Sudah dikirim tim untuk review skor KPI',
        target: 'kpi',
        tone: 'text-[#8C1746]',
      },
      {
        label: 'Tugas',
        title: `${overdueTasks} tugas melewati tenggat`,
        detail: 'Periksa progres Kanban dan tindak lanjut',
        target: 'tugas',
        tone: 'text-[#9A1F18]',
      },
      {
        label: 'Akuntansi',
        title: `${draftJournals} jurnal masih berstatus draf`,
        detail: 'Posting seluruh jurnal sebelum tutup buku periode',
        target: 'akuntansi',
        tone: 'text-[#1B4B91]',
      },
    ];
    return items;
  }, [db.journals, db.tasks, branchFilter, metrics.waiting]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#221A1F]">
            Dashboard ringkasan cabang
          </h1>
          <p className="mt-1 text-xs text-[#6B5F66]">
            Data dihitung langsung dari database lokal reservasi, tugas HRD, dan jurnal akuntansi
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
              Semua cabang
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
            aria-label="Tanggal ringkasan"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-medium text-[#221A1F] focus:border-[#A81E55] focus:outline-none"
          />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-[#E4DEE1] bg-white p-4">
          <div className="text-xs font-medium text-[#6B5F66]">Booking tanggal ini</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#221A1F]">
            {metrics.total}
          </div>
          <div className="mt-1 text-xs text-[#7D7178]">Member VIP &amp; walk-in</div>
        </div>
        <div className="rounded-xl border border-[#E4DEE1] bg-white p-4">
          <div className="text-xs font-medium text-[#6B5F66]">Sudah selesai</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0B574A]">
            {metrics.selesai}
          </div>
          <div className="mt-1 text-xs text-[#7D7178]">Masuk recap harian terapis</div>
        </div>
        <div className="rounded-xl border border-[#E4DEE1] bg-white p-4">
          <div className="text-xs font-medium text-[#6B5F66]">Tidak datang</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#9A1F18]">
            {metrics.noShow}
          </div>
          <div className="mt-1 text-xs text-[#7D7178]">Perlu konfirmasi ulang</div>
        </div>
        <div className="rounded-xl border border-[#E4DEE1] bg-white p-4">
          <div className="text-xs font-medium text-[#6B5F66]">Utilisasi terapis</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#221A1F]">
            {metrics.util}%
          </div>
          <div className="mt-1 text-xs text-[#7D7178]">Jam terisi / jam shift aktif</div>
        </div>
        <div className="rounded-xl border border-[#E4DEE1] bg-white p-4">
          <div className="text-xs font-medium text-[#6B5F66]">Pendapatan jurnal</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#221A1F]">
            {formatIDR(metrics.revenue)}
          </div>
          <div className="mt-1 text-xs text-[#7D7178]">
            {metrics.draftCount > 0
              ? `Termasuk ${metrics.draftCount} draf hari ini`
              : 'Seluruh jurnal diposting'}
          </div>
        </div>
      </div>

      {/* Middle Row: Hourly Chart + Action Alerts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-[#E4DEE1] bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#221A1F]">Kepadatan antrian per jam</h2>
              <p className="text-xs text-[#6B5F66]">
                Distribusi jadwal layanan pukul 09.00 - 17.00
              </p>
            </div>
            <span className="font-mono text-xs text-[#6B5F66] tabular-nums">
              {dateFilter}
            </span>
          </div>
          <div className="mt-6 flex h-44 items-end gap-3 border-b border-[#EAE5E7] pb-2">
            {metrics.hours.map((h) => {
              const heightPct = h.count > 0 ? Math.max(12, Math.round((h.count / metrics.maxHour) * 100)) : 4;
              const busy = h.count / metrics.maxHour >= 0.5 && h.count > 0;
              return (
                <div key={h.hour} className="flex flex-1 flex-col items-center justify-end gap-1.5 h-full">
                  <span className="font-mono text-xs font-medium tabular-nums text-[#4A3F45]">
                    {h.count}
                  </span>
                  <div className="w-full max-w-[44px] flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-md transition-colors ${
                        h.count === 0
                          ? 'bg-[#EFEBED]'
                          : busy
                            ? 'bg-[#A81E55]'
                            : 'bg-[#CFAAB9]'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-3">
            {metrics.hours.map((h) => (
              <div
                key={h.hour}
                className="flex-1 text-center font-mono text-[11px] tabular-nums text-[#6B5F66]"
              >
                {h.hour}.00
              </div>
            ))}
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

      {/* Bottom Row: Branch Comparison + Top Services */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-[#E4DEE1] bg-white p-5 lg:col-span-2">
          <h2 className="text-sm font-bold text-[#221A1F]">Perbandingan antar cabang</h2>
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
                {branchRows.map((row) => (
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
        </section>

        <section className="rounded-xl border border-[#E4DEE1] bg-white p-5">
          <h2 className="text-sm font-bold text-[#221A1F]">Layanan paling diminati</h2>
          <p className="text-xs text-[#6B5F66]">Berdasarkan seluruh riwayat reservasi aktif</p>
          <div className="mt-4 space-y-3">
            {topServices.length === 0 ? (
              <p className="text-xs text-[#6B5F66]">Belum ada data reservasi untuk cabang ini.</p>
            ) : (
              topServices.map((s) => (
                <div key={s.name}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#221A1F]">{s.name}</span>
                    <span className="font-mono tabular-nums text-[#6B5F66]">{s.n} kunjungan</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEBED]">
                    <div
                      className="h-full rounded-full bg-[#A81E55]"
                      style={{ width: `${s.pct}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
