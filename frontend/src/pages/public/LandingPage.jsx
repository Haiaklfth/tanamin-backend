import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Handshake,
  LineChart,
  MapPin,
  ShieldCheck,
  Sprout,
  Star,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getRoleDashboardPath } from '../../utils/productHelpers';

const FIVE_PILLARS = [
  {
    icon: ShieldCheck,
    label: 'Transaksi aman dilindungi escrow',
  },
  {
    icon: Sprout,
    label: 'Inovasi modal Titip Tanam',
  },
  {
    icon: Handshake,
    label: 'Langsung dari petani tanpa tengkulak',
  },
  {
    icon: LineChart,
    label: 'Pantau progres kebun berkala',
  },
  {
    icon: MapPin,
    label: 'Ambil hasil panen langsung di kebun petani',
  },
];

const TITIP_TANAM_CARDS = [
  {
    title: 'Cabai Merah',
    image: '/images/cabai.jpg',
    line1: 'Skema Titip Tanam',
    line2: 'Panen segar langsung dari kebun',
  },
  {
    title: 'Bawang Merah',
    image: '/images/bawang-merah.jpg',
    line1: 'Sayuran Musiman',
    line2: 'Pemantauan kebun transparan',
  },
  {
    title: 'Jagung Manis',
    image: '/images/jagung.jpg',
    line1: 'Komoditas Palawija',
    line2: 'Kualitas panen terjamin',
  },
];

const HARVEST_WORKFLOW = [
  {
    step: '01',
    title: 'Pilih Komoditas',
    detail: 'Sayuran segar harian, buah lokal, beras & palawija pilihan.',
  },
  {
    step: '02',
    title: 'Bayar Aman Escrow',
    detail: 'Dana dijaga rekening penampung hingga pesanan terverifikasi.',
  },
  {
    step: '03',
    title: 'Pantau Berkala',
    detail: 'Catatan perkembangan kebun transparan langsung dari petani.',
  },
  {
    step: '04',
    title: 'Panen & Ambil di Kebun',
    detail:
      'Dipetik segar sesuai jadwal untuk diambil langsung di kebun petani dengan panduan rute Google Maps.',
  },
];

const IMPACT_STATS = [
  {
    value: '50+',
    label: 'mitra petani lokal terverifikasi',
  },
  {
    value: '1,2 Ton',
    label: 'hasil panen segar terdistribusi',
  },
  {
    value: '99,9%',
    label: 'transaksi terlindungi escrow',
  },
];

const TESTIMONIALS = [
  {
    name: 'Pak Maman',
    role: 'Petani Cabai · Bogor',
    avatar: '/images/testimonial-farmer.jpg',
    quote:
      'Sejak bergabung di Tanamin, saya tidak bingung lagi mencari pembeli sebelum menanam. Modal terbantu dan harga jual panen jauh lebih layak.',
  },
  {
    name: 'Rina A.',
    role: 'Pembeli Titip Tanam · Jakarta',
    avatar: null,
    initial: 'R',
    quote:
      'Sangat tenang karena bisa memantau perkembangan kebun secara berkala. Saat panen tiba, hasil sayuran dan bawangnya jauh lebih segar.',
  },
  {
    name: 'Pak Joko',
    role: 'Petani Palawija · Cianjur',
    avatar: '/images/auth-farmer.jpg',
    quote:
      'Sistem pembayaran escrow jelas dan transparan. Pencairan dana langsung diterima begitu panen selesai diserahkan kepada pembeli.',
  },
];

export default function LandingPage() {
  const { isAuthenticated, user } = useAuth();
  const dashboardPath = getRoleDashboardPath(user?.role);

  const scrollToSection = (sectionId) => {
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div id="beranda" className="bg-[#F5F4EE] text-[#1E241E]">
      <section className="relative flex min-h-[560px] items-center overflow-hidden lg:min-h-[620px]">
        <div className="absolute inset-0">
          <img
            src="/images/hero-farmer.jpg"
            alt="Petani lokal Indonesia di hamparan lahan hijau"
            className="h-full w-full object-cover object-[82%_center] sm:object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#1B261C]/80 via-[#1B261C]/48 to-[#1B261C]/15" />
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#1B261C]/35 to-transparent" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pt-28 pb-32 sm:px-6 sm:pt-36 sm:pb-36 lg:px-8">
          <div className="max-w-2xl text-left">
            <p className="mb-3 text-xs tracking-[0.08em] text-[#E7E9DF]/90 uppercase">
              B2C Agriculture &amp; Contract Farming
            </p>

            <h1 className="font-display text-3xl leading-[1.12] font-bold tracking-tight text-[#F5F4EE] sm:text-5xl lg:text-[54px]">
              Pasokan Bahan Pangan Segar Langsung dari Kebun Petani Lokal
            </h1>

            <p className="mt-5 max-w-xl text-sm leading-relaxed text-[#F5F4EE]/88 sm:text-base">
              Beli hasil panen segar yang siap diambil langsung di kebun petani
              dengan panduan rute Google Maps, atau ikut program Titip Tanam
              bersama mitra lokal terverifikasi untuk harga yang adil.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-6">
              <button
                type="button"
                onClick={() => scrollToSection('titip-tanam')}
                className="inline-flex items-center gap-2.5 rounded-full bg-[#F5F4EE] px-6 py-3 text-sm font-semibold text-[#1E241E] transition-colors hover:bg-white"
              >
                <span>Jelajahi Titip Tanam</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('katalog-info')}
                className="text-sm font-medium text-[#F5F4EE]/92 underline-offset-4 transition-colors hover:text-white hover:underline"
              >
                Lihat Hasil Tani
              </button>
            </div>
          </div>
        </div>

        <div
          className="pointer-events-none absolute inset-x-0 -bottom-px z-10 overflow-hidden leading-none"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 1440 84"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="none"
            className="block h-12 w-full sm:h-16 lg:h-20"
          >
            <path
              d="M0 44C190 8 420 0 680 30C940 60 1190 58 1440 20V84H0V44Z"
              fill="#F5F4EE"
            />
          </svg>
        </div>
      </section>

      <section
        aria-label="Keunggulan utama Tanamin"
        className="mx-auto max-w-6xl px-4 pt-8 pb-14 sm:px-6 sm:pt-10 sm:pb-20 lg:px-8"
      >
        <div className="grid grid-cols-2 gap-y-8 sm:grid-cols-3 md:grid-cols-5 md:divide-x md:divide-[#DFDED5]">
          {FIVE_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="flex flex-col items-center px-4 text-center"
              >
                <Icon
                  className="h-7 w-7 text-[#2F4231]"
                  strokeWidth={1.35}
                  aria-hidden="true"
                />
                <p className="mt-3.5 max-w-[148px] text-xs leading-snug text-[#636B62]">
                  {item.label}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section
        id="titip-tanam"
        className="scroll-mt-20 mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
      >
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="text-left lg:col-span-3 lg:pr-2">
            <p className="mb-2 text-xs tracking-wide text-[#6E766D]">
              Contract Farming
            </p>
            <h2 className="font-display text-2xl leading-[1.15] font-bold tracking-tight text-[#1E241E] sm:text-[28px]">
              Pilih program Titip Tanam yang cocok untuk Anda
            </h2>
            <p className="mt-3 text-xs leading-relaxed text-[#636B62]">
              Dukung petani sejak awal tanam dan terima hasil panen segar
              langsung dari kebunnya.
            </p>
            <Link
              to={isAuthenticated ? '/catalog?type=PRE_ORDER' : '/register'}
              className="mt-7 inline-flex items-center gap-2 text-xs font-medium text-[#1E241E] underline-offset-4 transition-colors hover:text-[#2F4231] hover:underline"
            >
              <span>
                {isAuthenticated ? 'Lihat semua proyek' : 'Daftar sekarang'}
              </span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 lg:col-span-9">
            {TITIP_TANAM_CARDS.map((card) => (
              <article
                key={card.title}
                className="flex flex-col rounded-2xl bg-white p-3.5 text-left shadow-[0_2px_12px_rgba(30,36,30,0.03)] transition-transform duration-300 hover:-translate-y-0.5"
              >
                <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#ECECE4]">
                  <img
                    src={card.image}
                    alt={card.title}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="flex flex-1 flex-col px-1.5 pt-4 pb-1.5">
                  <h3 className="font-display text-base font-bold tracking-tight text-[#1E241E]">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-xs text-[#636B62]">{card.line1}</p>
                  <p className="mt-0.5 text-xs text-[#636B62]">{card.line2}</p>

                  <div className="mt-5 pt-1">
                    <Link
                      to={
                        isAuthenticated
                          ? '/catalog?type=PRE_ORDER'
                          : '/register'
                      }
                      className="inline-flex items-center gap-2 rounded-full bg-[#2F4231] px-4 py-2 text-xs font-medium text-[#F5F4EE] transition-colors hover:bg-[#223124]"
                    >
                      <span>Selengkapnya</span>
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        id="katalog-info"
        className="scroll-mt-20 mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-24 lg:px-8"
      >
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="-rotate-2 overflow-hidden rounded-2xl bg-[#ECECE4] shadow-[0_14px_36px_rgba(30,36,30,0.08)] transition-transform duration-500 hover:rotate-0">
              <img
                src="/images/sayuran.jpg"
                alt="Hasil panen sayuran segar dan komoditas lokal Tanamin"
                loading="lazy"
                className="aspect-[16/11] w-full object-cover"
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 pl-1 text-xs text-[#6E766D]">
              <span>Sayuran Segar</span>
              <span aria-hidden="true">·</span>
              <span>Buah Lokal</span>
              <span aria-hidden="true">·</span>
              <span>Beras &amp; Palawija</span>
            </div>
          </div>

          <div className="text-left lg:col-span-6 lg:pl-6">
            <p className="mb-2 text-xs tracking-wide text-[#6E766D]">
              Hasil Tani Siap Beli
            </p>
            <h2 className="font-display text-2xl leading-[1.15] font-bold tracking-tight text-[#1E241E] sm:text-4xl">
              Lebih dari sekadar pasar pangan segar
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#636B62] sm:text-[15px]">
              Kami menciptakan akses langsung antara dapur rumah tangga dan
              kebun petani lokal. Mulai dari sayuran harian, buah lokal matang
              pohon, hingga beras dan palawija yang dipetik segar tanpa transit
              tengkulak.
            </p>

            <div
              id="cara-kerja"
              className="scroll-mt-24 mt-7 grid grid-cols-1 gap-x-6 gap-y-4 border-t border-[#DFDED5] pt-6 sm:grid-cols-2"
            >
              {HARVEST_WORKFLOW.map((item) => (
                <div key={item.step} className="text-left">
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-xs font-bold text-[#6E766D] tabular-nums">
                      {item.step}
                    </span>
                    <h3 className="font-display text-sm font-bold tracking-tight text-[#1E241E]">
                      {item.title}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#636B62]">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-5">
              <Link
                to={
                  isAuthenticated ? '/catalog?type=READY_STOCK' : '/register'
                }
                className="inline-flex items-center gap-2.5 rounded-full bg-[#2F4231] px-6 py-2.5 text-sm font-medium text-[#F5F4EE] transition-colors hover:bg-[#223124]"
              >
                <span>
                  {isAuthenticated
                    ? 'Jelajahi Katalog'
                    : 'Mulai Belanja Sekarang'}
                </span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>

              {!isAuthenticated && (
                <Link
                  to="/login"
                  className="text-xs font-medium text-[#1E241E] underline-offset-4 transition-colors hover:text-[#2F4231] hover:underline"
                >
                  Sudah punya akun? Masuk
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <section id="tentang-kami" className="scroll-mt-16 relative">
        <div
          className="pointer-events-none overflow-hidden bg-[#F5F4EE] leading-none"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 1440 72"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="none"
            className="block h-10 w-full sm:h-14"
          >
            <path
              d="M0 16C260 60 540 62 840 28C1080 2 1280 8 1440 34V72H0V16Z"
              fill="#E7E9DF"
            />
          </svg>
        </div>

        <div className="bg-[#E7E9DF] py-14 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="text-left lg:col-span-4">
                <p className="mb-2 text-xs tracking-wide text-[#636B62]">
                  Tentang Kami
                </p>
                <h2 className="font-display text-2xl leading-[1.15] font-bold tracking-tight text-[#1E241E] sm:text-[34px]">
                  Tanamin hadir untuk petani dan konsumen
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-[#636B62]">
                  Kami percaya ekosistem pangan yang sehat dibangun lewat
                  kemitraan jangka panjang. Misi kami menjaga keadilan harga
                  bagi petani lokal sekaligus menghadirkan bahan pangan segar
                  yang transparan bagi keluarga Indonesia.
                </p>
                <div className="mt-7">
                  <Link
                    to={isAuthenticated ? dashboardPath : '/register'}
                    className="inline-flex items-center gap-2.5 rounded-full bg-[#2F4231] px-5 py-2.5 text-xs font-medium text-[#F5F4EE] transition-colors hover:bg-[#223124] sm:text-sm"
                  >
                    <span>
                      {isAuthenticated
                        ? 'Buka Dashboard Saya'
                        : 'Bergabung Bersama Kami'}
                    </span>
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                  </Link>
                </div>
              </div>

              <div className="flex justify-center lg:col-span-4">
                <div className="w-full max-w-[300px] overflow-hidden rounded-2xl bg-[#DCE0D5] shadow-[0_14px_34px_rgba(30,36,30,0.08)]">
                  <img
                    src="/images/testimonial-farmer.jpg"
                    alt="Pak Maman, Petani Mitra Tanamin di kebun cabai Bogor"
                    loading="lazy"
                    className="aspect-[4/4.3] w-full object-cover"
                  />
                </div>
              </div>

              <div
                id="dampak"
                className="scroll-mt-24 grid grid-cols-1 gap-7 text-left sm:grid-cols-3 lg:col-span-4 lg:grid-cols-1 lg:pl-8"
              >
                {IMPACT_STATS.map((stat) => (
                  <div key={stat.label}>
                    <p className="font-display text-3xl font-bold tracking-tight text-[#1E241E] tabular-nums sm:text-4xl">
                      {stat.value}
                    </p>
                    <p className="mt-1 text-xs leading-snug text-[#636B62]">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div
          className="pointer-events-none overflow-hidden bg-[#E7E9DF] leading-none"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 1440 60"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="none"
            className="block h-8 w-full sm:h-12"
          >
            <path
              d="M0 32C280 0 600 4 900 32C1120 52 1300 46 1440 24V60H0V32Z"
              fill="#F5F4EE"
            />
          </svg>
        </div>
      </section>

      <section
        id="testimoni"
        className="scroll-mt-20 mx-auto max-w-6xl px-4 pt-12 pb-20 sm:px-6 sm:pt-16 sm:pb-24 lg:px-8"
      >
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div className="text-left">
            <p className="mb-2 text-xs tracking-wide text-[#6E766D]">
              Testimoni
            </p>
            <h2 className="font-display text-2xl leading-[1.15] font-bold tracking-tight text-[#1E241E] sm:text-3xl">
              Apa kata petani dan pembeli kami
            </h2>
          </div>

          <Link
            to={isAuthenticated ? dashboardPath : '/register'}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E241E] underline-offset-4 transition-colors hover:text-[#2F4231] hover:underline"
          >
            <span>
              {isAuthenticated ? 'Ke Dashboard Saya' : 'Daftar sekarang'}
            </span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>
        </div>

        <div className="mt-9 grid grid-cols-1 gap-5 md:grid-cols-3">
          {TESTIMONIALS.map((item) => (
            <article
              key={item.name}
              className="flex flex-col justify-between rounded-2xl bg-[#ECECE4] p-6 text-left"
            >
              <div>
                <div className="flex items-center gap-3">
                  {item.avatar ? (
                    <img
                      src={item.avatar}
                      alt={item.name}
                      loading="lazy"
                      className="h-10 w-10 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#DCE0D5] font-display text-sm font-bold text-[#2F4231]">
                      {item.initial}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1E241E]">
                      {item.name}
                    </p>
                    <p className="truncate text-[11px] text-[#6E766D]">
                      {item.role}
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-xs leading-relaxed text-[#636B62] sm:text-[13px]">
                  &ldquo;{item.quote}&rdquo;
                </p>
              </div>

              <div
                className="mt-5 flex items-center gap-1"
                aria-label="Rating 5 dari 5"
              >
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className="h-3.5 w-3.5 fill-[#2F4231] text-[#2F4231]"
                    strokeWidth={1.5}
                  />
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
