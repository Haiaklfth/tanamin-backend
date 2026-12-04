import {
  CalendarDays,
  FileText,
  MessageCircle,
  ShieldCheck,
  Sprout,
} from 'lucide-react';
import { FALLBACK_WHATSAPP_NUMBER } from '../../utils/productHelpers';

const articles = [
  {
    id: 'pasal-1',
    title: 'Ruang Lingkup & Peran Platform TANAMIN',
    content: (
      <p>
        TANAMIN adalah platform digital yang menghubungkan Pembeli secara langsung
        dengan Mitra Petani lokal terverifikasi. Platform menyediakan transaksi
        hasil panen siap beli (<em>Ready Stock</em>) dan pembiayaan tanam bersama
        melalui program <em>Titip Tanam</em> atau <em>Contract Farming</em>.
        TANAMIN menyediakan sarana informasi, komunikasi, pencatatan pesanan,
        serta pengelolaan pembayaran sesuai fitur yang tersedia di aplikasi.
      </p>
    ),
  },
  {
    id: 'pasal-2',
    title: 'Pendaftaran & Kewajiban Akun Pengguna',
    content: (
      <ul className="list-disc space-y-3 pl-5 marker:text-[#1E4D2B]">
        <li>
          Pembeli wajib memberikan nama yang benar dan nomor WhatsApp aktif
          untuk koordinasi pesanan serta pengambilan panen.
        </li>
        <li>
          Mitra Petani wajib menjalani verifikasi Admin dan melengkapi identitas
          kebun, titik koordinat Google Maps yang akurat, nomor WhatsApp aktif,
          serta nomor rekening bank yang valid untuk pencairan dana.
        </li>
        <li>
          Setiap pengguna bertanggung jawab menjaga keamanan akun dan memastikan
          informasi yang dicantumkan tetap benar serta terbaru.
        </li>
      </ul>
    ),
  },
  {
    id: 'pasal-3',
    title: 'Ketentuan Transaksi Ready Stock vs Titip Tanam',
    content: (
      <ul className="list-disc space-y-3 pl-5 marker:text-[#1E4D2B]">
        <li>
          <strong>Ready Stock:</strong> Pembelian komoditas siap panen mengikuti
          ketersediaan stok aktual di kebun Mitra Petani.
        </li>
        <li>
          <strong>Titip Tanam (<em>Pre-Order</em>):</strong> Pembeli memesan slot
          budidaya sejak masa tanam. Tanggal panen yang tercantum merupakan
          estimasi dan dapat berubah mengikuti kondisi budidaya.
        </li>
        <li>
          Mitra Petani wajib melaporkan perkembangan lahan secara berkala dari
          0% hingga 100% beserta foto kondisi tanaman melalui fitur{' '}
          <strong>Update Progres Tanam</strong>.
        </li>
        <li>
          Jika terjadi kendala alami seperti cuaca ekstrem atau serangan hama,
          Mitra Petani wajib menyampaikan kondisi tersebut secara transparan
          kepada Pembeli dan Admin.
        </li>
      </ul>
    ),
  },
  {
    id: 'pasal-4',
    title: 'Sistem Pembayaran Escrow & Pencairan Dana (Payout)',
    content: (
      <ul className="list-disc space-y-3 pl-5 marker:text-[#1E4D2B]">
        <li>
          Pembayaran ditransfer ke rekening penampungan (<em>escrow</em>) resmi
          TANAMIN dan diverifikasi Admin sebelum pesanan diteruskan kepada Mitra
          Petani.
        </li>
        <li>
          Dana hasil transaksi dicairkan (<em>payout</em>) oleh Admin ke rekening
          Mitra Petani setelah hasil panen diambil Pembeli dan status pesanan
          dikonfirmasi selesai (<code>COMPLETED</code>).
        </li>
        <li>
          Pengguna wajib mengikuti petunjuk pembayaran dan menyampaikan bukti
          pembayaran yang benar melalui fitur yang tersedia.
        </li>
      </ul>
    ),
  },
  {
    id: 'pasal-5',
    title: 'Kebijakan Pengambilan Mandiri (Pure Self-Pickup)',
    content: (
      <ul className="list-disc space-y-3 pl-5 marker:text-[#1E4D2B]">
        <li>
          TANAMIN menerapkan sistem <strong>Pure Self-Pickup</strong> dan tidak
          menyediakan layanan pengiriman atau kurir. Pembeli mengambil hasil
          panen langsung di lokasi kebun Mitra Petani sesuai titik navigasi
          Google Maps pada detail produk dan pesanan.
        </li>
        <li>
          Pembeli wajib mengoordinasikan jadwal kedatangan terlebih dahulu dengan
          Mitra Petani melalui tombol <strong>Direct Chat WhatsApp</strong> yang
          tersedia di aplikasi.
        </li>
      </ul>
    ),
  },
  {
    id: 'pasal-6',
    title: 'Sistem Penilaian (Dual-Rating), Ulasan & Komentar',
    content: (
      <ul className="list-disc space-y-3 pl-5 marker:text-[#1E4D2B]">
        <li>
          Setelah panen diterima, Pembeli dapat memberikan penilaian bintang
          secara terpisah untuk <strong>Kualitas Produk</strong> dan{' '}
          <strong>Pelayanan Petani</strong>, beserta ulasan tertulis.
        </li>
        <li>
          Pengguna dilarang mengunggah bukti pembayaran palsu, melakukan spam
          pada kolom diskusi atau komentar katalog, maupun mencantumkan informasi
          kebun yang menyesatkan.
        </li>
        <li>
          Pengguna bertanggung jawab atas isi ulasan dan komentar yang
          dipublikasikan melalui akun masing-masing.
        </li>
      </ul>
    ),
  },
  {
    id: 'pasal-7',
    title: 'Penyelesaian Kendala & Layanan Bantuan',
    content: (
      <p>
        Jika terdapat ketidaksesuaian jumlah atau kualitas panen saat pengambilan
        di kebun, maupun keterlambatan konfirmasi pesanan, Pembeli dan Mitra
        Petani dapat menghubungi Admin TANAMIN untuk membantu mediasi sebelum
        pencairan dana <em>escrow</em> dilakukan. Para pihak diharapkan
        menyampaikan informasi dan bukti pendukung secara jujur agar kendala
        dapat ditinjau dengan baik.
      </p>
    ),
  },
];

const contents = articles.map(({ id, title }, index) => ({
  id,
  title: `Pasal ${index + 1} — ${title}`,
}));

export default function TermsPage() {
  const adminWhatsAppUrl = `https://wa.me/${FALLBACK_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    'Halo Admin TANAMIN, saya ingin bertanya mengenai Syarat & Ketentuan.',
  )}`;

  const scrollToArticle = (event, id) => {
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
            <FileText className="h-4 w-4" />
            Dokumen Legal &amp; Operasional TANAMIN
          </span>
          <h1 className="font-display mt-5 text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
            Syarat &amp; Ketentuan Penggunaan
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#EBF2EC] sm:text-base">
            Aturan penggunaan ekosistem <em>B2C Agriculture</em> dan{' '}
            <em>Contract Farming</em> TANAMIN bagi Pembeli, Mitra Petani, dan
            pengguna platform.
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
            aria-label="Daftar isi syarat dan ketentuan"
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
                    onClick={(event) => scrollToArticle(event, item.id)}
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
            {articles.map((section, index) => (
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
                      Pasal {index + 1}
                    </p>
                    <h2 className="font-display mt-1 text-xl leading-snug font-bold tracking-tight text-[#18221B] sm:text-2xl">
                      {section.title}
                    </h2>
                  </div>
                </div>
                <div className="terms-copy mt-5 space-y-4 pl-0 text-sm leading-7 text-[#4D5A50] sm:pl-14 sm:text-base">
                  {section.content}
                </div>
              </section>
            ))}
          </article>

          <section className="mt-6 flex flex-col gap-5 rounded-3xl border border-[#1E4D2B]/15 bg-[#EBF2EC] p-6 sm:p-8 md:flex-row md:items-center md:justify-between">
            <div>
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#1E4D2B]">
                <MessageCircle className="h-4 w-4" />
                Perlu bantuan?
              </span>
              <h2 className="font-display mt-2 text-xl font-bold text-[#18221B]">
                Hubungi Admin TANAMIN
              </h2>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-[#5A655D]">
                Admin siap membantu menjawab pertanyaan tentang Syarat &amp;
                Ketentuan penggunaan TANAMIN.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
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
