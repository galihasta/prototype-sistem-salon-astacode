import { useState } from 'react';
import {
  MapPin,
  Phone,
  Clock,
  ArrowRight,
  Maximize2,
  Minimize2,
  MessageCircle,
} from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import { formatDateID, formatIDR } from '../utils/export';

interface PortalViewProps {
  onOpenBooking: (prefill?: { branchId?: string; serviceId?: string }) => void;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

const IMAGE_MAP = {
  hero: '/src/assets/images/salon_hero_interior_1797919849051.jpg',
  hair: '/src/assets/images/salon_hair_spa_1797919845912.jpg',
  facial: '/src/assets/images/salon_facial_care_1797919848780.jpg',
  nail: '/src/assets/images/salon_nail_studio_1797919848590.jpg',
  suite: '/src/assets/images/sheren_styling_suite_1797921679169.jpg',
  ritual: '/src/assets/images/sheren_botanical_ritual_1797921679666.jpg',
};

export function PortalView({
  onOpenBooking,
  fullscreen = false,
  onToggleFullscreen,
}: PortalViewProps) {
  const { db } = useErpStore();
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
    <div
      className={`bg-[#FAF7F5] text-[#221A1F] ${
        fullscreen ? 'min-h-screen' : 'rounded-2xl border border-[#E5DCD9] overflow-hidden'
      }`}
    >
      {/* Editorial Top Bar — 3 clean zones */}
      <header className="sticky top-0 z-20 border-b border-[#E5DCD9] bg-[#FAF7F5]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
          <a
            href="#sheren-top"
            className="text-2xl font-semibold tracking-tight text-[#221A1F] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Sheren Beautycentre
          </a>

          <nav className="hidden items-center gap-7 text-xs font-medium text-[#5C4F56] md:flex">
            <a
              href="#sheren-signature"
              className="transition-colors hover:text-[#221A1F] whitespace-nowrap shrink-0"
            >
              Signature
            </a>
            <a
              href="#sheren-layanan"
              className="transition-colors hover:text-[#221A1F] whitespace-nowrap shrink-0"
            >
              Layanan
            </a>
            <a
              href="#sheren-membership"
              className="transition-colors hover:text-[#221A1F] whitespace-nowrap shrink-0"
            >
              Membership
            </a>
            <a
              href="#sheren-cabang"
              className="transition-colors hover:text-[#221A1F] whitespace-nowrap shrink-0"
            >
              Cabang
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D8CECB] bg-white px-3 text-xs font-semibold text-[#3A3035] transition-colors hover:border-[#9D2152] whitespace-nowrap shrink-0"
                title={fullscreen ? 'Kembali ke tampilan ERP' : 'Pratinjau landing page layar penuh'}
              >
                {fullscreen ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Kembali ke ERP</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Layar penuh</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenBooking({ branchId: branch?.id })}
              className="h-9 rounded-lg bg-[#3A1230] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#9D2152] whitespace-nowrap shrink-0"
            >
              Reservasi VIP
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split — Calm, Luxury, Editorial */}
      <section id="sheren-top" className="mx-auto max-w-6xl px-6 py-12 lg:py-16">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <p className="text-xs font-medium text-[#9D2152]">
                Sheren Beautycentre · Multi-Cabang Indonesia
              </p>
              <h1
                className="mt-4 text-4xl font-semibold leading-[1.06] tracking-tight text-[#221A1F] sm:text-5xl lg:text-[56px] [text-wrap:balance]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Ruang perawatan rambut, wajah, dan kuku dengan standar studio modern.
              </h1>
              <p className="mt-5 max-w-lg text-sm leading-relaxed text-[#5C4F56]">
                Dirancang untuk menghadirkan pengalaman one-stop beauty care yang tenang, higienis,
                dan terukur. Seluruh jadwal, harga resmi per cabang, serta benefit member VIP
                terhubung langsung ke sistem reservasi kami.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenBooking({ branchId: branch?.id })}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#3A1230] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#9D2152] whitespace-nowrap shrink-0"
                >
                  Booking member VIP
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <a
                  href="#sheren-layanan"
                  className="inline-flex h-11 items-center rounded-lg border border-[#CFC4C1] bg-white px-5 text-xs font-semibold text-[#221A1F] transition-colors hover:border-[#9D2152] whitespace-nowrap shrink-0"
                >
                  Jelajahi price list
                </a>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-[#E5DCD9] pt-6">
              <div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-[#221A1F]">
                  {activeBranches.length}
                </div>
                <div className="mt-0.5 text-xs text-[#6B5F66]">Cabang resmi aktif</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-[#221A1F]">
                  {activeServices.length}
                </div>
                <div className="mt-0.5 text-xs text-[#6B5F66]">Menu perawatan</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-[#221A1F]">
                  {totalTherapists}
                </div>
                <div className="mt-0.5 text-xs text-[#6B5F66]">Terapis profesional</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[340px] overflow-hidden rounded-2xl bg-[#E8DFDC]">
              <img
                src={IMAGE_MAP.hero}
                alt="Interior elegan Sheren Beautycentre dengan pencahayaan hangat dan cermin lengkung"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Active Promos Band — Deep Plum Luxury */}
      {activePromos.length > 0 && (
        <section className="bg-[#3A1230] text-white">
          <div className="mx-auto grid max-w-6xl grid-cols-1 divide-y divide-white/15 px-6 md:grid-cols-2 md:divide-y-0 md:divide-x">
            {activePromos.map((p) => (
              <div key={p.id} className="flex flex-col justify-between gap-3 py-7 md:px-8 md:first:pl-0 md:last:pr-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs text-[#F2BDD2]">
                    {p.branchId === 'all'
                      ? 'Berlaku di semua cabang'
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

      {/* Signature Editorial Asymmetric Bento */}
      <section id="sheren-signature" className="mx-auto max-w-6xl px-6 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#9D2152]">Pengalaman Studio</p>
            <h2
              className="mt-2 text-3xl font-semibold leading-tight text-[#221A1F] sm:text-4xl [text-wrap:balance]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Standar perawatan menyeluruh dari ujung rambut hingga kuku
            </h2>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-[#6B5F66]">
            Setiap cabang menjalankan SOP sterilisasi alat, estimasi durasi transparan, dan
            pencatatan riwayat kunjungan member secara terintegrasi.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <article className="group space-y-3 lg:col-span-7">
            <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#E8DFDC]">
              <img
                src={IMAGE_MAP.suite}
                alt="Ruang styling rambut Sheren Beautycentre dengan cermin kuningan dan meja travertine"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
            </div>
            <div className="flex items-baseline justify-between gap-4 pt-1">
              <h3
                className="text-2xl font-semibold text-[#221A1F]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                01. Hair Styling &amp; Treatment Suite
              </h3>
              <span className="text-xs text-[#6B5F66] whitespace-nowrap">
                Ruang privat &amp; nyaman
              </span>
            </div>
            <p className="max-w-lg text-xs leading-relaxed text-[#5C4F56]">
              Konsultasi potongan, blow, coloring, smoothing, dan hair spa dengan terapis
              terjadwal tanpa antre panjang.
            </p>
          </article>

          <article className="group space-y-3 lg:col-span-5">
            <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#E8DFDC]">
              <img
                src={IMAGE_MAP.ritual}
                alt="Rangkaian perawatan botanikal dan handuk linen bersih di atas nampan batu travertine"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
            </div>
            <div className="pt-1">
              <h3
                className="text-2xl font-semibold text-[#221A1F]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                02. Ritual Rambut &amp; Formulasi Pilihan
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[#5C4F56]">
              Rangkaian serum dan masker rambut pilihan untuk membantu menutrisi kulit kepala
              dan menjaga kilau alami rambut.
            </p>
          </article>

          <article className="group space-y-3 lg:col-span-5">
            <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#E8DFDC]">
              <img
                src={IMAGE_MAP.facial}
                alt="Sesi perawatan wajah dan relaksasi di ruang facial yang tenang"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
            </div>
            <div className="pt-1">
              <h3
                className="text-2xl font-semibold text-[#221A1F]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                03. Facial &amp; Relaksasi Wajah
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[#5C4F56]">
              Pembersihan mendalam, totok wajah, dan masker hidrasi dalam ruang redup untuk
              menenangkan kulit setelah aktivitas harian.
            </p>
          </article>

          <article className="group space-y-3 lg:col-span-7">
            <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#E8DFDC]">
              <img
                src={IMAGE_MAP.nail}
                alt="Studio perawatan kuku manicure dan pedicure dengan nuansa netral lembut"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
            </div>
            <div className="flex items-baseline justify-between gap-4 pt-1">
              <h3
                className="text-2xl font-semibold text-[#221A1F]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                04. Studio Manicure &amp; Pedicure
              </h3>
              <span className="text-xs text-[#6B5F66] whitespace-nowrap">
                Alat tersterilisasi setiap sesi
              </span>
            </div>
            <p className="max-w-lg text-xs leading-relaxed text-[#5C4F56]">
              Perawatan kuku tangan dan kaki, kutikula, hingga poles rapi dengan nuansa warna
              elegan yang selaras untuk keseharian maupun acara spesial.
            </p>
          </article>
        </div>
      </section>

      {/* Interactive Price List synced directly to ERP Master Data */}
      <section
        id="sheren-layanan"
        className="border-y border-[#E5DCD9] bg-white py-16"
      >
        <div className="mx-auto max-w-6xl px-6 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#9D2152]">Menu Resmi &amp; Transparan</p>
              <h2
                className="mt-2 text-3xl font-semibold text-[#221A1F] sm:text-4xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Daftar harga per cabang
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-[#E5DCD9] bg-[#FAF7F5] p-1">
                {activeBranches.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBranchId(b.id)}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      branch?.id === b.id
                        ? 'bg-[#3A1230] text-white'
                        : 'text-[#5C4F56] hover:text-[#221A1F]'
                    }`}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-[#E5DCD9] bg-[#FAF7F5] p-1">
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

          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            {/* Editorial Price Ledger */}
            <div className="divide-y divide-[#ECE4E1] border-y border-[#E5DCD9] lg:col-span-7">
              {catServices.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#6B5F66]">
                  Belum ada layanan aktif pada kategori ini. Tambahkan melalui Master Data.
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
                      className={`flex w-full items-center justify-between gap-4 px-4 py-4 text-left transition-colors ${
                        isSel ? 'bg-[#FBF3F6]' : 'bg-white hover:bg-[#FAF7F5]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#221A1F]">{svc.name}</div>
                        <div className="mt-0.5 text-xs text-[#6B5F66]">
                          Estimasi durasi {svc.durationMin} menit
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

            {/* Selected Service Preview */}
            <div className="overflow-hidden rounded-2xl border border-[#E5DCD9] bg-[#FAF7F5] lg:col-span-5">
              <div className="aspect-[4/3] w-full bg-[#E8DFDC]">
                <img
                  src={catImage}
                  alt={`Ilustrasi perawatan ${category?.name || 'Sheren Beautycentre'}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              {activeService && (
                <div className="p-6">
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
                  <div className="mt-5 flex items-center justify-between gap-4 border-t border-[#E5DCD9] pt-4">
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

      {/* Membership Privilege Matrix */}
      <section id="sheren-membership" className="mx-auto max-w-6xl px-6 py-16">
        <div className="max-w-xl">
          <p className="text-xs font-medium text-[#9D2152]">Program Loyalitas</p>
          <h2
            className="mt-2 text-3xl font-semibold text-[#221A1F] sm:text-4xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Keistimewaan Member VIP
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#5C4F56]">
            Member VIP mendapatkan akses booking antrian prioritas secara online, riwayat layanan
            tercatat rapi, serta potongan harga sesuai tingkat keanggotaan.
          </p>
        </div>

        <div className="mt-8 overflow-x-auto border-y border-[#E5DCD9]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5DCD9] text-[#6B5F66]">
                <th className="py-3 pr-6 font-semibold">Tingkat member</th>
                <th className="py-3 px-4 font-semibold">Potongan layanan</th>
                <th className="py-3 px-4 font-semibold">Hak prioritas &amp; benefit</th>
                <th className="py-3 pl-4 text-right font-semibold">Reservasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE4E1]">
              {activeTiers.map((tier) => (
                <tr key={tier.id}>
                  <td
                    className="py-4 pr-6 text-xl font-semibold text-[#221A1F] whitespace-nowrap"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {tier.name}
                  </td>
                  <td className="py-4 px-4 font-mono text-sm font-semibold tabular-nums text-[#9D2152]">
                    {tier.discountPercent}%
                  </td>
                  <td className="py-4 px-4 text-[#4A3F45]">{tier.benefit}</td>
                  <td className="py-4 pl-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenBooking({ branchId: branch?.id })}
                      className="text-xs font-semibold text-[#3A1230] hover:text-[#9D2152] hover:underline"
                    >
                      Jadwalkan kunjungan
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Branches & Contact */}
      <section id="sheren-cabang" className="border-t border-[#E5DCD9] bg-white py-16">
        <div className="mx-auto max-w-6xl px-6 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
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
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#CFC4C1] bg-[#FAF7F5] px-4 text-xs font-semibold text-[#221A1F] hover:border-[#9D2152] whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#0B574A]" />
                Hubungi WhatsApp
              </a>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {activeBranches.map((b) => {
              const count = db.therapists.filter((t) => t.isActive && t.branchId === b.id).length;
              return (
                <div
                  key={b.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E5DCD9] bg-[#FAF7F5] p-6 space-y-4"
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
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onOpenBooking({ branchId: b.id })}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3A1230] hover:text-[#9D2152] hover:underline"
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

      {/* Quiet Luxury Footer */}
      <footer className="border-t border-[#E5DCD9] bg-[#FAF7F5] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-[#6B5F66]">
          <div className="flex items-baseline gap-3">
            <span
              className="text-xl font-semibold text-[#221A1F]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Sheren Beautycentre
            </span>
            <span>· Portal layanan &amp; reservasi resmi</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#sheren-signature" className="hover:text-[#221A1F]">
              Signature
            </a>
            <a href="#sheren-layanan" className="hover:text-[#221A1F]">
              Layanan
            </a>
            <a href="#sheren-cabang" className="hover:text-[#221A1F]">
              Cabang
            </a>
            {fullscreen && onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="font-semibold text-[#3A1230] hover:underline"
              >
                Kembali ke ERP
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
