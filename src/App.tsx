import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  CalendarClock,
  Users,
  BookmarkCheck,
  KanbanSquare,
  Award,
  BookOpen,
  Settings,
  Menu,
  X,
  ShieldAlert,
  UserCheck,
  ArrowLeft,
  ExternalLink,
} from 'lucide-react';
import { ErpProvider, useErpStore } from './store/useErpStore';
import type { ModuleKey } from './types/erp';
import { DashboardView } from './components/DashboardView';
import { MonitoringPusatView } from './components/MonitoringPusatView';
import { ReservasiView } from './components/ReservasiView';
import { MemberView } from './components/MemberView';
import { PortalView } from './components/PortalView';
import { BookingView } from './components/BookingView';
import { TugasView } from './components/TugasView';
import { KpiView } from './components/KpiView';
import { AkuntansiView } from './components/AkuntansiView';
import { MasterDataView } from './components/MasterDataView';

type AppSurface = 'site' | 'site-booking' | 'erp';

interface NavGroup {
  title: string;
  items: { key: ModuleKey; label: string; icon: typeof LayoutDashboard }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Ringkasan',
    items: [
      { key: 'dashboard', label: 'Dashboard cabang', icon: LayoutDashboard },
      { key: 'pusat', label: 'Monitoring Pusat', icon: Building2 },
    ],
  },
  {
    title: 'Reservasi & Member',
    items: [
      { key: 'reservasi', label: 'Papan antrian', icon: CalendarClock },
      { key: 'member', label: 'Member & laporan', icon: Users },
      { key: 'booking', label: 'Booking VIP', icon: BookmarkCheck },
    ],
  },
  {
    title: 'HRD',
    items: [
      { key: 'tugas', label: 'Tugas Kanban', icon: KanbanSquare },
      { key: 'kpi', label: 'KPI & recap harian', icon: Award },
    ],
  },
  {
    title: 'Keuangan',
    items: [{ key: 'akuntansi', label: 'Akuntansi', icon: BookOpen }],
  },
  {
    title: 'Sistem',
    items: [{ key: 'master', label: 'Master data & akses', icon: Settings }],
  },
];

const MODULE_LABELS: Record<ModuleKey, string> = {
  dashboard: 'Dashboard cabang',
  pusat: 'Monitoring Pusat',
  reservasi: 'Papan antrian',
  member: 'Member & laporan',
  portal: 'Website Sheren',
  booking: 'Booking VIP',
  tugas: 'Tugas Kanban',
  kpi: 'KPI & recap harian',
  akuntansi: 'Akuntansi',
  master: 'Master data & akses',
};

const VALID_ERP_MODULES: ModuleKey[] = [
  'dashboard',
  'pusat',
  'reservasi',
  'member',
  'booking',
  'tugas',
  'kpi',
  'akuntansi',
  'master',
];

function parseRoute(): { surface: AppSurface; module?: ModuleKey } {
  const hash = window.location.hash.toLowerCase();
  const path = window.location.pathname.toLowerCase();

  if (hash.startsWith('#/website') || hash.startsWith('#/sheren') || hash.startsWith('#/umum')) {
    return { surface: 'site' };
  }
  if (hash.startsWith('#/booking')) return { surface: 'site-booking' };
  if (hash.startsWith('#/erp')) {
    const seg = hash.replace(/^#\/erp\/?/, '').split(/[/?]/)[0] as ModuleKey;
    return {
      surface: 'erp',
      module: VALID_ERP_MODULES.includes(seg) ? seg : 'dashboard',
    };
  }

  if (path.startsWith('/website') || path.startsWith('/sheren') || path.startsWith('/umum')) {
    return { surface: 'site' };
  }
  if (path.startsWith('/booking')) return { surface: 'site-booking' };
  if (path.startsWith('/erp')) {
    const seg = path.replace(/^\/erp\/?/, '').split(/[/?]/)[0] as ModuleKey;
    return {
      surface: 'erp',
      module: VALID_ERP_MODULES.includes(seg) ? seg : 'dashboard',
    };
  }

  // Akses utama (/) langsung ke Dashboard Staf (ERP)
  return { surface: 'erp', module: 'dashboard' };
}

function ErpShell() {
  const {
    db,
    currentUserId,
    setCurrentUserId,
    getAccess,
    setBookingPrefill,
    toast,
  } = useErpStore();

  const initialRoute = parseRoute();
  const [surface, setSurface] = useState<AppSurface>(initialRoute.surface);
  const [active, setActive] = useState<ModuleKey>(initialRoute.module || 'dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navigateSurface = (next: AppSurface, nextModule?: ModuleKey) => {
    const targetMod = nextModule || active;
    setSurface(next);
    if (nextModule) setActive(nextModule);
    setMobileNavOpen(false);
    const nextHash =
      next === 'site'
        ? '#/website'
        : next === 'site-booking'
          ? '#/booking'
          : targetMod === 'dashboard'
            ? '#/erp'
            : `#/erp/${targetMod}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const onHashChange = () => {
      const r = parseRoute();
      setSurface(r.surface);
      if (r.module) setActive(r.module);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const currentUser = db.users.find((u) => u.id === currentUserId) || db.users[0];
  const currentRole = db.roles.find((r) => r.id === currentUser?.roleId);
  const accessLevel = getAccess(active);

  const handleNavigate = (mod: ModuleKey) => {
    if (mod === 'portal') {
      navigateSurface('site');
      return;
    }
    if (mod !== 'booking') setBookingPrefill({});
    setActive(mod);
    setMobileNavOpen(false);
    const nextHash = mod === 'dashboard' ? '#/erp' : `#/erp/${mod}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
    window.scrollTo({ top: 0 });
  };

  const openPublicBooking = (prefill?: { branchId?: string; serviceId?: string }) => {
    setBookingPrefill(prefill || {});
    navigateSurface('site-booking');
  };

  const toastNode = toast ? (
    <div
      className={`fixed right-4 bottom-4 z-50 rounded-lg px-4 py-2.5 text-xs font-semibold text-white shadow-sm no-print ${
        toast.type === 'err'
          ? 'bg-[#9A1F18]'
          : toast.type === 'warn'
            ? 'bg-[#8C5300]'
            : 'bg-[#3A1230]'
      }`}
      role="status"
    >
      {toast.text}
    </div>
  ) : null;

  // 1) COMPLETELY SEPARATE STANDALONE LANDING PAGE (zero ERP/dashboard chrome)
  if (surface === 'site') {
    return (
      <>
        <PortalView
          onOpenBooking={openPublicBooking}
          onEnterErp={() => navigateSurface('erp')}
        />
        {toastNode}
      </>
    );
  }

  // 2) STANDALONE CUSTOMER BOOKING PAGE (matching salon header, zero ERP sidebar)
  if (surface === 'site-booking') {
    return (
      <div className="min-h-screen bg-[#FFF7F9] text-[#2D1823]">
        <header className="sticky top-0 z-30 border-b border-[#F2D5DF] bg-[#FFF7F9]/95 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-6">
            <button
              type="button"
              onClick={() => navigateSurface('site')}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#644151] transition-colors hover:text-[#A8295C] whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke beranda
            </button>
            <button
              type="button"
              onClick={() => navigateSurface('site')}
              className="text-2xl font-semibold tracking-tight text-[#4A142D] whitespace-nowrap"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Sheren Beautycentre
            </button>
            <button
              type="button"
              onClick={() => navigateSurface('erp')}
              className="text-xs font-medium text-[#7A5466] hover:text-[#4A142D] whitespace-nowrap"
            >
              Akses Staf
            </button>
          </div>
        </header>

        <main className="salon-panel-fade mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-10">
          <BookingView
            onDoneGoQueue={() => navigateSurface('site')}
            doneLabel="Kembali ke beranda Sheren"
          />
        </main>
        {toastNode}
      </div>
    );
  }

  // 3) INTERNAL ERP DASHBOARD (completely separated from public landing page)
  return (
    <div className="flex min-h-screen bg-[#F6F4F5] text-[#221A1F]">
      {/* Mobile overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/45 lg:hidden no-print"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col bg-[#3A1230] text-[#F3E6EE] transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap">
            ERP Salon
          </span>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded p-1 text-white/80 hover:bg-white/10 lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((grp) => (
            <div key={grp.title} className="space-y-1">
              <div className="px-2.5 text-[11px] font-semibold text-[#C8A8BA]">
                {grp.title}
              </div>
              {grp.items.map((item) => {
                const Icon = item.icon;
                const level = getAccess(item.key);
                const isActive = active === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNavigate(item.key)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#F7DCE7] text-[#3A1230]'
                        : level === 'none'
                          ? 'text-[#A68899] hover:bg-white/5'
                          : 'text-[#F3E6EE] hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {level === 'none' && (
                      <span className="text-[10px] font-normal opacity-80">Terkunci</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Active session / Role switcher */}
        <div className="border-t border-white/10 p-3 space-y-2">
          <div className="flex items-center gap-1.5 px-1 text-[11px] font-medium text-[#D6BAC9]">
            <UserCheck className="h-3.5 w-3.5" />
            <span>Simulasi login staf (RBAC)</span>
          </div>
          <select
            aria-label="Pilih akun staf aktif"
            value={currentUserId}
            onChange={(e) => setCurrentUserId(e.target.value)}
            className="h-9 w-full rounded-lg border border-white/20 bg-[#2C0C24] px-2.5 text-xs font-semibold text-white focus:border-[#F29AB8] focus:outline-none"
          >
            {db.users.map((u) => {
              const r = db.roles.find((x) => x.id === u.roleId)?.name || '';
              return (
                <option key={u.id} value={u.id}>
                  {u.name} — {r}
                </option>
              );
            })}
          </select>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[#E4DEE1] bg-white px-4 lg:px-6 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-md border border-[#E4DEE1] p-1.5 text-[#221A1F] lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="truncate text-sm">
              <span className="text-[#6B5F66]">ERP Salon</span>
              <span className="mx-2 text-[#CFC6CB]">/</span>
              <span className="font-bold text-[#221A1F]">{MODULE_LABELS[active]}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-xs">
            <span className="hidden text-[#6B5F66] sm:inline">
              {currentUser?.name} · {currentRole?.name} ·{' '}
              <span className="font-semibold text-[#221A1F]">
                {accessLevel === 'full'
                  ? 'Akses penuh'
                  : accessLevel === 'view'
                    ? 'Hanya lihat'
                    : 'Dibatasi'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => navigateSurface('site')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFC6CB] bg-white px-3 py-1.5 text-xs font-semibold text-[#221A1F] transition-colors hover:border-[#A81E55] whitespace-nowrap shrink-0"
            >
              Website Salon
              <ExternalLink className="h-3.5 w-3.5 text-[#6B5F66]" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 print-full">
          {accessLevel === 'none' ? (
            <div className="mx-auto mt-12 max-w-md rounded-2xl border border-[#E4DEE1] bg-white p-8 text-center">
              <ShieldAlert className="mx-auto h-10 w-10 text-[#9A1F18]" />
              <h2 className="mt-3 text-lg font-bold text-[#221A1F]">Akses menu dibatasi</h2>
              <p className="mt-2 text-xs leading-relaxed text-[#6B5F66]">
                Akun <strong>{currentUser?.name}</strong> ({currentRole?.name}) tidak memiliki
                izin membuka modul <strong>{MODULE_LABELS[active]}</strong>. Ganti akun staf di
                bagian kiri bawah atau sesuaikan matriks hak akses melalui akun Owner.
              </p>
              <button
                type="button"
                onClick={() => setCurrentUserId('usr-1')}
                className="mt-5 rounded-lg bg-[#A81E55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8C1746]"
              >
                Kembali ke akun Owner
              </button>
            </div>
          ) : (
            <>
              {active === 'dashboard' && <DashboardView onNavigate={handleNavigate} />}
              {active === 'pusat' && <MonitoringPusatView onNavigate={handleNavigate} />}
              {active === 'reservasi' && <ReservasiView />}
              {active === 'member' && <MemberView />}
              {active === 'booking' && (
                <BookingView onDoneGoQueue={() => handleNavigate('reservasi')} />
              )}
              {active === 'tugas' && <TugasView />}
              {active === 'kpi' && <KpiView />}
              {active === 'akuntansi' && <AkuntansiView />}
              {active === 'master' && <MasterDataView />}
            </>
          )}
        </main>
      </div>

      {toastNode}
    </div>
  );
}

export default function App() {
  return (
    <ErpProvider>
      <ErpShell />
    </ErpProvider>
  );
}
