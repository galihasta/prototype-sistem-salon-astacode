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
  Instagram,
  ExternalLink,
  Menu,
  X,
} from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import { formatDateID, formatIDR } from '../utils/export';

import sherenHeroImg from '../assets/images/sheren_pink_hero_1797923551769.jpg';
import sherenExteriorImg from '../assets/images/sheren_pink_exterior_1797923554120.jpg';
import sherenEyelashImg from '../assets/images/sheren_eyelash_studio_1797923553668.jpg';
import sherenNailPearlImg from '../assets/images/sheren_nail_portfolio_1797923555360.jpg';
import sherenNailRedImg from '../assets/images/sheren_nail_red_portfolio_1797923577643.jpg';
import sherenPedicureImg from '../assets/images/sheren_pedicure_corner_1797923556767.jpg';
import sherenHairImg from '../assets/images/sheren_hair_aletha_1797923557503.jpg';
import sherenLashImg from '../assets/images/sheren_lash_portfolio_1797923579114.jpg';

interface PortalViewProps {
  onOpenBooking: (prefill?: { branchId?: string; serviceId?: string }) => void;
  onEnterErp: () => void;
}

type PortfolioFilter = 'semua' | 'lash' | 'nail' | 'studio';

interface PortfolioItem {
  id: string;
  cat: Exclude<PortfolioFilter, 'semua'>;
  tag: string;
  title: string;
  caption: string;
  image: string;
  serviceId?: string;
}

const IG_URL = 'https://www.instagram.com/sheren.beautycentre/';
const ALETHA_IG_URL = 'https://www.instagram.com/aletha.beautybar/';
const MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Sheren+Beauty+Centre+Jl+Uray+Bawadi+No+41+Pontianak';

const PORTFOLIO_ITEMS: PortfolioItem[] = [
  {
    id: 'pf-1',
    cat: 'lash',
    tag: 'Eyelash & Brow',
    title: 'Wispy Volume Lash & Brow Bomber',
    caption: 'Tampilan lentik natural yang ringan di mata dan tahan lama untuk harian.',
    image: sherenLashImg,
    serviceId: 'svc-facial',
  },
  {
    id: 'pf-2',
    cat: 'nail',
    tag: 'Nail Art',
    title: 'Pearl Almond Extension',
    caption: 'Pemasangan rapi dengan finishing kilau lembut dan ketahanan maksimal.',
    image: sherenNailPearlImg,
    serviceId: 'svc-manicure',
  },
  {
    id: 'pf-3',
    cat: 'nail',
    tag: 'Nail Art',
    title: 'Cherry Ombre & Gold Foil',
    caption: 'Gradasi merah bening elegan dengan aksen gold foil dan mutiara mini.',
    image: sherenNailRedImg,
    serviceId: 'svc-manicure',
  },
  {
    id: 'pf-4',
    cat: 'studio',
    tag: 'Ruang Utama',
    title: 'Meja Perawatan & Styling Terpadu',
    caption: 'Tata ruang lega dengan pencahayaan optimal untuk hasil pengerjaan lebih presisi.',
    image: sherenHeroImg,
    serviceId: 'svc-manicure',
  },
  {
    id: 'pf-5',
    cat: 'lash',
    tag: 'Lash Suite',
    title: 'Suite Eyelash Privat & Higienis',
    caption: 'Ranjang recliner empuk, pencahayaan lembut, dan alat disterilkan tiap sesi.',
    image: sherenEyelashImg,
    serviceId: 'svc-facial',
  },
  {
    id: 'pf-6',
    cat: 'studio',
    tag: 'Foot Spa',
    title: 'Corner Pedicure & Relaksasi Kaki',
    caption: 'Perawatan kaki menyeluruh dengan rendam hangat, kursi ergonomis, dan sanitasi rutin.',
    image: sherenPedicureImg,
    serviceId: 'svc-pedicure',
  },
  {
    id: 'pf-7',
    cat: 'studio',
    tag: '@aletha.beautybar',
    title: 'Hair Treatment & Styling Bar',
    caption: 'Perawatan rambut lengkap bersama sister brand @aletha.beautybar.',
    image: sherenHairImg,
    serviceId: 'svc-hairspa',
  },
  {
    id: 'pf-8',
    cat: 'studio',
    tag: 'Gedung Utama',
    title: 'Studio Utama Jl. Uray Bawadi',
    caption: 'Lokasi strategis di depan Pondok Pak Nur, Sungai Bangkong, Pontianak.',
    image: sherenExteriorImg,
    serviceId: 'svc-hairspa',
  },
];

const IMAGE_BY_CATEGORY: Record<string, string> = {
  hair: sherenHairImg,
  facial: sherenEyelashImg,
  nail: sherenNailPearlImg,
};

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Pilih treatment & cabang',
    desc: 'Cek portofolio, durasi, dan harga resmi yang ramah di kantong sebelum datang.',
    icon: Sparkles,
  },
  {
    step: '02',
    title: 'Tentukan jam 09.00–20.00',
    desc: 'Pilih jadwal yang paling pas dan terapis favorit langsung lewat booking online.',
    icon: CalendarCheck,
  },
  {
    step: '03',
    title: 'Datang & nikmati perawatan',
    desc: 'Tiba tepat waktu di Jl. Uray Bawadi No. 41 tanpa antre panjang bersama terapis pilihan.',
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

  const [selectedBranchId, setSelectedBranchId] = useState<string>(activeBranches[0]?.id || '');
  const [selectedCatId, setSelectedCatId] = useState<string>(activeCats[0]?.id || '');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [portfolioFilter, setPortfolioFilter] = useState<PortfolioFilter>('semua');
  const [lightboxItem, setLightboxItem] = useState<PortfolioItem | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(docHeight > 0 ? Math.min(100, Math.round((y / docHeight) * 100)) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' },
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

  const filteredPortfolio =
    portfolioFilter === 'semua'
      ? PORTFOLIO_ITEMS
      : PORTFOLIO_ITEMS.filter((item) => item.cat === portfolioFilter);

  const catImage = category ? IMAGE_BY_CATEGORY[category.imageKey] || sherenHairImg : sherenHairImg;
  const primaryWa = branch?.whatsapp?.replace(/\D/g, '').replace(/^0/, '62') || '';

  return (
    <div
      ref={rootRef}
      className="min-h-screen bg-[#FFF7F9] text-[#2D1823] selection:bg-[#F7C7D8]"
    >
      {/* Signature Pink Standalone Header — ZERO dashboard/ERP chrome */}
      <header
        className={`sticky top-0 z-30 transition-all duration-300 ${
          scrolled
            ? 'border-b border-[#F2D5DF] bg-[#FFF7F9]/92 backdrop-blur-md shadow-[0_2px_18px_rgba(168,41,92,0.06)]'
            : 'border-b border-transparent bg-[#FFF7F9]/85 backdrop-blur-xs'
        }`}
      >
        <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-6 px-6">
          <a
            href="#sheren-top"
            className="flex flex-col leading-none whitespace-nowrap shrink-0 transition-opacity hover:opacity-80"
          >
            <span
              className="text-2xl font-semibold tracking-tight text-[#4A142D]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Sheren Beautycentre
            </span>
            <span className="mt-0.5 text-[10px] font-medium tracking-wider text-[#B23A6B]">
              @sheren.beautycentre · Pontianak
            </span>
          </a>

          <nav className="hidden items-center gap-6 text-xs font-medium text-[#6B4355] lg:flex">
            <a href="#sheren-gedung" className="transition-colors hover:text-[#A8295C] whitespace-nowrap">
              Fasilitas
            </a>
            <a href="#sheren-portofolio" className="transition-colors hover:text-[#A8295C] whitespace-nowrap">
              Portofolio IG
            </a>
            <a href="#sheren-layanan" className="transition-colors hover:text-[#A8295C] whitespace-nowrap">
              Daftar Harga
            </a>
            <a href="#sheren-membership" className="transition-colors hover:text-[#A8295C] whitespace-nowrap">
              Member VIP
            </a>
            <a href="#sheren-lokasi" className="transition-colors hover:text-[#A8295C] whitespace-nowrap">
              Lokasi
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onEnterErp}
              className="hidden text-xs font-medium text-[#7A5466] transition-colors hover:text-[#4A142D] sm:inline whitespace-nowrap"
            >
              Akses Staf
            </button>
            <button
              type="button"
              onClick={() => onOpenBooking({ branchId: branch?.id })}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#A8295C] px-4 text-xs font-semibold text-white transition-all duration-300 hover:bg-[#4A142D] whitespace-nowrap shrink-0"
            >
              Reservasi
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg border border-[#EBCAD6] bg-white p-2 text-[#4A142D] lg:hidden"
              aria-label="Menu navigasi"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Hairline Blush-Rose Scroll Progress */}
        <div className="h-[2px] w-full bg-transparent">
          <div
            className="h-full bg-gradient-to-r from-[#F0A4BE] via-[#C84376] to-[#4A142D] transition-all duration-150 ease-out"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>

        {mobileMenuOpen && (
          <div className="salon-panel-fade border-t border-[#F2D5DF] bg-[#FFF7F9] px-6 py-4 lg:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium text-[#5A2D41]">
              <a href="#sheren-gedung" onClick={() => setMobileMenuOpen(false)}>Fasilitas</a>
              <a href="#sheren-portofolio" onClick={() => setMobileMenuOpen(false)}>Portofolio IG</a>
              <a href="#sheren-layanan" onClick={() => setMobileMenuOpen(false)}>Daftar Harga</a>
              <a href="#sheren-membership" onClick={() => setMobileMenuOpen(false)}>Member VIP</a>
              <a href="#sheren-lokasi" onClick={() => setMobileMenuOpen(false)}>Lokasi</a>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onEnterErp();
                }}
                className="border-t border-[#F2D5DF] pt-3 text-left text-xs font-semibold text-[#7A5466]"
              >
                Akses Staf (Internal)
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section — Signature Blush-Pink Molding Studio */}
      <section
        id="sheren-top"
        className="relative overflow-hidden bg-gradient-to-b from-[#FCEBF0] via-[#FFF7F9] to-[#FFF7F9]"
      >
        <div className="mx-auto max-w-6xl px-6 pt-10 pb-16 lg:pt-14 lg:pb-22">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <div className="salon-enter inline-flex items-center gap-2 rounded-full border border-[#EBCAD6] bg-white px-3.5 py-1.5 text-[11px] font-semibold text-[#A8295C]">
                <Instagram className="h-3.5 w-3.5" />
                <span>EYELASH PONTIANAK · Kesehatan / Kecantikan</span>
              </div>

              <h1
                className="salon-enter-delay-1 mt-5 text-4xl font-semibold leading-[1.06] tracking-tight text-[#4A142D] sm:text-5xl lg:text-[56px] [text-wrap:balance]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Treatment lengkap gak pake mahal, dengan standar higienis &amp; hasil rapi.
              </h1>

              <p className="salon-enter-delay-2 mt-5 max-w-lg text-sm leading-relaxed text-[#644151]">
                Spesialis eyelash extension, brow bomber, nail art, facial, foot spa, hingga hair
                treatment bersama{' '}
                <a
                  href={ALETHA_IG_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#A8295C] hover:underline"
                >
                  @aletha.beautybar
                </a>
                . Buka setiap hari pukul <strong>09.00 – 20.00 WIB</strong> di{' '}
                <strong>Jl. Uray Bawadi No. 41</strong> (depan Pondok Pak Nur).
              </p>

              <div className="salon-enter-delay-3 mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenBooking({ branchId: branch?.id })}
                  className="inline-flex h-12 items-center gap-2 rounded-lg bg-[#A8295C] px-7 text-xs font-semibold text-white transition-all duration-300 hover:bg-[#4A142D] whitespace-nowrap shrink-0"
                >
                  Booking jadwal sekarang
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <a
                  href="#sheren-portofolio"
                  className="inline-flex h-12 items-center rounded-lg border border-[#E2BAC8] bg-white px-6 text-xs font-semibold text-[#4A142D] transition-colors hover:border-[#A8295C] whitespace-nowrap shrink-0"
                >
                  Lihat portofolio IG
                </a>
              </div>

              {/* Exact Instagram Profile Stats */}
              <div className="salon-enter-delay-3 mt-10 grid grid-cols-3 gap-5 border-t border-[#EED3DC] pt-6">
                <div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-[#4A142D]">
                    2.594
                  </div>
                  <div className="mt-0.5 text-xs text-[#7A5466]">Kiriman portofolio</div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-[#A8295C]">
                    39,1 rb
                  </div>
                  <div className="mt-0.5 text-xs text-[#7A5466]">Pengikut Instagram</div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-[#4A142D]">
                    09–20
                  </div>
                  <div className="mt-0.5 text-xs text-[#7A5466]">Buka setiap hari</div>
                </div>
              </div>
            </div>

            {/* Hero Right: Iconic Pink Wainscoting Arched Mirror Interior */}
            <div className="relative lg:col-span-6">
              <div className="relative aspect-[4/3.8] w-full overflow-hidden rounded-3xl border-4 border-white bg-[#F5D6E0] shadow-[0_24px_60px_rgba(168,41,92,0.16)]">
                <img
                  src={sherenHeroImg}
                  alt="Suasana ruang perawatan Sheren Beautycentre yang bersih, terang, dan nyaman"
                  className="salon-kenburns h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#4A142D]/35 via-transparent to-transparent" />
              </div>

              {/* Floating Address & Map Card */}
              <a
                href={MAPS_URL}
                target="_blank"
                rel="noreferrer"
                className="salon-float mt-4 flex items-start gap-3 rounded-2xl border border-[#F2D5DF] bg-white/95 p-4 shadow-md backdrop-blur-xs transition-colors hover:border-[#A8295C] sm:absolute sm:bottom-5 sm:left-5 sm:mt-0 sm:max-w-[290px]"
              >
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FCEBF0] text-[#A8295C]">
                  <MapPin className="h-4 w-4" />
                </div>
                <div className="min-w-0 text-xs">
                  <div className="font-bold text-[#4A142D]">Jl. Uray Bawadi No. 41</div>
                  <div className="mt-0.5 text-[11px] text-[#6B4355]">
                    Depan Pondok Pak Nur, Pontianak
                  </div>
                  <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#A8295C]">
                    Buka di Google Maps
                    <ExternalLink className="h-3 w-3" />
                  </div>
                </div>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Active Promos Band — Berry Plum Luxury */}
      {activePromos.length > 0 && (
        <section className="bg-[#4A142D] text-white">
          <div className="mx-auto grid max-w-6xl grid-cols-1 divide-y divide-white/15 px-6 md:grid-cols-2 md:divide-y-0 md:divide-x">
            {activePromos.map((p) => (
              <div
                key={p.id}
                className="salon-reveal flex flex-col justify-between gap-2 py-7 md:px-8 md:first:pl-0 md:last:pr-0"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs text-[#F7C2D5]">
                    {p.branchId === 'all'
                      ? 'Berlaku di semua cabang'
                      : `Khusus cabang ${db.branches.find((b) => b.id === p.branchId)?.name || ''}`}{' '}
                    · s.d. {formatDateID(p.validUntil)}
                  </span>
                  <span className="font-mono text-sm font-bold text-[#FFE0EC]">
                    {p.discountLabel}
                  </span>
                </div>
                <h2
                  className="text-2xl font-semibold tracking-tight text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {p.title}
                </h2>
                <p className="text-xs leading-relaxed text-[#F2D7E2]">{p.subtitle}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pink Building Exterior & Signature Space Showcase */}
      <section id="sheren-gedung" className="mx-auto max-w-6xl px-6 py-20">
        <div className="salon-reveal flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-xs font-semibold text-[#A8295C]">Fasilitas &amp; Standar Layanan</p>
            <h2
              className="mt-2 text-3xl font-semibold leading-tight text-[#4A142D] sm:text-4xl [text-wrap:balance]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Dirancang untuk kenyamanan, kebersihan, dan hasil perawatan terbaik
            </h2>
          </div>
          <a
            href={MAPS_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E2BAC8] bg-white px-4 text-xs font-semibold text-[#4A142D] transition-colors hover:border-[#A8295C] whitespace-nowrap shrink-0"
          >
            <MapPin className="h-3.5 w-3.5 text-[#A8295C]" />
            Petunjuk arah Google Maps
          </a>
        </div>

        {/* Full-width Pink Building Facade Feature */}
        <div className="salon-reveal mt-8 overflow-hidden rounded-3xl border-4 border-white bg-[#F5D6E0] shadow-[0_18px_48px_rgba(168,41,92,0.1)]">
          <div className="aspect-[16/8.2] w-full overflow-hidden">
            <img
              src={sherenExteriorImg}
              alt="Tampak depan studio Sheren Beautycentre Pontianak yang bersih dan mudah diakses"
              className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.03]"
            />
          </div>
        </div>

        {/* 3 Space Highlights */}
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            {
              img: sherenEyelashImg,
              title: 'Eyelash & Brow Suite',
              desc: 'Ruang privat tenang dengan recliner ergonomis, pengerjaan teliti, dan alat tersterilisasi.',
              svc: 'svc-facial',
            },
            {
              img: sherenPedicureImg,
              title: 'Manicure & Foot Spa Corner',
              desc: 'Kursi santai pedicure dengan rendam kaki hangat dan meja marmer nail art.',
              svc: 'svc-pedicure',
            },
            {
              img: sherenHairImg,
              title: 'Hair Treatment @aletha.beautybar',
              desc: 'Layanan creambath, hair spa, coloring, dan smoothing di ruang styling terang.',
              svc: 'svc-hairspa',
            },
          ].map((item, idx) => (
            <article
              key={item.title}
              className="salon-reveal group overflow-hidden rounded-2xl border border-[#F2D5DF] bg-white transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_14px_34px_rgba(168,41,92,0.1)]"
              style={{ transitionDelay: `${idx * 90}ms` }}
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#FCEBF0]">
                <img
                  src={item.img}
                  alt={item.title}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                />
              </div>
              <div className="p-5">
                <h3
                  className="text-xl font-semibold text-[#4A142D]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#644151]">{item.desc}</p>
                <button
                  type="button"
                  onClick={() => onOpenBooking({ branchId: branch?.id, serviceId: item.svc })}
                  className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#A8295C] hover:underline"
                >
                  Booking ruang ini
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Instagram Portfolio Gallery — NOT plain, filterable + lightbox */}
      <section
        id="sheren-portofolio"
        className="border-y border-[#F2D5DF] bg-[#FCEBF0]/60 py-20"
      >
        <div className="mx-auto max-w-6xl px-6">
          <div className="salon-reveal flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A8295C]">
                <Instagram className="h-3.5 w-3.5" />
                <span>Portofolio @sheren.beautycentre · 2.594 Kiriman</span>
              </div>
              <h2
                className="mt-2 text-3xl font-semibold text-[#4A142D] sm:text-4xl [text-wrap:balance]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Inspirasi hasil eyelash, nail art &amp; suasana studio kami
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#EBCAD6] bg-white p-1">
              {(
                [
                  { id: 'semua', label: 'Semua' },
                  { id: 'lash', label: 'Eyelash & Brow' },
                  { id: 'nail', label: 'Nail Art' },
                  { id: 'studio', label: 'Studio & Hair' },
                ] as { id: PortfolioFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPortfolioFilter(tab.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 whitespace-nowrap ${
                    portfolioFilter === tab.id
                      ? 'bg-[#A8295C] text-white'
                      : 'text-[#644151] hover:text-[#4A142D]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div
            key={portfolioFilter}
            className="salon-panel-fade mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            {filteredPortfolio.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxItem(item)}
                className="group relative overflow-hidden rounded-2xl border-2 border-white bg-white text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(168,41,92,0.16)]"
              >
                <div className="aspect-[4/4.2] w-full overflow-hidden bg-[#F5D6E0]">
                  <img
                    src={item.image}
                    alt={item.title}
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
                  />
                </div>
                <div className="p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-[#A8295C]">
                    {item.tag}
                  </div>
                  <div className="mt-0.5 text-xs font-bold text-[#4A142D] line-clamp-1">
                    {item.title}
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <a
              href={IG_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#4A142D] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#A8295C]"
            >
              <Instagram className="h-4 w-4" />
              Lihat 2.594+ kiriman @sheren.beautycentre
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={ALETHA_IG_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#E2BAC8] bg-white px-5 text-xs font-semibold text-[#4A142D] transition-colors hover:border-[#A8295C]"
            >
              Hair Treatment @aletha.beautybar
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>

      {/* Simple 3-Step Booking Guide */}
      <section id="sheren-alur" className="mx-auto max-w-6xl px-6 py-20">
        <div className="salon-reveal max-w-xl">
          <p className="text-xs font-semibold text-[#A8295C]">Mudah Dipahami</p>
          <h2
            className="mt-2 text-3xl font-semibold text-[#4A142D] sm:text-4xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            3 langkah reservasi cepat tanpa ribet
          </h2>
        </div>

        <div className="mt-9 grid grid-cols-1 gap-6 md:grid-cols-3">
          {HOW_IT_WORKS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="salon-reveal rounded-2xl border border-[#F2D5DF] bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(168,41,92,0.08)]"
                style={{ transitionDelay: `${idx * 90}ms` }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-3xl font-semibold text-[#C84376]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {item.step}
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FCEBF0] text-[#A8295C]">
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <h3 className="mt-4 text-base font-bold text-[#4A142D]">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#644151]">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Official Price List */}
      <section id="sheren-layanan" className="border-t border-[#F2D5DF] bg-white py-20">
        <div className="mx-auto max-w-6xl space-y-8 px-6">
          <div className="salon-reveal flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#A8295C]">Treatment Lengkap Gak Pake Mahal</p>
              <h2
                className="mt-2 text-3xl font-semibold text-[#4A142D] sm:text-4xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Daftar harga resmi per cabang
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-[#F2D5DF] bg-[#FFF7F9] p-1">
                {activeBranches.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBranchId(b.id)}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      branch?.id === b.id
                        ? 'bg-[#4A142D] text-white'
                        : 'text-[#644151] hover:text-[#4A142D]'
                    }`}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-[#F2D5DF] bg-[#FFF7F9] p-1">
                {activeCats.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCatId(c.id);
                      setSelectedServiceId('');
                    }}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      category?.id === c.id
                        ? 'bg-[#A8295C] text-white'
                        : 'text-[#644151] hover:text-[#4A142D]'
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
            <div className="divide-y divide-[#F6E1E8] overflow-hidden rounded-2xl border border-[#F2D5DF] bg-white lg:col-span-7">
              {catServices.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#7A5466]">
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
                        isSel ? 'bg-[#FCEBF0]' : 'bg-white hover:bg-[#FFF7F9]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`text-sm font-semibold ${isSel ? 'text-[#A8295C]' : 'text-[#4A142D]'}`}>
                          {svc.name}
                        </div>
                        <div className="mt-0.5 text-xs text-[#7A5466]">
                          Estimasi {svc.durationMin} menit
                        </div>
                      </div>
                      <div className="font-mono text-sm font-bold tabular-nums text-[#4A142D] whitespace-nowrap">
                        {formatIDR(price)}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#F2D5DF] bg-[#FFF7F9] lg:col-span-5">
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#F5D6E0]">
                <img
                  key={catImage}
                  src={catImage}
                  alt={`Layanan ${category?.name || 'Sheren Beautycentre'}`}
                  className="salon-panel-fade h-full w-full object-cover"
                />
              </div>
              {activeService && (
                <div key={activeService.id} className="salon-panel-fade p-6">
                  <div className="text-xs text-[#7A5466]">
                    {category?.name} · Cabang {branch?.name} · {activeService.durationMin} menit
                  </div>
                  <h3
                    className="mt-1.5 text-2xl font-semibold text-[#4A142D]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {activeService.name}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#644151]">
                    {activeService.description}
                  </p>
                  <div className="mt-5 flex items-center justify-between gap-4 border-t border-[#EED3DC] pt-4">
                    <div>
                      <div className="text-[11px] text-[#7A5466]">Tarif resmi</div>
                      <div className="font-mono text-lg font-bold tabular-nums text-[#4A142D]">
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
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#A8295C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#4A142D] whitespace-nowrap shrink-0"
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

      {/* Membership VIP Cards */}
      <section id="sheren-membership" className="border-t border-[#F2D5DF] bg-[#FFF7F9] py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="salon-reveal max-w-xl">
            <p className="text-xs font-semibold text-[#A8295C]">Program Loyalitas</p>
            <h2
              className="mt-2 text-3xl font-semibold text-[#4A142D] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Keistimewaan Member VIP
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#644151]">
              Prioritas jadwal, potongan harga layanan, dan riwayat perawatan rapi untuk pelanggan
              setia Sheren Beautycentre.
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
                      ? 'border-[#4A142D] bg-[#4A142D] text-white shadow-[0_14px_34px_rgba(74,20,45,0.18)]'
                      : 'border-[#F2D5DF] bg-white text-[#4A142D]'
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
                          isHighlight ? 'text-[#FFC7DC]' : 'text-[#A8295C]'
                        }`}
                      >
                        {tier.discountPercent}%
                      </span>
                    </div>
                    <p
                      className={`mt-1 text-[11px] ${
                        isHighlight ? 'text-[#F0C8D7]' : 'text-[#7A5466]'
                      }`}
                    >
                      Potongan harga layanan
                    </p>
                    <p
                      className={`mt-4 text-xs leading-relaxed ${
                        isHighlight ? 'text-[#F7E5EC]' : 'text-[#644151]'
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
                        ? 'bg-white text-[#4A142D] hover:bg-[#FCEBF0]'
                        : 'border border-[#E2BAC8] bg-[#FFF7F9] text-[#4A142D] hover:border-[#A8295C]'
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

      {/* Flagship Pontianak Location & Active Branches */}
      <section id="sheren-lokasi" className="border-t border-[#F2D5DF] bg-white py-20">
        <div className="mx-auto max-w-6xl space-y-8 px-6">
          <div className="salon-reveal flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#A8295C]">Lokasi Resmi</p>
              <h2
                className="mt-2 text-3xl font-semibold text-[#4A142D] sm:text-4xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Kunjungi studio Sheren Beautycentre
              </h2>
            </div>
            {primaryWa && (
              <a
                href={`https://wa.me/${primaryWa}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E2BAC8] bg-[#FFF7F9] px-4 text-xs font-semibold text-[#4A142D] transition-colors hover:border-[#0B574A] whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#0B574A]" />
                Chat WhatsApp
              </a>
            )}
          </div>

          {/* Primary Google Maps Flagship Card — Exact User Info */}
          <div className="salon-reveal grid grid-cols-1 overflow-hidden rounded-3xl border border-[#F2D5DF] bg-[#FCEBF0]/55 lg:grid-cols-12">
            <div className="aspect-[16/10] w-full overflow-hidden lg:col-span-5 lg:aspect-auto">
              <img
                src={sherenExteriorImg}
                alt="Gedung Sheren Beautycentre Jl. Uray Bawadi No. 41 Pontianak"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex flex-col justify-between gap-5 p-7 lg:col-span-7">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#A8295C]">
                  Studio Utama · Google Maps Verified
                </div>
                <h3
                  className="text-3xl font-semibold text-[#4A142D]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Sheren Beautycentre Pontianak
                </h3>
                <div className="flex items-start gap-2.5 text-xs text-[#4A2A38]">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#A8295C]" />
                  <span>
                    Jl. Uray Bawadi No. 41 [Depan Pondok Pak Nur], Sungai Bangkong, Kec. Pontianak
                    Kota, Kalimantan Barat 78113
                  </span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-[#4A2A38]">
                  <Clock className="h-4 w-4 shrink-0 text-[#A8295C]" />
                  <span>Buka setiap hari pukul 09.00 – 20.00 WIB</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-[#4A2A38]">
                  <Instagram className="h-4 w-4 shrink-0 text-[#A8295C]" />
                  <span>@sheren.beautycentre · Hair Treatment @aletha.beautybar</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenBooking({ branchId: branch?.id })}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#A8295C] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#4A142D]"
                >
                  Booking sekarang
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <a
                  href={MAPS_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E2BAC8] bg-white px-4 text-xs font-semibold text-[#4A142D] hover:border-[#A8295C]"
                >
                  Buka Google Maps
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>

          {/* Connected Operational Branches */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {activeBranches.map((b) => {
              const count = db.therapists.filter((t) => t.isActive && t.branchId === b.id).length;
              return (
                <div
                  key={b.id}
                  className="salon-reveal flex flex-col justify-between space-y-4 rounded-2xl border border-[#F2D5DF] bg-[#FFF7F9] p-6"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <h4
                        className="text-xl font-semibold text-[#4A142D]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        Unit Reservasi — {b.name}
                      </h4>
                      <span className="font-mono text-xs tabular-nums text-[#7A5466]">
                        {count} terapis aktif
                      </span>
                    </div>
                    <div className="flex items-start gap-2 text-xs text-[#644151]">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A8295C]" />
                      <span>{b.address}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[#644151]">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-[#A8295C]" />
                      <span className="font-mono tabular-nums">
                        {b.phone} · WA {b.whatsapp}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenBooking({ branchId: b.id })}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A8295C] hover:underline"
                  >
                    Jadwalkan di unit {b.name}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Quiet Blush-White Footer */}
      <footer className="border-t border-[#F2D5DF] bg-[#FFF7F9] py-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-[#7A5466]">
          <div className="flex flex-wrap items-baseline gap-3">
            <span
              className="text-xl font-semibold text-[#4A142D]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Sheren Beautycentre
            </span>
            <span>· @sheren.beautycentre · Pontianak</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#sheren-gedung" className="hover:text-[#4A142D]">Gedung</a>
            <a href="#sheren-portofolio" className="hover:text-[#4A142D]">Portofolio</a>
            <a href="#sheren-layanan" className="hover:text-[#4A142D]">Harga</a>
            <a href="#sheren-lokasi" className="hover:text-[#4A142D]">Lokasi</a>
            <button
              type="button"
              onClick={onEnterErp}
              className="font-semibold text-[#A8295C] hover:text-[#4A142D] hover:underline"
            >
              Masuk Dashboard Staf
            </button>
          </div>
        </div>
      </footer>

      {/* Clean Portfolio Lightbox Modal */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2D1823]/75 p-4 backdrop-blur-xs"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="salon-panel-fade relative grid w-full max-w-3xl grid-cols-1 overflow-hidden rounded-3xl bg-white shadow-2xl md:grid-cols-12"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              className="absolute top-3 right-3 z-10 rounded-full bg-white/90 p-1.5 text-[#4A142D] shadow-sm hover:bg-[#FCEBF0]"
              aria-label="Tutup pratinjau"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="aspect-[4/4] w-full overflow-hidden bg-[#FCEBF0] md:col-span-7">
              <img
                src={lightboxItem.image}
                alt={lightboxItem.title}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex flex-col justify-between gap-5 p-6 md:col-span-5">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#A8295C]">
                  {lightboxItem.tag}
                </div>
                <h3
                  className="mt-1.5 text-2xl font-semibold text-[#4A142D]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {lightboxItem.title}
                </h3>
                <p className="mt-3 text-xs leading-relaxed text-[#644151]">
                  {lightboxItem.caption}
                </p>
                <div className="mt-4 text-[11px] text-[#7A5466]">
                  Sheren Beautycentre · Jl. Uray Bawadi No. 41, Pontianak
                </div>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    const svc = lightboxItem.serviceId;
                    setLightboxItem(null);
                    onOpenBooking({ branchId: branch?.id, serviceId: svc });
                  }}
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#A8295C] text-xs font-semibold text-white hover:bg-[#4A142D]"
                >
                  Booking treatment ini
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <a
                  href={IG_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-[#E2BAC8] bg-[#FFF7F9] text-xs font-semibold text-[#4A142D] hover:border-[#A8295C]"
                >
                  <Instagram className="h-3.5 w-3.5" />
                  Buka @sheren.beautycentre
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
