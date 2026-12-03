import { Link } from 'react-router-dom';
import { Sprout } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center sm:px-6">
      <div className="rounded-3xl border border-[#E6E1D6] bg-white p-10 shadow-xs">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
          <Sprout className="h-7 w-7" />
        </div>
        <p className="mt-4 text-xs font-bold uppercase tracking-widest text-[#1E4D2B] tabular-nums">
          404 · Halaman Tidak Ditemukan
        </p>
        <h1 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-[#18221B]">
          Halaman yang Anda cari belum tersedia
        </h1>
        <p className="mt-2 text-sm text-[#5A655D]">
          Yuk kembali ke beranda atau jelajahi katalog komoditas segar langsung
          dari kebun petani lokal.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link
            to="/"
            className="rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#163A20]"
          >
            Kembali ke Beranda
          </Link>
          <Link
            to="/catalog"
            className="rounded-full border border-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-[#1E4D2B] hover:bg-[#EBF2EC]"
          >
            Lihat Katalog
          </Link>
        </div>
      </div>
    </div>
  );
}
