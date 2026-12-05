import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  Phone,
  Sprout,
  Store,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../api/axios';
import LocationPickerMap from '../../components/LocationPickerMap';
import { cacheRegisteredFarmerMeta } from '../../utils/farmerHelpers';
import { saveFarmLocation } from '../../utils/locationSync';
import {
  normalizeIndoPhone,
  saveFarmerContact,
} from '../../utils/whatsappSync';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState('CUSTOMER');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    farmName: '',
    location: '',
    whatsapp: '',
    agreed: false,
  });

  const [farmMap, setFarmMap] = useState({
    latitude: '',
    longitude: '',
    mapsUrl: '',
    pickupNotes: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    if (errorMessage) setErrorMessage('');
  };

  const handleRoleSwitch = (nextRole) => {
    setRole(nextRole);
    setErrorMessage('');
    setSuccessMessage('');
  };

  const validateForm = () => {
    if (!formData.name.trim()) {
      return 'Nama lengkap wajib diisi.';
    }
    if (!formData.email.trim()) {
      return 'Alamat email wajib diisi.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      return 'Format email tidak valid (contoh: nama@domain.com).';
    }
    if (role === 'FARMER') {
      if (!formData.farmName.trim()) {
        return 'Nama usaha tani / kebun wajib diisi untuk pendaftaran petani.';
      }
      if (!formData.location.trim()) {
        return 'Lokasi kebun wajib diisi untuk pendaftaran petani.';
      }
      if (!formData.whatsapp.trim()) {
        return 'Nomor WhatsApp aktif wajib diisi untuk pendaftaran mitra petani.';
      }
      if (!normalizeIndoPhone(formData.whatsapp)) {
        return 'Nomor WhatsApp tidak valid. Masukkan minimal 10 digit angka (contoh: 081234567890).';
      }
    }
    if (formData.password.length < 8) {
      return 'Kata sandi minimal 8 karakter.';
    }
    if (formData.password !== formData.confirmPassword) {
      return 'Konfirmasi kata sandi tidak cocok.';
    }
    if (!formData.agreed) {
      return 'Harap setujui Syarat & Ketentuan serta Kebijakan Privasi Tanamin.';
    }
    return '';
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage('');

    const validationError = validateForm();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim(),
        password: formData.password,
        role,
        ...(role === 'FARMER'
          ? {
            farmName: formData.farmName.trim(),
            location: formData.location.trim(),
          }
          : {}),
      };

      const result = await register(payload);
      if (role === 'FARMER') {
        const normalizedPhone = normalizeIndoPhone(formData.whatsapp);
        saveFarmerContact({
          farmerId: result.user?.id || null,
          farmerProfileId: result.user?.farmerProfile?.id || null,
          farmerName: formData.name.trim(),
          farmName: formData.farmName.trim(),
          email: formData.email.trim(),
          phone: normalizedPhone,
        });
        cacheRegisteredFarmerMeta(
          formData.email,
          formData.farmName,
          formData.location,
          normalizedPhone,
        );
        saveFarmLocation({
          farmerId: result.user?.id || null,
          farmerProfileId: result.user?.farmerProfile?.id || null,
          email: formData.email.trim(),
          farmerName: formData.name.trim(),
          farmName: formData.farmName.trim(),
          address: formData.location.trim(),
          latitude: farmMap.latitude,
          longitude: farmMap.longitude,
          mapsUrl: farmMap.mapsUrl,
          pickupNotes: farmMap.pickupNotes,
          whatsapp: normalizedPhone,
        });
      }
      setSuccessMessage(result.message);

      setTimeout(() => {
        navigate('/login', {
          state: {
            registeredEmail: formData.email.trim(),
            registeredMessage: result.message,
            registeredRole: role,
          },
        });
      }, 1600);
    } catch (error) {
      setErrorMessage(
        getApiErrorMessage(error, 'Registrasi gagal. Periksa kembali data Anda.'),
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
            className="h-full min-h-[620px] w-full object-cover"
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
              {role === 'FARMER' ? 'Kemitraan Petani' : 'Belanja Langsung dari Kebun'}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-white/95">
              {role === 'FARMER'
                ? 'Pasarkan hasil panen langsung ke konsumen dan buka program Titip Tanam tanpa tengkulak.'
                : 'Dapatkan komoditas segar berkualitas tinggi dengan harga transparan dan transaksi terlindungi.'}
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-center lg:col-span-7">
          <div className="rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs sm:p-10">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#18221B] sm:text-3xl">
              Buat Akun Dulu Yuk!
            </h1>
            <p className="mt-2 text-sm text-[#5A655D]">
              Sudah punya akun?{' '}
              <Link
                to="/login"
                className="font-bold text-[#1E4D2B] underline-offset-2 hover:text-[#163A20] hover:underline"
              >
                Masuk di sini.
              </Link>
            </p>

            <div
              className="mt-6 grid grid-cols-2 rounded-full border border-[#1E4D2B] bg-[#F7F4EE] p-1"
              role="tablist"
              aria-label="Pilih tipe akun"
            >
              <button
                type="button"
                role="tab"
                aria-selected={role === 'CUSTOMER'}
                onClick={() => handleRoleSwitch('CUSTOMER')}
                className={`rounded-full py-2.5 text-sm font-bold transition-all ${role === 'CUSTOMER'
                  ? 'bg-[#1E4D2B] text-white shadow-xs'
                  : 'text-[#5A655D] hover:text-[#1E4D2B]'
                  }`}
              >
                Pembeli
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={role === 'FARMER'}
                onClick={() => handleRoleSwitch('FARMER')}
                className={`rounded-full py-2.5 text-sm font-bold transition-all ${role === 'FARMER'
                  ? 'bg-[#1E4D2B] text-white shadow-xs'
                  : 'text-[#5A655D] hover:text-[#1E4D2B]'
                  }`}
              >
                Petani / Mitra
              </button>
            </div>

            {role === 'FARMER' && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#1E4D2B]/20 bg-[#EBF2EC] p-3.5 text-xs text-[#1E4D2B]">
                <Sprout className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="leading-relaxed">
                  Lengkapi informasi usaha tani Anda. Setelah mendaftar, akun
                  petani akan diverifikasi oleh Admin TANAMIN sebelum dapat
                  menambahkan produk.
                </p>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#1E4D2B]/20 bg-[#EBF2EC] p-3.5 text-sm text-[#1E4D2B]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">{successMessage}</p>
                  <p className="mt-0.5 text-xs">
                    Mengarahkan Anda ke halaman login...
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="register-name"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Nama Lengkap
                </label>
                <input
                  id="register-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Masukkan nama lengkap"
                  className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="register-email"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Email
                </label>
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="email@domain.com"
                  className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                />
              </div>

              {role === 'FARMER' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/70 p-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="register-farmName"
                        className="flex items-center gap-1.5 text-sm font-semibold text-[#5A655D]"
                      >
                        <Store className="h-3.5 w-3.5 text-[#1E4D2B]" />
                        Nama Usaha Tani / Kebun
                      </label>
                      <input
                        id="register-farmName"
                        name="farmName"
                        type="text"
                        required
                        value={formData.farmName}
                        onChange={handleChange}
                        placeholder="Contoh: Kebun Subur Pak Maman"
                        className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="register-location"
                        className="flex items-center gap-1.5 text-sm font-semibold text-[#5A655D]"
                      >
                        <MapPin className="h-3.5 w-3.5 text-[#1E4D2B]" />
                        Lokasi Kebun
                      </label>
                      <input
                        id="register-location"
                        name="location"
                        type="text"
                        required
                        value={formData.location}
                        onChange={handleChange}
                        placeholder="Contoh: Bogor, Jawa Barat"
                        className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="register-whatsapp"
                        className="flex items-center gap-1.5 text-sm font-semibold text-[#5A655D]"
                      >
                        <Phone className="h-3.5 w-3.5 text-[#1E4D2B]" />
                        Nomor WhatsApp Aktif
                      </label>
                      <input
                        id="register-whatsapp"
                        name="whatsapp"
                        type="tel"
                        inputMode="tel"
                        required
                        value={formData.whatsapp}
                        onChange={handleChange}
                        placeholder="Contoh: 081234567890"
                        className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2.5 text-sm text-[#18221B] tabular-nums placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                      />
                      <p className="mt-1 text-[11px] text-[#5A655D]">
                        Minimal 10 digit angka. Otomatis terhubung ke tombol
                        Direct Chat WhatsApp pembeli untuk koordinasi panen.
                      </p>
                    </div>
                  </div>

                  <LocationPickerMap
                    locationType="farm"
                    showPickupNotes
                    title="Tandai Titik Lokasi Kebun di Peta"
                    value={{
                      address: formData.location,
                      latitude: farmMap.latitude,
                      longitude: farmMap.longitude,
                      mapsUrl: farmMap.mapsUrl,
                      pickupNotes: farmMap.pickupNotes,
                    }}
                    onChange={(next) => {
                      setFarmMap({
                        latitude: next.latitude ?? '',
                        longitude: next.longitude ?? '',
                        mapsUrl: next.mapsUrl ?? '',
                        pickupNotes: next.pickupNotes ?? '',
                      });
                    }}
                    onApplyAddress={({ fullAddress }) => {
                      if (!fullAddress) return;
                      setFormData((prev) => ({
                        ...prev,
                        location: fullAddress,
                      }));
                    }}
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="register-password"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Kata Sandi
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="register-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Minimal 8 karakter"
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
                <p className="mt-1 text-xs text-[#5A655D]">
                  Gunakan minimal 8 karakter untuk keamanan akun Anda.
                </p>
              </div>

              <div>
                <label
                  htmlFor="register-confirmPassword"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Konfirmasi Kata Sandi
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="register-confirmPassword"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="Ulangi kata sandi"
                    className="w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 py-2.5 pr-11 pl-4 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#5A655D] hover:text-[#1E4D2B]"
                    aria-label={
                      showConfirmPassword
                        ? 'Sembunyikan konfirmasi kata sandi'
                        : 'Lihat konfirmasi kata sandi'
                    }
                  >
                    {showConfirmPassword ? (
                      <Eye className="h-4 w-4" />
                    ) : (
                      <EyeOff className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-xs leading-relaxed text-[#5A655D]">
                <input
                  type="checkbox"
                  name="agreed"
                  checked={formData.agreed}
                  onChange={handleChange}
                  className="mt-0.5 h-4 w-4 rounded border-[#E6E1D6] text-[#1E4D2B] accent-[#1E4D2B] focus:ring-[#1E4D2B]"
                />
                <span>
                  Saya menyetujui{' '}
                  <span className="font-semibold text-[#1E4D2B]">
                    Syarat dan Ketentuan
                  </span>
                  , serta{' '}
                  <span className="font-semibold text-[#1E4D2B]">
                    Kebijakan Privasi
                  </span>{' '}
                  Tanamin.
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#163A20] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting
                  ? 'Memproses Pendaftaran...'
                  : role === 'FARMER'
                    ? 'Daftar Sebagai Petani / Mitra'
                    : 'Daftar Sebagai Pembeli'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
