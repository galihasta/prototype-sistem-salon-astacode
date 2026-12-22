import { useMemo, useState } from 'react';
import { Plus, Search, Download, Printer, Edit3, Trash2 } from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import type { VipMember } from '../types/erp';
import {
  exportToExcel,
  formatDateID,
  formatMinToTime,
  genId,
  TODAY_ISO,
} from '../utils/export';
import { Modal, ConfirmDialog } from './Modal';

export function MemberView() {
  const { db, updateDb, getAccess, notify } = useErpStore();
  const canEdit = getAccess('member') === 'full';
  const activeBranches = db.branches.filter((b) => b.isActive);
  const activeTiers = db.membershipTiers.filter((t) => t.isActive);

  const [tierFilter, setTierFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('2026-11-01');
  const [dateTo, setDateTo] = useState<string>('2026-12-31');
  const [search, setSearch] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string>(db.vipMembers[0]?.id || '');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<VipMember | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VipMember | null>(null);

  const [fName, setFName] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fTierId, setFTierId] = useState('');
  const [fBranchId, setFBranchId] = useState('');
  const [fEmail, setFEmail] = useState('');
  const [fNotes, setFNotes] = useState('');

  // Filtered reservation report metrics
  const reportRes = useMemo(() => {
    return db.reservations.filter(
      (r) =>
        r.date >= dateFrom &&
        r.date <= dateTo &&
        (branchFilter === 'all' || r.branchId === branchFilter),
    );
  }, [db.reservations, branchFilter, dateFrom, dateTo]);

  const reportStats = useMemo(() => {
    const total = reportRes.length;
    const selesai = reportRes.filter((r) => r.status === 'selesai').length;
    const batal = reportRes.filter((r) => r.status === 'batal').length;
    const noShow = reportRes.filter((r) => r.status === 'tidak_datang').length;
    const pct = (n: number) => (total ? `${Math.round((n / total) * 100)}%` : '0%');
    return { total, selesai, batal, noShow, pctSelesai: pct(selesai), pctNoShow: pct(noShow) };
  }, [reportRes]);

  const memberRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.vipMembers
      .filter((m) => {
        if (tierFilter !== 'all' && m.tierId !== tierFilter) return false;
        if (branchFilter !== 'all' && m.branchId !== branchFilter) return false;
        if (q && !`${m.name} ${m.phone} ${m.email || ''}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .map((m) => {
        const visits = db.reservations.filter(
          (r) =>
            (r.memberId === m.id || (r.phone && r.phone === m.phone)) &&
            r.date >= dateFrom &&
            r.date <= dateTo,
        );
        const done = visits.filter((v) => v.status === 'selesai');
        const sorted = [...visits].sort((a, b) => b.date.localeCompare(a.date));
        const svcCounts = new Map<string, number>();
        const thCounts = new Map<string, number>();
        visits.forEach((v) => {
          svcCounts.set(v.serviceId, (svcCounts.get(v.serviceId) || 0) + 1);
          if (v.therapistId) thCounts.set(v.therapistId, (thCounts.get(v.therapistId) || 0) + 1);
        });
        const favSvcId = [...svcCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
        const favThId = [...thCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
        return {
          member: m,
          tierName: db.membershipTiers.find((t) => t.id === m.tierId)?.name || 'VIP',
          branchName: db.branches.find((b) => b.id === m.branchId)?.name || '-',
          totalVisits: visits.length,
          doneVisits: done.length,
          lastDate: sorted[0]?.date || '-',
          favService: db.services.find((s) => s.id === favSvcId)?.name || '-',
          favTherapist: db.therapists.find((t) => t.id === favThId)?.name || '-',
          history: sorted,
        };
      });
  }, [db, tierFilter, branchFilter, search, dateFrom, dateTo]);

  const selectedRow =
    memberRows.find((r) => r.member.id === selectedId) || memberRows[0] || null;

  const openCreate = () => {
    setEditing(null);
    setFName('');
    setFPhone('');
    setFTierId(activeTiers[0]?.id || 'tier-gold');
    setFBranchId(activeBranches[0]?.id || 'cab-dad');
    setFEmail('');
    setFNotes('');
    setFormOpen(true);
  };

  const openEdit = (m: VipMember) => {
    setEditing(m);
    setFName(m.name);
    setFPhone(m.phone);
    setFTierId(m.tierId);
    setFBranchId(m.branchId);
    setFEmail(m.email || '');
    setFNotes(m.notes || '');
    setFormOpen(true);
  };

  const saveMember = () => {
    if (!fName.trim() || !fPhone.trim()) {
      notify('Nama member dan nomor HP wajib diisi.', 'err');
      return;
    }
    if (editing) {
      updateDb(
        (prev) => ({
          ...prev,
          vipMembers: prev.vipMembers.map((m) =>
            m.id === editing.id
              ? {
                  ...m,
                  name: fName.trim(),
                  phone: fPhone.trim(),
                  tierId: fTierId,
                  branchId: fBranchId,
                  email: fEmail.trim(),
                  notes: fNotes.trim(),
                }
              : m,
          ),
        }),
        {
          module: 'Member VIP',
          action: 'update',
          detail: `Ubah data member VIP ${fName.trim()} (${fPhone.trim()})`,
          branchName: db.branches.find((b) => b.id === fBranchId)?.name,
        },
      );
      notify(`Data ${fName.trim()} diperbarui`);
    } else {
      const created: VipMember = {
        id: genId('mem'),
        name: fName.trim(),
        phone: fPhone.trim(),
        tierId: fTierId,
        branchId: fBranchId,
        email: fEmail.trim(),
        notes: fNotes.trim(),
        joinedAt: TODAY_ISO,
        isActive: true,
      };
      updateDb(
        (prev) => ({ ...prev, vipMembers: [created, ...prev.vipMembers] }),
        {
          module: 'Member VIP',
          action: 'create',
          detail: `Tambah member VIP ${created.name} (${created.phone})`,
          branchName: db.branches.find((b) => b.id === fBranchId)?.name,
        },
      );
      setSelectedId(created.id);
      notify(`Member VIP ${created.name} ditambahkan dan langsung bisa login di Booking`);
    }
    setFormOpen(false);
  };

  const handleExportExcel = () => {
    exportToExcel(
      `Laporan-Member-Reservasi-${dateFrom}_${dateTo}.xlsx`,
      'Member VIP',
      memberRows.map((r) => ({
        Nama: r.member.name,
        NoHP: r.member.phone,
        TipeMembership: r.tierName,
        CabangFavorit: r.branchName,
        TotalReservasi: r.totalVisits,
        Selesai: r.doneVisits,
        TerakhirDatang: r.lastDate,
        LayananFavorit: r.favService,
        TerapisFavorit: r.favTherapist,
        Status: r.member.isActive ? 'Aktif' : 'Nonaktif',
      })),
      [
        {
          name: 'Laporan Reservasi',
          rows: reportRes.map((r) => ({
            KodeAntrian: r.queueCode,
            Tanggal: r.date,
            Cabang: db.branches.find((b) => b.id === r.branchId)?.name || '-',
            Pelanggan: r.customerName,
            Tier: r.tierLabel,
            Layanan: db.services.find((s) => s.id === r.serviceId)?.name || '-',
            Terapis: db.therapists.find((t) => t.id === r.therapistId)?.name || '-',
            Jam: formatMinToTime(r.scheduledMin),
            Harga: r.price,
            Status: r.status,
          })),
        },
      ],
    );
    notify('File Excel (.xlsx) berhasil diunduh');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#221A1F]">
            Member VIP &amp; laporan reservasi
          </h1>
          <p className="mt-1 text-xs text-[#6B5F66]">
            Data member tersinkron ke halaman Booking VIP dan Master Data · Riwayat dihitung langsung dari reservasi
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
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
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55] whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak PDF
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#A81E55] px-3.5 text-xs font-semibold text-white hover:bg-[#8C1746] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Member VIP
            </button>
          )}
        </div>
      </div>

      {/* Report summary strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E4DEE1] bg-white p-4">
          <div className="text-xs text-[#6B5F66]">Total reservasi periode</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#221A1F]">
            {reportStats.total}
          </div>
          <div className="text-xs text-[#7D7178]">
            {formatDateID(dateFrom)} - {formatDateID(dateTo)}
          </div>
        </div>
        <div className="rounded-xl border border-[#E4DEE1] bg-white p-4">
          <div className="text-xs text-[#6B5F66]">Selesai dilayani</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0B574A]">
            {reportStats.selesai}
          </div>
          <div className="text-xs text-[#7D7178]">{reportStats.pctSelesai} dari total</div>
        </div>
        <div className="rounded-xl border border-[#E4DEE1] bg-white p-4">
          <div className="text-xs text-[#6B5F66]">Tidak datang</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#9A1F18]">
            {reportStats.noShow}
          </div>
          <div className="text-xs text-[#7D7178]">{reportStats.pctNoShow} dari total</div>
        </div>
        <div className="rounded-xl border border-[#E4DEE1] bg-white p-4">
          <div className="text-xs text-[#6B5F66]">Dibatalkan</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#4A3F45]">
            {reportStats.batal}
          </div>
          <div className="text-xs text-[#7D7178]">Total member VIP: {db.vipMembers.length}</div>
        </div>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E4DEE1] bg-white p-3 no-print">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8F8289]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, nomor HP, atau email..."
            className="h-9 w-full rounded-lg border border-[#CFC6CB] pl-9 pr-3 text-xs focus:border-[#A81E55] focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter tipe membership"
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value)}
          className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-medium"
        >
          <option value="all">Semua tier</option>
          {db.membershipTiers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter cabang"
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
      </div>

      {/* Table + Visit History */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-[#E4DEE1] bg-white xl:col-span-8">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#CFC6CB] bg-[#FAF8F9] text-[#6B5F66]">
                  <th className="px-4 py-2.5 font-semibold">Member</th>
                  <th className="px-3 py-2.5 font-semibold">Tier</th>
                  <th className="px-3 py-2.5 font-semibold">Cabang</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Kunjungan</th>
                  <th className="px-3 py-2.5 font-semibold">Terakhir</th>
                  <th className="px-3 py-2.5 text-right font-semibold no-print">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBED]">
                {memberRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#6B5F66]">
                      Tidak ada member yang cocok dengan filter.
                    </td>
                  </tr>
                ) : (
                  memberRows.map((row) => {
                    const active = selectedRow?.member.id === row.member.id;
                    return (
                      <tr
                        key={row.member.id}
                        onClick={() => setSelectedId(row.member.id)}
                        className={`cursor-pointer transition-colors ${
                          active ? 'bg-[#FBF3F6]' : 'hover:bg-[#FAF8F9]'
                        }`}
                      >
                        <td className="px-4 py-2.5">
                          <div className="font-bold text-[#221A1F]">{row.member.name}</div>
                          <div className="font-mono text-[11px] text-[#6B5F66]">
                            {row.member.phone}
                            {!row.member.isActive ? ' · Nonaktif' : ''}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[#8C1746]">{row.tierName}</td>
                        <td className="px-3 py-2.5">{row.branchName}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {row.totalVisits} ({row.doneVisits} selesai)
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums">
                          {row.lastDate === '-' ? '-' : formatDateID(row.lastDate)}
                        </td>
                        <td
                          className="px-3 py-2.5 text-right no-print"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canEdit && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEdit(row.member)}
                                className="rounded p-1.5 text-[#5C4F56] hover:bg-[#EFEBED] hover:text-[#221A1F]"
                                aria-label={`Edit ${row.member.name}`}
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(row.member)}
                                className="rounded p-1.5 text-[#9A1F18] hover:bg-[#FDF1F0]"
                                aria-label={`Hapus ${row.member.name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="rounded-xl border border-[#E4DEE1] bg-white p-5 xl:col-span-4">
          <h2 className="text-sm font-bold text-[#221A1F]">Riwayat kunjungan member</h2>
          {!selectedRow ? (
            <p className="mt-3 text-xs text-[#6B5F66]">Pilih salah satu member pada tabel.</p>
          ) : (
            <div className="mt-3 space-y-4">
              <div className="border-b border-[#EFEBED] pb-3">
                <div className="text-xs font-semibold text-[#A81E55]">
                  {selectedRow.tierName} · {selectedRow.branchName}
                </div>
                <div className="text-lg font-bold text-[#221A1F]">{selectedRow.member.name}</div>
                <div className="mt-1 text-xs text-[#6B5F66]">
                  Layanan favorit: <span className="font-semibold text-[#221A1F]">{selectedRow.favService}</span>
                  <br />
                  Terapis favorit: <span className="font-semibold text-[#221A1F]">{selectedRow.favTherapist}</span>
                </div>
              </div>
              <div className="space-y-2">
                {selectedRow.history.length === 0 ? (
                  <p className="text-xs text-[#6B5F66]">
                    Belum ada riwayat kunjungan pada rentang tanggal yang dipilih.
                  </p>
                ) : (
                  selectedRow.history.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-start justify-between gap-2 border-b border-[#F2EEF0] pb-2 text-xs last:border-0"
                    >
                      <div>
                        <div className="font-bold text-[#221A1F]">
                          {db.services.find((s) => s.id === v.serviceId)?.name || '-'}
                        </div>
                        <div className="text-[#6B5F66]">
                          {formatDateID(v.date)} · {formatMinToTime(v.scheduledMin)} ·{' '}
                          {db.therapists.find((t) => t.id === v.therapistId)?.name || 'Tercepat'}
                        </div>
                      </div>
                      <span
                        className={`font-semibold whitespace-nowrap ${
                          v.status === 'selesai'
                            ? 'text-[#0B574A]'
                            : v.status === 'batal' || v.status === 'tidak_datang'
                              ? 'text-[#9A1F18]'
                              : 'text-[#1B4B91]'
                        }`}
                      >
                        {v.status === 'tidak_datang' ? 'Tidak datang' : v.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Add/Edit VIP Member Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit member ${editing.name}` : 'Tambah member VIP baru'}
        subtitle="Member baru langsung dapat login di halaman Booking VIP"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Nama lengkap</span>
            <input
              type="text"
              value={fName}
              onChange={(e) => setFName(e.target.value)}
              placeholder="Contoh: Ibu Kartika"
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Nomor HP (untuk login VIP)</span>
            <input
              type="text"
              value={fPhone}
              onChange={(e) => setFPhone(e.target.value)}
              placeholder="0812-0000-1199"
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 font-mono text-xs"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Tipe membership</span>
            <select
              value={fTierId}
              onChange={(e) => setFTierId(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-2.5 text-xs"
            >
              {activeTiers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#4A3F45]">Cabang favorit</span>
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
          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-[#4A3F45]">Email (opsional)</span>
            <input
              type="email"
              value={fEmail}
              onChange={(e) => setFEmail(e.target.value)}
              placeholder="nama@mail.id"
              className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-[#4A3F45]">Catatan preferensi</span>
            <input
              type="text"
              value={fNotes}
              onChange={(e) => setFNotes(e.target.value)}
              placeholder="Contoh: sensitif aroma tertentu"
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
            onClick={saveMember}
            className="rounded-lg bg-[#A81E55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8C1746]"
          >
            {editing ? 'Simpan perubahan' : 'Tambahkan member'}
          </button>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus member VIP"
        message={`Hapus ${deleteTarget?.name} dari daftar member VIP?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          updateDb(
            (prev) => ({
              ...prev,
              vipMembers: prev.vipMembers.filter((m) => m.id !== deleteTarget.id),
            }),
            {
              module: 'Member VIP',
              action: 'delete',
              detail: `Hapus member VIP ${deleteTarget.name}`,
            },
          );
          setDeleteTarget(null);
          notify('Member VIP dihapus');
        }}
      />
    </div>
  );
}
