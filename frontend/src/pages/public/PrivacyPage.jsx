import {
  ArrowRight,
  CalendarDays,
  Database,
  FileKey2,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { FALLBACK_WHATSAPP_NUMBER } from '../../utils/productHelpers';

const sections = [
  {
    id: 'data-dikumpulkan',
    title: 'Informasi & Data yang Kami Kumpulkan',
    content: (
      <ul className="list-disc space-y-3 pl-5 marker:text-[#1E4D2B]">
        <li>
          <strong>Data identitas & akun:</strong> nama lengkap, alamat email,
          kata sandi yang disimpan dalam bentuk hash, dan peran akun sebagai
          Pembeli, Mitra Petani, atau Admin.
        </li>
        <li>
          <strong>Data kontak koordinasi:</strong> nomor telepon atau WhatsApp
          aktif untuk keperluan komunikasi dan koordinasi pengambilan hasil
          panen.
        </li>
        <li>
          <strong>Data kebun & lokasi Mitra Petani:</strong> nama kebun,
          deskripsi komoditas, alamat wilayah, serta titik koordinat lokasi yang
          digunakan untuk menampilkan kebun pada Google Maps.
        </li>
        <li>
          <strong>Data transaksi & pembayaran escrow:</strong> rincian pesanan,
          file bukti transfer yang diunggah Pembeli, serta nomor rekening bank
          Mitra Petani untuk pencairan dana (<em>payout</em>).
        </li>
        <li>
          <strong>Konten & aktivitas pengguna:</strong> foto profil, foto
          komoditas, foto laporan progres <em>Titip Tanam</em>, ulasan,
          penilaian bintang, dan komentar pada halaman produk.
        </li>
      </ul>
    ),
  },
  {
    id: 'tujuan-penggunaan',
    title: 'Tujuan Penggunaan Data',
    content: (
      <ul className="list-disc space-y-3 pl-5 marker:text-[#1E4D2B]">
        <li>
          Memverifikasi pendaftaran akun Mitra Petani dan produk sebelum
          ditampilkan di katalog.
        </li>
        <li>
          Memproses pesanan, memvalidasi pembayaran <em>escrow</em>, dan
          menyalurkan pencairan dana (<em>payout</em>) kepada penerima yang
          tepat.
        </li>
        <li>
          Menampilkan titik lokasi kebun pada Google Maps untuk mendukung
          pengambilan mandiri (<em>Pure Self-Pickup</em>).
        </li>
        <li>
          Menyediakan tautan <strong>Direct Chat WhatsApp</strong> agar Pembeli
          dan Mitra Petani dapat menyepakati jadwal pengambilan panen secara
          langsung.
        </li>
        <li>
          Menampilkan laporan perkembangan <em>Titip Tanam</em> dan ulasan
          komunitas untuk mendukung transparansi transaksi.
        </li>
      </ul>
    ),
  },
  {
    id: 'visibilitas-data',
    title: 'Visibilitas & Pembagian Data Antar-Pengguna',
    content: (
      <div className="space-y-4">
        <p>
          <strong>Data untuk transaksi:</strong> nama kebun, nama petani, titik
          lokasi Google Maps, dan nomor WhatsApp Mitra Petani ditampilkan kepada
          calon Pembeli maupun Pembeli aktif untuk mendukung koordinasi
          <em> self-pickup</em>. Nama dan nomor WhatsApp Pembeli ditampilkan
          kepada Mitra Petani terkait pada daftar pesanan masuk.
        </p>
        <p>
          <strong>Data yang dijaga kerahasiaannya:</strong> kata sandi dalam
          bentuk hash, file bukti transfer, dan nomor rekening pencairan Mitra
          Petani tidak ditampilkan kepada pengguna lain. Data tersebut dapat
          diakses oleh pemilik akun terkait dan Admin TANAMIN untuk keperluan
          verifikasi transaksi.
        </p>
      </div>
    ),
  },
  {
    id: 'penyimpanan-keamanan',
    title: 'Penyimpanan & Keamanan Data',
    content: (
      <ul className="list-disc space-y-3 pl-5 marker:text-[#1E4D2B]">
        <li>
          Data inti akun, produk, dan pesanan disimpan pada basis data TANAMIN.
          Akses ke fitur dan data dibatasi berdasarkan peran pengguna
          (<code>CUSTOMER</code>, <code>FARMER</code>, atau <code>ADMIN</code>)
          dan sesi autentikasi token (JWT).
        </li>
        <li>
          Kata sandi disimpan sebagai hash, bukan dalam bentuk teks biasa.
          Pengguna tetap bertanggung jawab menjaga kerahasiaan kredensial dan
          perangkat yang digunakan untuk mengakses akun.
        </li>
        <li>
          Sebagian preferensi sesi, data profil, dan data foto dapat disimpan
          secara lokal pada peramban (<em>browser storage</em>), dengan
          pemisahan data profil berdasarkan ID akun.
        </li>
      </ul>
    ),
  },
  {
    id: 'layanan-pihak-ketiga',
    title: 'Integrasi Layanan Pihak Ketiga',
    content: (
      <p>
        TANAMIN terhubung dengan Google Maps untuk navigasi menuju kebun dan
        WhatsApp melalui tautan <code>wa.me</code> untuk komunikasi langsung.
        Ketika pengguna membuka layanan eksternal tersebut, penggunaan data
        setelah meninggalkan platform TANAMIN mengikuti kebijakan privasi
        penyedia layanan masing-masing.
      </p>
    ),
  },
  {
    id: 'hak-pengguna',
    title: 'Hak & Kendali Pengguna atas Data',
    content: (
      <ul className="list-disc space-y-3 pl-5 marker:text-[#1E4D2B]">
        <li>
          Pengguna dapat meninjau dan memperbarui nama, foto profil, nomor
          WhatsApp, informasi kebun, maupun detail rekening pencairan melalui
          halaman <strong>Profil Saya</strong>.
        </li>
        <li>
          Pengguna dapat menghubungi Admin TANAMIN jika membutuhkan bantuan
          untuk memperbarui data verifikasi atau menonaktifkan akun.
        </li>
      </ul>
    ),
  },
  {
    id: 'pembaruan-kontak',
    title: 'Pembaruan Kebijakan Privasi & Kontak',
    content: (
      <p>
        Kebijakan Privasi ini dapat diperbarui untuk mengikuti perkembangan
        fitur TANAMIN. Perubahan akan ditampilkan pada halaman ini. Jika memiliki
        pertanyaan tentang pengelolaan data pribadi, hubungi Admin TANAMIN
        melalui tombol bantuan di bawah.
      </p>
    ),
  },
];

const contents = sections.map(({ id, title }, index) => ({
  id,
  title: `Bagian ${index + 1} — ${title}`,
}));

export default function PrivacyPage() {
  const adminWhatsAppUrl = `https://wa.me/${FALLBACK_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    'Halo Admin TANAMIN, saya ingin bertanya mengenai Kebijakan Privasi.',
  )}`;

  const scrollToSection = (event, id) => {
    event.preventDefault();
    document.getElementById(id)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <header className="relative isolate overflow-hidden rounded-3xl bg-[#1E4D2B] p-6 text-white shadow-xs sm:p-8 md:p-12">
        <img
          src="/images/hero-farmer.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-[82%_center] sm:object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#163A20]/95 via-[#1E4D2B]/82 to-[#1E4D2B]/60" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-[#F5F4EE] sm:text-sm">
            <FileKey2 className="h-4 w-4" />
            Perlindungan Data &amp; Privasi Pengguna
          </span>
          <h1 className="font-display mt-5 text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
            Kebijakan Privasi
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#EBF2EC] sm:text-base">
            Penjelasan mengenai cara TANAMIN mengumpulkan, menggunakan, dan
            melindungi data Pembeli serta Mitra Petani.
          </p>
          <p className="mt-6 inline-flex items-center gap-2 text-xs font-medium text-[#EBF2EC] sm:text-sm">
            <CalendarDays className="h-4 w-4" />
            Terakhir diperbarui: Desember 2026
          </p>
        </div>
      </header>

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
        <aside className="lg:sticky lg:top-24 lg:col-span-4">
          <nav
            aria-label="Daftar isi kebijakan privasi"
            className="rounded-3xl border border-[#E6E1D6] bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="mb-4 flex items-center gap-2 text-[#1E4D2B]">
              <ShieldCheck className="h-5 w-5" />
              <h2 className="font-display text-lg font-bold">Daftar Isi</h2>
            </div>
            <ol className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
              {contents.map((item, index) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    onClick={(event) => scrollToSection(event, item.id)}
                    className="group flex items-start gap-3 rounded-xl px-3 py-2.5 text-sm text-[#5A655D] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                  >
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EBF2EC] text-[11px] font-bold text-[#1E4D2B] transition-colors group-hover:bg-[#1E4D2B] group-hover:text-white">
                      {index + 1}
                    </span>
                    <span>{item.title}</span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>

        <div className="lg:col-span-8">
          <article className="space-y-8 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs sm:p-8 md:p-10">
            {sections.map((section, index) => (
              <section
                id={section.id}
                key={section.id}
                className="scroll-mt-24 border-b border-[#E6E1D6] pb-8 last:border-b-0 last:pb-0"
              >
                <div className="flex items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EBF2EC] text-sm font-extrabold text-[#1E4D2B]">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold tracking-[0.12em] text-[#6E766D] uppercase">
                      Bagian {index + 1}
                    </p>
                    <h2 className="font-display mt-1 text-xl leading-snug font-bold tracking-tight text-[#18221B] sm:text-2xl">
                      {section.title}
                    </h2>
                  </div>
                </div>
                <div className="mt-5 space-y-4 pl-0 text-sm leading-7 text-[#4D5A50] sm:pl-14 sm:text-base">
                  {section.content}
                </div>
              </section>
            ))}
          </article>

          <section className="mt-6 flex flex-col gap-5 rounded-3xl border border-[#1E4D2B]/15 bg-[#EBF2EC] p-6 sm:p-8 md:flex-row md:items-center md:justify-between">
            <div>
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#1E4D2B]">
                <Database className="h-4 w-4" />
                Butuh informasi lebih lanjut?
              </span>
              <h2 className="font-display mt-2 text-xl font-bold text-[#18221B]">
                Kelola data dan privasi Anda
              </h2>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-[#5A655D]">
                Baca ketentuan penggunaan TANAMIN atau hubungi Admin jika
                membutuhkan bantuan terkait data pribadi.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
              <Link
                to="/syarat-ketentuan"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1E4D2B] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#163A20]"
              >
                Syarat &amp; Ketentuan
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href={adminWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#1E4D2B]/25 bg-white px-5 py-3 text-sm font-bold text-[#1E4D2B] transition-colors hover:bg-[#F7F4EE]"
              >
                <MessageCircle className="h-4 w-4" />
                Hubungi Admin via WhatsApp
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
