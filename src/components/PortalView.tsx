import { useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Phone,
  Clock,
  ArrowRight,
  MessageCircle,
  Sparkles,
  CalendarCheck,
  HeartHandshake,
  Menu,
  X,
} from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import { formatDateID, formatIDR } from '../utils/export';

interface PortalViewProps {
  onOpenBooking: (prefill?: { branchId?: string; serviceId?: string }) => void;
  onEnterErp: () => void;
}

const IMAGE_MAP = {
  hero: '/src/assets/images/salon_hero_interior_1797919849051.jpg',
  hair: '/src/assets/images/salon_hair_spa_1797919845912.jpg',
  facial: '/src/assets/images/salon_facial_care_1797919848780.jpg',
  nail: '/src/assets/images/salon_nail_studio_1797919848590.jpg',
  suite: '/src/assets/images/sheren_styling_suite_1797921679169.jpg',
  ritual: '/src/assets/images/sheren_botanical_ritual_1797921679666.jpg',
};

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Pilih cabang & perawatan',
    desc: 'Lihat daftar harga resmi per cabang beserta estimasi durasi sebelum memesan.',
    icon: Sparkles,
  },
  {
    step: '02',
    title: 'Tentukan jadwal & terapis',
    desc: 'Pilih tanggal, jam kunjungan yang pas, dan terapis favorit atau slot tercepat.',
    icon: CalendarCheck,
  },
  {
    step: '03',
    title: 'Datang & nikmati sesi',
    desc: 'Dapatkan nomor antrian langsung tanpa menunggu lama di ruang tunggu salon.',
    icon: HeartHandshake,
  },
];

export function PortalView({ onOpenBooking, onEnterErp }: PortalViewProps) {
  const { db } = useErpStore();
  const rootRef = useRef<HTMLDivElement>(null);

  const activeBranches = db.branches.filter((b) => b.isActive);
  const activeCats = db.serviceCategories.filter((c) => c.isActive);
  const activeServices = db.services.filter((s) => s.isActive);
  const activeTiers = [...db.membershipTiers]
    .filter((t) => t.isActive)
    .sort((a, b) => a.priority - b.priority);
  const totalTherapists = db.therapists.filter((t) => t.isActive).length;

  const [selectedBranchId, setSelectedBranchId] = useState<string>(activeBranches[0]?.id || '');
  const [selectedCatId, setSelectedCatId] = useState<string>(activeCats[0]?.id || '');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  // Subtle scroll progress + glass header transition
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(docHeight > 0 ? Math.min(100, Math.round((y / docHeight) * 100)) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Subtle scroll-triggered section reveal
  useEffect(() => {
    const container = rootRef.current;
    if (!container) return;
    const targets = container.querySelectorAll<HTMLElement>('.salon-reveal');
    if (typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const branch = activeBranches.find((b) => b.id === selectedBranchId) || activeBranches[0];
  const category = activeCats.find((c) => c.id === selectedCatId) || activeCats[0];
  const catServices = activeServices.filter((s) => s.categoryId === category?.id);
  const activeService =
    catServices.find((s) => s.id === selectedServiceId) || catServices[0] || null;

  const activePromos = db.promos.filter(
    (p) => p.isActive && (p.branchId === 'all' || p.branchId === branch?.id),
  );

  const catImage = category ? IMAGE_MAP[category.imageKey] || IMAGE_MAP.hair : IMAGE_MAP.hair;
  const primaryWa = branch?.whatsapp?.replace(/\D/g, '').replace(/^0/, '62') || '';

  return (
    <div ref={rootRef} className="min-h-screen bg-[#FBF8F6] text-[#221A1F] selection:bg-[#F4DCE6]">
      {/* Standalone Luxury Salon Header — zero ERP/dashboard chrome */}
      <header
        className={`sticky top-0 z-30 transition-all duration-300 ${
          scrolled
            ? 'border-b border-[#E5DCD9] bg-[#FBF8F6]/92 backdrop-blur-md shadow-[0_1px_12px_rgba(34,26,31,0.04)]'
            : 'border-b border-transparent bg-[#FBF8F6]/85 backdrop-blur-xs'
        }`}
      >
        <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-6 px-6">
          <a
            href="#sheren-top"
            className="text-2xl font-semibold tracking-tight text-[#221A1F] whitespace-nowrap shrink-0 transition-opacity hover:opacity-80"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Sheren Beautycentre
          </a>

          <nav className="hidden items-center gap-7 text-xs font-medium text-[#5C4F56] md:flex">
            <a href="#sheren-alur" className="transition-colors hover:text-[#9D2152] whitespace-nowrap">
              Cara Booking
            </a>
            <a href="#sheren-signature" className="transition-colors hover:text-[#9D2152] whitespace-nowrap">
              Pengalaman
            </a>
            <a href="#sheren-layanan" className="transition-colors hover:text-[#9D2152] whitespace-nowrap">
              Daftar Harga
            </a>
            <a href="#sheren-membership" className="transition-colors hover:text-[#9D2152] whitespace-nowrap">
              Membership
            </a>
            <a href="#sheren-cabang" className="transition-colors hover:text-[#9D2152] whitespace-nowrap">
              Cabang
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onEnterErp}
              className="hidden text-xs font-medium text-[#6B5F66] transition-colors hover:text-[#221A1F] sm:inline whitespace-nowrap"
            >
              Akses Staf
            </button>
            <button
              type="button"
              onClick={() => onOpenBooking({ branchId: branch?.id })}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#3A1230] px-4 text-xs font-semibold text-white transition-all duration-300 hover:bg-[#9D2152] whitespace-nowrap shrink-0"
            >
              Reservasi
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg border border-[#E5DCD9] bg-white p-2 text-[#221A1F] md:hidden"
              aria-label="Menu navigasi"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Hairline Scroll Progress */}
        <div className="h-[2px] w-full bg-transparent">
          <div
            className="h-full bg-gradient-to-r from-[#3A1230] via-[#A81E55] to-[#D97EA3] transition-all duration-150 ease-out"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="salon-panel-fade border-t border-[#E5DCD9] bg-[#FBF8F6] px-6 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium text-[#4A3F45]">
              <a href="#sheren-alur" onClick={() => setMobileMenuOpen(false)}>Cara Booking</a>
              <a href="#sheren-signature" onClick={() => setMobileMenuOpen(false)}>Pengalaman</a>
              <a href="#sheren-layanan" onClick={() => setMobileMenuOpen(false)}>Daftar Harga</a>
              <a href="#sheren-membership" onClick={() => setMobileMenuOpen(false)}>Membership</a>
              <a href="#sheren-cabang" onClick={() => setMobileMenuOpen(false)}>Cabang</a>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onEnterErp();
                }}
                className="border-t border-[#E5DCD9] pt-3 text-left text-xs font-semibold text-[#6B5F66]"
              >
                Akses Staf (Internal)
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Editorial Hero with Slow Ken Burns Salon Photography */}
      <section id="sheren-top" className="mx-auto max-w-6xl px-6 pt-10 pb-16 lg:pt-14 lg:pb-24">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <p className="salon-enter text-xs font-medium tracking-wide text-[#9D2152]">
                Sheren Beautycentre · Rambut, Wajah &amp; Kuku
              </p>
              <h1
                className="salon-enter-delay-1 mt-4 text-4xl font-semibold leading-[1.06] tracking-tight text-[#221A1F] sm:text-5xl lg:text-[58px] [text-wrap:balance]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Perawatan kecantikan yang tenang, terukur, dan berkelas.
              </h1>
              <p className="salon-enter-delay-2 mt-5 max-w-lg text-sm leading-relaxed text-[#5C4F56]">
                Satu tempat nyaman untuk rambut, facial, dan kuku Anda. Harga resmi transparan per
                cabang, pilihan terapis berpengalaman, dan jadwal reservasi yang rapi tanpa perlu
                antre lama.
              </p>

              <div className="salon-enter-delay-3 mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenBooking({ branchId: branch?.id })}
                  className="inline-flex h-12 items-center gap-2 rounded-lg bg-[#3A1230] px-7 text-xs font-semibold text-white transition-all duration-300 hover:bg-[#9D2152] whitespace-nowrap shrink-0"
                >
                  Buat reservasi sekarang
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <a
                  href="#sheren-layanan"
                  className="inline-flex h-12 items-center rounded-lg border border-[#CFC4C1] bg-white px-6 text-xs font-semibold text-[#221A1F] transition-colors hover:border-[#9D2152] whitespace-nowrap shrink-0"
                >
                  Lihat daftar harga
                </a>
              </div>
            </div>

            <div className="salon-enter-delay-3 mt-12 grid grid-cols-3 gap-6 border-t border-[#E5DCD9] pt-6">
              <div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-[#221A1F]">
                  {activeBranches.length}
                </div>
                <div className="mt-0.5 text-xs text-[#6B5F66]">Cabang resmi</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-[#221A1F]">
                  {activeServices.length}
                </div>
                <div className="mt-0.5 text-xs text-[#6B5F66]">Pilihan perawatan</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-[#221A1F]">
                  {totalTherapists}
                </div>
                <div className="mt-0.5 text-xs text-[#6B5F66]">Terapis aktif</div>
              </div>
            </div>
          </div>

          <div className="relative lg:col-span-6">
            <div className="relative aspect-[4/4.3] w-full overflow-hidden rounded-2xl bg-[#E8DFDC] shadow-[0_20px_60px_rgba(58,18,48,0.08)]">
              <img
                src={IMAGE_MAP.hero}
                alt="Interior hangat Sheren Beautycentre dengan cermin lengkung dan pencahayaan lembut"
                referrerPolicy="no-referrer"
                className="salon-kenburns h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#221A1F]/35 via-transparent to-transparent" />
            </div>

            {/* Subtle Floating Studio Hours Card */}
            <div className="salon-float mt-4 rounded-xl border border-[#E5DCD9] bg-white/95 p-4 shadow-sm backdrop-blur-xs sm:absolute sm:bottom-5 sm:left-5 sm:mt-0 sm:max-w-[260px]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#221A1F]">
                <Clock className="h-3.5 w-3.5 text-[#9D2152]" />
                <span>Buka setiap hari</span>
              </div>
              <p className="mt-1 font-mono text-xs tabular-nums text-[#5C4F56]">
                {branch?.openHours || '09:00 – 18:00 WIB'}
              </p>
              <p className="mt-0.5 text-[11px] text-[#6B5F66]">
                {activeBranches.map((b) => b.name).join(' & ')} · Reservasi mudah online
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Active Promos Band — Deep Plum Luxury */}
      {activePromos.length > 0 && (
        <section className="bg-[#3A1230] text-white">
          <div className="mx-auto grid max-w-6xl grid-cols-1 divide-y divide-white/15 px-6 md:grid-cols-2 md:divide-y-0 md:divide-x">
            {activePromos.map((p) => (
              <div
                key={p.id}
                className="salon-reveal flex flex-col justify-between gap-2.5 py-8 md:px-8 md:first:pl-0 md:last:pr-0"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs text-[#F2BDD2]">
                    {p.branchId === 'all'
                      ? 'Semua cabang'
                      : `Khusus cabang ${db.branches.find((b) => b.id === p.branchId)?.name || ''}`}{' '}
                    · s.d. {formatDateID(p.validUntil)}
                  </span>
                  <span className="font-mono text-sm font-semibold text-[#F7DCE7]">
                    {p.discountLabel}
                  </span>
                </div>
                <h2
                  className="text-2xl font-semibold tracking-tight text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {p.title}
                </h2>
                <p className="text-xs leading-relaxed text-[#E7D3DE]">{p.subtitle}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Simple 3-Step Booking Guide (Easy to Understand) */}
      <section id="sheren-alur" className="mx-auto max-w-6xl px-6 py-20">
        <div className="salon-reveal max-w-xl">
          <p className="text-xs font-medium text-[#9D2152]">Cara Reservasi Mudah</p>
          <h2
            className="mt-2 text-3xl font-semibold text-[#221A1F] sm:text-4xl [text-wrap:balance]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Tiga langkah singkat sebelum perawatan Anda dimulai
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {HOW_IT_WORKS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="salon-reveal rounded-2xl border border-[#E5DCD9] bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(58,18,48,0.06)]"
                style={{ transitionDelay: `${idx * 90}ms` }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-3xl font-semibold text-[#9D2152]/80"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {item.step}
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FAF2F6] text-[#9D2152]">
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <h3 className="mt-5 text-base font-bold text-[#221A1F]">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#5C4F56]">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Studio Experience Asymmetric Gallery */}
      <section id="sheren-signature" className="border-t border-[#E5DCD9] bg-white py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="salon-reveal flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <p className="text-xs font-medium text-[#9D2152]">Pengalaman Studio</p>
              <h2
                className="mt-2 text-3xl font-semibold leading-tight text-[#221A1F] sm:text-4xl [text-wrap:balance]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Perawatan menyeluruh dari ujung rambut hingga kuku
              </h2>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-[#6B5F66]">
              Peralatan selalu disterilkan setiap sesi, durasi jelas sejak awal, dan ruang perawatan
              dirancang agar Anda bisa benar-benar rileks.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-7 lg:grid-cols-12">
            <article className="salon-reveal group space-y-3 lg:col-span-7">
              <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#E8DFDC]">
                <img
                  src={IMAGE_MAP.suite}
                  alt="Ruang styling rambut Sheren Beautycentre"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
              </div>
              <div className="flex items-baseline justify-between gap-4 pt-1">
                <h3
                  className="text-2xl font-semibold text-[#221A1F]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Hair Styling &amp; Treatment Suite
                </h3>
                <button
                  type="button"
                  onClick={() => onOpenBooking({ branchId: branch?.id, serviceId: 'svc-hairspa' })}
                  className="text-xs font-semibold text-[#9D2152] hover:underline whitespace-nowrap"
                >
                  Pesan sesi →
                </button>
              </div>
              <p className="max-w-lg text-xs leading-relaxed text-[#5C4F56]">
                Potong, blow, coloring, smoothing, dan hair spa dengan konsultasi ringan sesuai
                kondisi rambut Anda.
              </p>
            </article>

            <article
              className="salon-reveal group space-y-3 lg:col-span-5"
              style={{ transitionDelay: '100ms' }}
            >
              <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#E8DFDC]">
                <img
                  src={IMAGE_MAP.ritual}
                  alt="Rangkaian perawatan botanikal dan handuk bersih"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
              </div>
              <div className="flex items-baseline justify-between gap-4 pt-1">
                <h3
                  className="text-2xl font-semibold text-[#221A1F]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Ritual Botanikal &amp; Serum
                </h3>
                <button
                  type="button"
                  onClick={() => onOpenBooking({ branchId: branch?.id, serviceId: 'svc-creambath' })}
                  className="text-xs font-semibold text-[#9D2152] hover:underline whitespace-nowrap"
                >
                  Pesan sesi →
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[#5C4F56]">
                Krim nutrisi pilihan dan pijat kepala lembut untuk membantu meredakan lelah serta
                menjaga kelembapan rambut.
              </p>
            </article>

            <article className="salon-reveal group space-y-3 lg:col-span-5">
              <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#E8DFDC]">
                <img
                  src={IMAGE_MAP.facial}
                  alt="Ruang perawatan wajah yang tenang"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
              </div>
              <div className="flex items-baseline justify-between gap-4 pt-1">
                <h3
                  className="text-2xl font-semibold text-[#221A1F]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Facial &amp; Relaksasi Wajah
                </h3>
                <button
                  type="button"
                  onClick={() => onOpenBooking({ branchId: branch?.id, serviceId: 'svc-facial' })}
                  className="text-xs font-semibold text-[#9D2152] hover:underline whitespace-nowrap"
                >
                  Pesan sesi →
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[#5C4F56]">
                Pembersihan lembut, totok wajah, dan masker hidrasi di ruang tenang agar kulit
                kembali segar dan rileks.
              </p>
            </article>

            <article
              className="salon-reveal group space-y-3 lg:col-span-7"
              style={{ transitionDelay: '100ms' }}
            >
              <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#E8DFDC]">
                <img
                  src={IMAGE_MAP.nail}
                  alt="Studio manicure dan pedicure Sheren Beautycentre"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
              </div>
              <div className="flex items-baseline justify-between gap-4 pt-1">
                <h3
                  className="text-2xl font-semibold text-[#221A1F]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Studio Manicure &amp; Pedicure
                </h3>
                <button
                  type="button"
                  onClick={() => onOpenBooking({ branchId: branch?.id, serviceId: 'svc-manicure' })}
                  className="text-xs font-semibold text-[#9D2152] hover:underline whitespace-nowrap"
                >
                  Pesan sesi →
                </button>
              </div>
              <p className="max-w-lg text-xs leading-relaxed text-[#5C4F56]">
                Perapian kuku tangan dan kaki, perawatan kutikula, hingga poles bersih dengan alat
                higienis yang disterilkan setiap kali pakai.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Interactive Price List synced directly to branch & service data */}
      <section id="sheren-layanan" className="border-t border-[#E5DCD9] bg-[#FBF8F6] py-20">
        <div className="mx-auto max-w-6xl space-y-8 px-6">
          <div className="salon-reveal flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#9D2152]">Menu Resmi &amp; Transparan</p>
              <h2
                className="mt-2 text-3xl font-semibold text-[#221A1F] sm:text-4xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Daftar harga per cabang
              </h2>
              <p className="mt-1.5 text-xs text-[#6B5F66]">
                Pilih cabang dan kategori untuk melihat tarif serta estimasi durasi layanan.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-[#E5DCD9] bg-white p-1">
                {activeBranches.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBranchId(b.id)}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 ${
                      branch?.id === b.id
                        ? 'bg-[#3A1230] text-white'
                        : 'text-[#5C4F56] hover:text-[#221A1F]'
                    }`}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-[#E5DCD9] bg-white p-1">
                {activeCats.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCatId(c.id);
                      setSelectedServiceId('');
                    }}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 ${
                      category?.id === c.id
                        ? 'bg-[#9D2152] text-white'
                        : 'text-[#5C4F56] hover:text-[#221A1F]'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div
            key={`${branch?.id}-${category?.id}`}
            className="salon-panel-fade grid grid-cols-1 items-start gap-8 lg:grid-cols-12"
          >
            {/* Clean Price Ledger */}
            <div className="divide-y divide-[#E8DFDC] overflow-hidden rounded-2xl border border-[#E5DCD9] bg-white lg:col-span-7">
              {catServices.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#6B5F66]">
                  Belum ada layanan aktif pada kategori ini.
                </div>
              ) : (
                catServices.map((svc) => {
                  const price = svc.prices[branch?.id || ''] ?? 0;
                  const isSel = activeService?.id === svc.id;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => setSelectedServiceId(svc.id)}
                      className={`flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors ${
                        isSel ? 'bg-[#FBF3F6]' : 'bg-white hover:bg-[#FAF7F5]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`text-sm font-semibold ${isSel ? 'text-[#9D2152]' : 'text-[#221A1F]'}`}>
                          {svc.name}
                        </div>
                        <div className="mt-0.5 text-xs text-[#6B5F66]">
                          Estimasi {svc.durationMin} menit
                        </div>
                      </div>
                      <div className="font-mono text-sm font-semibold tabular-nums text-[#221A1F] whitespace-nowrap">
                        {formatIDR(price)}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Selected Service Detail Card */}
            <div className="overflow-hidden rounded-2xl border border-[#E5DCD9] bg-white lg:col-span-5">
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#E8DFDC]">
                <img
                  key={catImage}
                  src={catImage}
                  alt={`Ilustrasi layanan ${category?.name || 'Sheren Beautycentre'}`}
                  referrerPolicy="no-referrer"
                  className="salon-panel-fade h-full w-full object-cover"
                />
              </div>
              {activeService && (
                <div key={activeService.id} className="salon-panel-fade p-6">
                  <div className="text-xs text-[#6B5F66]">
                    {category?.name} · Cabang {branch?.name} · {activeService.durationMin} menit
                  </div>
                  <h3
                    className="mt-1.5 text-2xl font-semibold text-[#221A1F]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {activeService.name}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#5C4F56]">
                    {activeService.description}
                  </p>
                  <div className="mt-5 flex items-center justify-between gap-4 border-t border-[#ECE4E1] pt-4">
                    <div>
                      <div className="text-[11px] text-[#6B5F66]">Tarif resmi</div>
                      <div className="font-mono text-lg font-bold tabular-nums text-[#221A1F]">
                        {formatIDR(activeService.prices[branch?.id || ''] ?? 0)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenBooking({
                          branchId: branch?.id,
                          serviceId: activeService.id,
                        })
                      }
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#9D2152] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#3A1230] whitespace-nowrap shrink-0"
                    >
                      Booking layanan ini
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Membership Privilege Cards */}
      <section id="sheren-membership" className="border-t border-[#E5DCD9] bg-white py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="salon-reveal max-w-xl">
            <p className="text-xs font-medium text-[#9D2152]">Program Loyalitas</p>
            <h2
              className="mt-2 text-3xl font-semibold text-[#221A1F] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Keistimewaan Member VIP
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#5C4F56]">
              Nikmati kemudahan booking online prioritas, riwayat kunjungan tersimpan rapi, serta
              potongan harga sesuai tingkat keanggotaan.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {activeTiers.map((tier, idx) => {
              const isHighlight = idx === 0;
              return (
                <div
                  key={tier.id}
                  className={`salon-reveal flex flex-col justify-between rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-1 ${
                    isHighlight
                      ? 'border-[#3A1230] bg-[#3A1230] text-white'
                      : 'border-[#E5DCD9] bg-[#FBF8F6] text-[#221A1F]'
                  }`}
                  style={{ transitionDelay: `${idx * 90}ms` }}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3
                        className="text-2xl font-semibold"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {tier.name}
                      </h3>
                      <span
                        className={`font-mono text-lg font-bold tabular-nums ${
                          isHighlight ? 'text-[#F7DCE7]' : 'text-[#9D2152]'
                        }`}
                      >
                        {tier.discountPercent}%
                      </span>
                    </div>
                    <p
                      className={`mt-1 text-[11px] ${
                        isHighlight ? 'text-[#E3C8D6]' : 'text-[#6B5F66]'
                      }`}
                    >
                      Potongan harga layanan
                    </p>
                    <p
                      className={`mt-4 text-xs leading-relaxed ${
                        isHighlight ? 'text-[#F4E6EE]' : 'text-[#4A3F45]'
                      }`}
                    >
                      {tier.benefit}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenBooking({ branchId: branch?.id })}
                    className={`mt-6 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      isHighlight
                        ? 'bg-white text-[#3A1230] hover:bg-[#F7DCE7]'
                        : 'border border-[#CFC4C1] bg-white text-[#221A1F] hover:border-[#9D2152]'
                    }`}
                  >
                    Jadwalkan kunjungan
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Branches & Contact */}
      <section id="sheren-cabang" className="border-t border-[#E5DCD9] bg-[#FBF8F6] py-20">
        <div className="mx-auto max-w-6xl space-y-8 px-6">
          <div className="salon-reveal flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#9D2152]">Lokasi Resmi</p>
              <h2
                className="mt-2 text-3xl font-semibold text-[#221A1F] sm:text-4xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Kunjungi cabang Sheren Beautycentre
              </h2>
            </div>
            {primaryWa && (
              <a
                href={`https://wa.me/${primaryWa}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#CFC4C1] bg-white px-4 text-xs font-semibold text-[#221A1F] transition-colors hover:border-[#0B574A] whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#0B574A]" />
                Tanya lewat WhatsApp
              </a>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {activeBranches.map((b, idx) => {
              const count = db.therapists.filter((t) => t.isActive && t.branchId === b.id).length;
              return (
                <div
                  key={b.id}
                  className="salon-reveal flex flex-col justify-between space-y-5 rounded-2xl border border-[#E5DCD9] bg-white p-7 transition-all duration-300 hover:shadow-[0_12px_32px_rgba(58,18,48,0.05)]"
                  style={{ transitionDelay: `${idx * 90}ms` }}
                >
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3
                        className="text-2xl font-semibold text-[#221A1F]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        Cabang {b.name}
                      </h3>
                      <span className="font-mono text-xs tabular-nums text-[#6B5F66]">
                        {count} terapis aktif
                      </span>
                    </div>
                    <div className="flex items-start gap-2.5 text-xs text-[#4A3F45]">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#9D2152]" />
                      <span>{b.address}</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs text-[#4A3F45]">
                      <Clock className="h-4 w-4 shrink-0 text-[#9D2152]" />
                      <span>Buka setiap hari pukul {b.openHours}</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs text-[#4A3F45]">
                      <Phone className="h-4 w-4 shrink-0 text-[#9D2152]" />
                      <span className="font-mono tabular-nums">
                        {b.phone} · WA {b.whatsapp}
                      </span>
                    </div>
                  </div>
                  <div className="border-t border-[#F0E9E6] pt-4">
                    <button
                      type="button"
                      onClick={() => onOpenBooking({ branchId: b.id })}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3A1230] transition-colors hover:text-[#9D2152]"
                    >
                      Booking di cabang {b.name}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Quiet Luxury Footer — separate from internal ERP */}
      <footer className="border-t border-[#E5DCD9] bg-white py-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-[#6B5F66]">
          <div className="flex flex-wrap items-baseline gap-3">
            <span
              className="text-xl font-semibold text-[#221A1F]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Sheren Beautycentre
            </span>
            <span>© 2026 · Hak cipta dilindungi</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#sheren-alur" className="hover:text-[#221A1F]">Cara Booking</a>
            <a href="#sheren-signature" className="hover:text-[#221A1F]">Pengalaman</a>
            <a href="#sheren-layanan" className="hover:text-[#221A1F]">Daftar Harga</a>
            <a href="#sheren-cabang" className="hover:text-[#221A1F]">Cabang</a>
            <button
              type="button"
              onClick={onEnterErp}
              className="font-semibold text-[#3A1230] hover:text-[#9D2152] hover:underline"
            >
              Masuk Dashboard Staf
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
