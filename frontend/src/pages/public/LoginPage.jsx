import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../api/axios';
import { getRoleDashboardPath } from '../../utils/productHelpers';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const registeredEmail = location.state?.registeredEmail || '';
  const registeredMessage = location.state?.registeredMessage || '';
  const registeredRole = location.state?.registeredRole || '';
  const redirectFrom = location.state?.from?.pathname || null;

  const [selectedTab, setSelectedTab] = useState(
    registeredRole === 'FARMER' ? 'FARMER' : 'CUSTOMER',
  );
  const [email, setEmail] = useState(registeredEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [suggestedTab, setSuggestedTab] = useState(null);

  const handleTabSwitch = (nextTab) => {
    setSelectedTab(nextTab);
    setErrorMessage('');
    setSuggestedTab(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setSuggestedTab(null);

    if (!email.trim() || !password) {
      setErrorMessage('Email dan kata sandi wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const { user } = await login({
        email,
        password,
        expectedRole: selectedTab,
      });

      const roleDashboard = getRoleDashboardPath(user.role);
      const isCustomerOnlyTarget =
        redirectFrom === '/checkout' || redirectFrom === '/orders';
      const isFarmerOnlyTarget = Boolean(redirectFrom?.startsWith('/farmer'));
      const isAdminOnlyTarget = Boolean(redirectFrom?.startsWith('/admin'));
      const canUseRedirectFrom =
        redirectFrom &&
        redirectFrom !== '/login' &&
        redirectFrom !== '/register' &&
        !redirectFrom.startsWith('/dashboard') &&
        (!isCustomerOnlyTarget || user.role === 'CUSTOMER') &&
        (!isFarmerOnlyTarget || user.role === 'FARMER') &&
        (!isAdminOnlyTarget || user.role === 'ADMIN');

      navigate(canUseRedirectFrom ? redirectFrom : roleDashboard, {
        replace: true,
      });
    } catch (error) {
      const mismatchRole =
        error?.actualRole || error?.response?.data?.actualRole || null;
      if (
        (error?.code === 'ROLE_MISMATCH' ||
          error?.response?.data?.code === 'ROLE_MISMATCH') &&
        (mismatchRole === 'CUSTOMER' || mismatchRole === 'FARMER')
      ) {
        setSuggestedTab(mismatchRole);
      }
      setErrorMessage(
        getApiErrorMessage(error, 'Email atau kata sandi salah.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 pt-28 pb-16 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="relative hidden overflow-hidden rounded-3xl border border-[#E6E1D6] shadow-xs lg:col-span-5 lg:block">
          <img
            src="/images/auth-farmer.jpg"
            alt="Petani lokal Indonesia memanen padi"
            className="h-full min-h-[560px] w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#1E4D2B]/85 via-[#1E4D2B]/35 to-transparent" />
          <div className="absolute inset-x-0 top-0 p-9">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-white">
              Bergabung bersama 50+ petani dan ratusan konsumen untuk ekosistem
              pangan adil.
            </h2>
          </div>
          <div className="absolute inset-x-6 bottom-6 rounded-2xl border border-white/20 bg-[#1E4D2B]/80 p-4 text-white backdrop-blur-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#EBF2EC]">
              Akses Otomatis Sesuai Peran
            </p>
            <p className="mt-1 text-sm leading-relaxed text-white/95">
              Masuk dengan akun Pembeli, Petani Mitra, atau Admin — sistem akan
              mengarahkan Anda langsung ke dashboard yang sesuai.
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-center lg:col-span-7">
          <div className="rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs sm:p-10">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#18221B] sm:text-3xl">
              Halo, Lama Tidak Bertemu
            </h1>
            <p className="mt-2 text-sm text-[#5A655D]">
              Belum punya akun?{' '}
              <Link
                to="/register"
                className="font-bold text-[#1E4D2B] underline-offset-2 hover:text-[#163A20] hover:underline"
              >
                Daftar di sini.
              </Link>
            </p>

            <div
              className="mt-6 grid grid-cols-2 rounded-full border border-[#1E4D2B] bg-[#F7F4EE] p-1"
              role="tablist"
              aria-label="Pilih peran akun untuk masuk"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedTab === 'CUSTOMER'}
                onClick={() => handleTabSwitch('CUSTOMER')}
                className={`rounded-full py-2.5 text-sm font-bold transition-all ${
                  selectedTab === 'CUSTOMER'
                    ? 'bg-[#1E4D2B] text-white shadow-xs'
                    : 'text-[#5A655D] hover:text-[#1E4D2B]'
                }`}
              >
                Pembeli
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={selectedTab === 'FARMER'}
                onClick={() => handleTabSwitch('FARMER')}
                className={`rounded-full py-2.5 text-sm font-bold transition-all ${
                  selectedTab === 'FARMER'
                    ? 'bg-[#1E4D2B] text-white shadow-xs'
                    : 'text-[#5A655D] hover:text-[#1E4D2B]'
                }`}
              >
                Petani / Mitra
              </button>
            </div>

            {registeredMessage && !errorMessage && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#1E4D2B]/20 bg-[#EBF2EC] p-3.5 text-sm text-[#1E4D2B]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{registeredMessage} Silakan masuk menggunakan akun Anda.</span>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-2">
                  <p>{errorMessage}</p>
                  {suggestedTab && (
                    <button
                      type="button"
                      onClick={() => handleTabSwitch(suggestedTab)}
                      className="inline-flex items-center rounded-full border border-red-300 bg-white px-3.5 py-1 text-xs font-bold text-red-700 transition-colors hover:bg-red-100"
                    >
                      {suggestedTab === 'FARMER'
                        ? 'Pindah ke Tab Petani / Mitra'
                        : 'Pindah ke Tab Pembeli'}
                    </button>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Email
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="email@domain.com"
                  className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Kata Sandi
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder="Masukkan kata sandi Anda"
                    className="w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 py-2.5 pr-11 pl-4 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#5A655D] hover:text-[#1E4D2B]"
                    aria-label={
                      showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'
                    }
                  >
                    {showPassword ? (
                      <Eye className="h-4 w-4" />
                    ) : (
                      <EyeOff className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#163A20] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting
                  ? 'Sedang Masuk...'
                  : selectedTab === 'FARMER'
                    ? 'Masuk Sebagai Petani / Mitra'
                    : 'Masuk Sebagai Pembeli'}
              </button>

              <p className="text-center text-xs text-[#5A655D]">
                Akun Administrator juga dapat masuk melalui formulir ini dan akan
                diarahkan ke Panel Admin secara otomatis.
              </p>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
