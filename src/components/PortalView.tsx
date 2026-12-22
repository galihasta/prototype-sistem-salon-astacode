import { useState } from 'react';
import { MapPin, Phone, Clock } from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import { formatDateID, formatIDR } from '../utils/export';

interface PortalViewProps {
  onOpenBooking: (prefill?: { branchId?: string; serviceId?: string }) => void;
}

const IMAGE_MAP = {
  hero: '/src/assets/images/salon_hero_interior_1797919849051.jpg',
  hair: '/src/assets/images/salon_hair_spa_1797919845912.jpg',
  facial: '/src/assets/images/salon_facial_care_1797919848780.jpg',
  nail: '/src/assets/images/salon_nail_studio_1797919848590.jpg',
};

export function PortalView({ onOpenBooking }: PortalViewProps) {
  const { db } = useErpStore();
  const activeBranches = db.branches.filter((b) => b.isActive);
  const activeCats = db.serviceCategories.filter((c) => c.isActive);

  const [selectedBranchId, setSelectedBranchId] = useState<string>(activeBranches[0]?.id || '');
  const [selectedCatId, setSelectedCatId] = useState<string>(activeCats[0]?.id || '');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');

  const branch = activeBranches.find((b) => b.id === selectedBranchId) || activeBranches[0];
  const category = activeCats.find((c) => c.id === selectedCatId) || activeCats[0];
  const catServices = db.services.filter((s) => s.isActive && s.categoryId === category?.id);
  const activeService =
    catServices.find((s) => s.id === selectedServiceId) || catServices[0] || null;

  const activePromos = db.promos.filter(
    (p) => p.isActive && (p.branchId === 'all' || p.branchId === branch?.id),
  );

  const heroImage = IMAGE_MAP.hero;
  const catImage = category ? IMAGE_MAP[category.imageKey] || IMAGE_MAP.hair : IMAGE_MAP.hair;

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="grid grid-cols-1 items-stretch overflow-hidden rounded-2xl border border-[#E4DEE1] bg-white lg:grid-cols-12">
        <div className="flex flex-col justify-between p-7 lg:col-span-5">
          <div>
            <p className="text-xs font-semibold text-[#A81E55]">Portal Layanan Pelanggan</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#221A1F] [text-wrap:balance]">
              Daftar harga resmi dan reservasi member VIP
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#5C4F56]">
              Seluruh kategori layanan, harga per cabang, promo aktif, dan informasi kontak
              tersinkron langsung dengan Master Data ERP Salon.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenBooking({ branchId: branch?.id })}
              className="rounded-lg bg-[#A81E55] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#8C1746] whitespace-nowrap shrink-0"
            >
              Booking member VIP
            </button>
            <a
              href="#portal-harga"
              className="rounded-lg border border-[#CFC6CB] bg-white px-4 py-2.5 text-sm font-semibold text-[#221A1F] transition-colors hover:border-[#A81E55] whitespace-nowrap shrink-0"
            >
              Lihat price list
            </a>
          </div>
        </div>
        <div className="relative min-h-[260px] bg-[#E9E2E5] lg:col-span-7">
          <img
            src={heroImage}
            alt="Interior salon modern dengan cermin kuningan dan pencahayaan hangat"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
      </section>

      {/* Active Promos */}
      {activePromos.length > 0 && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {activePromos.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-xl border border-[#E4DEE1] bg-[#3A1230] p-5 text-white"
            >
              <div>
                <div className="text-xs font-medium text-[#F2B5CC]">
                  {p.branchId === 'all'
                    ? 'Semua cabang'
                    : `Khusus cabang ${db.branches.find((b) => b.id === p.branchId)?.name || ''}`}{' '}
                  · Berlaku s.d. {formatDateID(p.validUntil)}
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-4">
                  <h2 className="text-lg font-bold">{p.title}</h2>
                  <span className="font-mono text-sm font-semibold text-[#F7DCE7] whitespace-nowrap">
                    {p.discountLabel}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#E8D6DF]">{p.subtitle}</p>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Price List Section */}
      <section id="portal-harga" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#221A1F]">Daftar harga per cabang</h2>
            <p className="text-xs text-[#6B5F66]">
              Pilih cabang dan kategori untuk melihat detail layanan dan estimasi durasi
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-[#E4DEE1] bg-white p-1">
              {activeBranches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBranchId(b.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    branch?.id === b.id
                      ? 'bg-[#3A1230] text-white'
                      : 'text-[#4F4349] hover:bg-[#F5F1F3]'
                  }`}
                >
                  {b.name}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-[#E4DEE1] bg-white p-1">
              {activeCats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedCatId(c.id);
                    setSelectedServiceId('');
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    category?.id === c.id
                      ? 'bg-[#A81E55] text-white'
                      : 'text-[#4F4349] hover:bg-[#F5F1F3]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <div className="divide-y divide-[#EAE5E7] overflow-hidden rounded-xl border border-[#E4DEE1] bg-white lg:col-span-7">
            {catServices.length === 0 ? (
              <div className="p-6 text-sm text-[#6B5F66]">
                Belum ada layanan aktif pada kategori ini. Tambahkan lewat Master Data.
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
                      isSel ? 'bg-[#FBF3F6]' : 'bg-white hover:bg-[#FAF8F9]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#221A1F]">{svc.name}</div>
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

          <div className="overflow-hidden rounded-xl border border-[#E4DEE1] bg-white lg:col-span-5">
            <div className="aspect-[4/3] w-full bg-[#EAE3E6]">
              <img
                src={catImage}
                alt={`Ilustrasi kategori perawatan ${category?.name || 'salon'}`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            {activeService ? (
              <div className="p-5">
                <div className="text-xs font-medium text-[#6B5F66]">
                  {category?.name} · Cabang {branch?.name} · {activeService.durationMin} menit
                </div>
                <h3 className="mt-1 text-xl font-bold text-[#221A1F]">{activeService.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#554950]">
                  {activeService.description}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-[#EFEBED] pt-4">
                  <div>
                    <div className="text-xs text-[#6B5F66]">Harga layanan</div>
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
                    className="rounded-lg bg-[#A81E55] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#8C1746] whitespace-nowrap shrink-0"
                  >
                    Booking layanan ini
                  </button>
                </div>
                <p className="mt-2 text-[11px] text-[#7D7178]">
                  Layanan dan cabang terpilih otomatis diteruskan ke formulir booking VIP.
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Branches & Contact */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#221A1F]">Informasi cabang &amp; kontak</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {activeBranches.map((b) => (
            <div key={b.id} className="rounded-xl border border-[#E4DEE1] bg-white p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#221A1F]">Cabang {b.name}</h3>
                <span className="font-mono text-xs text-[#6B5F66]">
                  {db.therapists.filter((t) => t.isActive && t.branchId === b.id).length} terapis aktif
                </span>
              </div>
              <div className="flex items-start gap-2 text-xs text-[#4A3F45]">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A81E55]" />
                <span>{b.address}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#4A3F45]">
                <Clock className="h-3.5 w-3.5 shrink-0 text-[#A81E55]" />
                <span>Buka setiap hari pukul {b.openHours}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#4A3F45]">
                <Phone className="h-3.5 w-3.5 shrink-0 text-[#A81E55]" />
                <span className="font-mono tabular-nums">
                  {b.phone} · WA {b.whatsapp}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
