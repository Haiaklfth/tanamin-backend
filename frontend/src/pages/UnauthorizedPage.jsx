import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath, getRoleLabel } from '../utils/productHelpers';

export default function UnauthorizedPage() {
  const { user, isAuthenticated } = useAuth();
  const dashboardPath = getRoleDashboardPath(user?.role);

  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center sm:px-6">
      <div className="rounded-3xl border border-[#E6E1D6] bg-white p-10 shadow-xs">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="font-display mt-5 text-2xl font-extrabold tracking-tight text-[#18221B]">
          Akses Tidak Diizinkan
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#5A655D]">
          Maaf, halaman ini tidak tersedia untuk peran akun Anda
          {user?.role ? ` (${getRoleLabel(user.role)})` : ''}.
        </p>

        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {isAuthenticated && (
            <Link
              to={dashboardPath}
              className="rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#163A20]"
            >
              Ke Dashboard Saya
            </Link>
          )}
          <Link
            to="/"
            className="rounded-full border border-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-[#1E4D2B] hover:bg-[#EBF2EC]"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    </div>
  );
}
