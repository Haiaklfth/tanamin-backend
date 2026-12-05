import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  Camera,
  CheckCircle2,
  MapPin,
  Phone,
  ShieldCheck,
  Sprout,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import LocationPickerMap from '../../components/LocationPickerMap';
import { loadFarmerProfile, saveFarmerProfile } from '../../utils/farmerHelpers';
import { compressImageToDataUrl } from '../../utils/mediaSync';
import { getFarmLocation, saveFarmLocation } from '../../utils/locationSync';
import {
  getFarmerPhone,
  normalizeIndoPhone,
  saveFarmerContact,
} from '../../utils/whatsappSync';

const BANK_OPTIONS = [
  { code: 'BCA', label: 'Bank Central Asia (BCA)' },
  { code: 'BRI', label: 'Bank Rakyat Indonesia (BRI)' },
  { code: 'BNI', label: 'Bank Negara Indonesia (BNI)' },
  { code: 'Mandiri', label: 'Bank Mandiri' },
  { code: 'BSI', label: 'Bank Syariah Indonesia (BSI)' },
];

export default function FarmerProfile() {
  const { user } = useAuth();
  const avatarInputRef = useRef(null);

  const [form, setForm] = useState(() => loadFarmerProfile(user));
  const [farmMap, setFarmMap] = useState(() => {
    const base = loadFarmerProfile(user);
    const savedLoc = getFarmLocation({
      farmerId: user?.id,
      farmerProfileId: base.farmerId,
      email: base.email || user?.email,
      farmName: base.farmName,
      fallbackAddress: base.location,
    });
    return {
      latitude: savedLoc?.latitude ?? '',
      longitude: savedLoc?.longitude ?? '',
      mapsUrl: savedLoc?.mapsUrl || '',
      pickupNotes: savedLoc?.pickupNotes || '',
    };
  });
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const loaded = loadFarmerProfile(user);
    const savedLoc = user?.id
      ? getFarmLocation({
          farmerId: user.id,
          farmerProfileId: loaded.farmerId,
          email: loaded.email || user.email,
          farmName: loaded.farmName,
          fallbackAddress: loaded.location,
        })
      : null;
    const syncedPhone = user?.id
      ? getFarmerPhone({
          farmerId: user.id,
          farmerProfileId: loaded.farmerId,
          farmerEmail: loaded.email || user.email,
          farmName: loaded.farmName || savedLoc?.farmName || '',
          fallbackPhone: loaded.whatsapp,
        })
      : '';
    setForm({
      ...loaded,
      whatsapp: loaded.whatsapp || syncedPhone || '',
      farmName: loaded.farmName || savedLoc?.farmName || '',
      location: loaded.location || savedLoc?.address || '',
    });
    setFarmMap({
      latitude: savedLoc?.latitude ?? '',
      longitude: savedLoc?.longitude ?? '',
      mapsUrl: savedLoc?.mapsUrl || '',
      pickupNotes: savedLoc?.pickupNotes || '',
    });
  }, [user?.id, user?.email, user?.name]);

  const showToast = useCallback((message) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleAvatarChange = async (file) => {
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxWidth: 360,
        quality: 0.78,
      });
      setForm((prev) => ({ ...prev, avatarDataUrl: compressed }));
    } catch {
      showToast('Gagal memproses foto profil. Coba pilih file gambar lain.');
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const rawWa = form.whatsapp?.trim() || '';
    const normalizedPhone = rawWa ? normalizeIndoPhone(rawWa) : '';

    if (rawWa && !normalizedPhone) {
      showToast(
        'Nomor WhatsApp tidak valid. Masukkan minimal 10 digit angka (contoh: 081234567890).',
      );
      return;
    }

    const updatedForm = {
      ...form,
      whatsapp: normalizedPhone,
      phone: normalizedPhone,
    };

    setForm(updatedForm);
    saveFarmerProfile(user?.id, updatedForm);
    saveFarmerContact({
      farmerId: user?.id || null,
      farmerProfileId: form.farmerId || null,
      farmerName: form.name || user?.name || '',
      farmName: form.farmName || '',
      email: form.email || user?.email || '',
      phone: normalizedPhone,
    });
    saveFarmLocation({
      farmerId: user?.id || null,
      farmerProfileId: form.farmerId || null,
      email: form.email || user?.email || '',
      farmerName: form.name || user?.name || '',
      farmName: form.farmName || '',
      address: form.location || '',
      latitude: farmMap.latitude,
      longitude: farmMap.longitude,
      mapsUrl: farmMap.mapsUrl,
      pickupNotes: farmMap.pickupNotes,
      whatsapp: normalizedPhone,
    });
    showToast(
      'Perubahan profil mitra, kontak WhatsApp, titik peta kebun, dan rekening berhasil disimpan.',
    );
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {toast && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 flex max-w-md items-start gap-3 rounded-2xl border border-[#1E4D2B] bg-[#1E4D2B] px-5 py-4 text-sm text-white shadow-md"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#EBF2EC]" />
          <p className="font-medium leading-relaxed">{toast}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 rounded-lg p-0.5 text-white/80 hover:bg-white/15"
            aria-label="Tutup notifikasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="border-b border-[#E6E1D6] pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#18221B] sm:text-3xl">
              Profil Saya
            </h1>
            <p className="mt-1 text-sm text-[#5A655D]">
              Lengkapi data diri, informasi lahan, dan rekening bank untuk
              kelancaran pencairan dana Escrow.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-3.5 py-1.5 text-xs font-bold text-[#1E4D2B]">
            <ShieldCheck className="h-4 w-4" />
            {form.verified ? 'Mitra Petani Terverifikasi' : 'Akun Mitra Petani'}
          </span>
        </div>
      </div>

      <div className="mt-6 flex flex-col items-start gap-5 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div className="flex flex-col items-center gap-2.5">
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              handleAvatarChange(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />
          {form.avatarDataUrl ? (
            <img
              src={form.avatarDataUrl}
              alt={form.name || 'Foto profil petani'}
              className="h-24 w-24 rounded-full border border-[#E6E1D6] object-cover"
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full border border-[#E6E1D6] bg-[#E6EDE8] text-[#1E4D2B]/65">
              <User className="h-10 w-10" strokeWidth={1.6} />
            </div>
          )}
          <button
            type="button"
            onClick={() => avatarInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-3 py-1 text-xs font-bold text-[#18221B] transition-colors hover:border-[#1E4D2B] hover:text-[#1E4D2B]"
          >
            <Camera className="h-3.5 w-3.5" />
            Ganti Foto
          </button>
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-[#18221B]">
            {form.name || user?.name}
          </h2>
          <p className="mt-0.5 text-sm text-[#5A655D]">
            {form.email || user?.email}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs text-[#5A655D]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F4EE] px-3 py-1 font-semibold text-[#18221B]">
              <Sprout className="h-3.5 w-3.5 text-[#1E4D2B]" />
              {form.farmName || 'Nama kebun belum diisi'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F4EE] px-3 py-1 font-semibold text-[#18221B]">
              <MapPin className="h-3.5 w-3.5 text-[#1E4D2B]" />
              {form.location || 'Lokasi kebun belum diisi'}
            </span>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
              Data Diri &amp; Kontak
            </h2>
            <p className="mt-0.5 text-xs text-[#5A655D]">
              Digunakan untuk koordinasi transaksi bersama pembeli dan Admin.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Nama Lengkap
                </label>
                <input
                  id="profile-name"
                  name="name"
                  type="text"
                  required
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Nama lengkap petani"
                  className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Email Terdaftar
                </label>
                <input
                  id="profile-email"
                  type="email"
                  readOnly
                  value={form.email}
                  className="mt-1.5 w-full cursor-not-allowed rounded-xl border border-[#E6E1D6] bg-[#EAE5DC]/60 px-4 py-2.5 text-sm text-[#5A655D]"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-whatsapp"
                  className="flex items-center gap-1.5 text-sm font-semibold text-[#5A655D]"
                >
                  <Phone className="h-3.5 w-3.5 text-[#1E4D2B]" />
                  Nomor WhatsApp Aktif
                </label>
                <input
                  id="profile-whatsapp"
                  name="whatsapp"
                  type="tel"
                  inputMode="tel"
                  value={form.whatsapp}
                  onChange={handleChange}
                  placeholder="Contoh: 081234567890 atau 6281234567890"
                  className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] tabular-nums placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                />
                <p className="mt-1 text-[11px] text-[#5A655D]">
                  Nomor otomatis diformat ke kode negara 62 dan langsung aktif
                  di seluruh tombol chat WhatsApp pembeli.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-[#1E4D2B]" />
              <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
                Rekening Bank (Payout Escrow)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#5A655D]">
              Tujuan pencairan dana hasil penjualan dari Escrow Admin TANAMIN.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="profile-bankName"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Nama Bank
                </label>
                <select
                  id="profile-bankName"
                  name="bankName"
                  value={form.bankName}
                  onChange={handleChange}
                  className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                >
                  {BANK_OPTIONS.map((bank) => (
                    <option key={bank.code} value={bank.code}>
                      {bank.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="profile-bankAccount"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Nomor Rekening
                </label>
                <input
                  id="profile-bankAccount"
                  name="bankAccount"
                  type="text"
                  value={form.bankAccount}
                  onChange={handleChange}
                  placeholder="Contoh: 1234567890"
                  className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 font-mono text-sm text-[#18221B] tabular-nums placeholder:font-sans placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-bankHolder"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Nama Pemilik Rekening
                </label>
                <input
                  id="profile-bankHolder"
                  name="bankHolder"
                  type="text"
                  value={form.bankHolder}
                  onChange={handleChange}
                  placeholder="Sesuai buku tabungan"
                  className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
            Informasi Lahan &amp; Kebun
          </h2>
          <p className="mt-0.5 text-xs text-[#5A655D]">
            Tampil pada profil kebun dan informasi asal panen komoditas Anda.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-farmName"
                className="block text-sm font-semibold text-[#5A655D]"
              >
                Nama Usaha Tani / Kebun
              </label>
              <input
                id="profile-farmName"
                name="farmName"
                type="text"
                value={form.farmName}
                onChange={handleChange}
                placeholder="Contoh: Kebun Berkah Pak Maman"
                className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
              />
            </div>

            <div>
              <label
                htmlFor="profile-location"
                className="block text-sm font-semibold text-[#5A655D]"
              >
                Lokasi Lengkap Lahan
              </label>
              <input
                id="profile-location"
                name="location"
                type="text"
                value={form.location}
                onChange={handleChange}
                placeholder="Contoh: Cisarua, Bogor, Jawa Barat"
                className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
              />
            </div>
          </div>

          <div className="mt-4">
            <label
              htmlFor="profile-bio"
              className="block text-sm font-semibold text-[#5A655D]"
            >
              Tentang Kebun (Opsional)
            </label>
            <textarea
              id="profile-bio"
              name="bio"
              rows={3}
              value={form.bio}
              onChange={handleChange}
              placeholder="Ceritakan metode budidaya, komoditas unggulan, dan pengalaman bertani Anda..."
              className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
            />
          </div>

          <div className="mt-5">
            <LocationPickerMap
              locationType="farm"
              showPickupNotes
              title="Titik Lokasi Kebun di Peta"
              value={{
                address: form.location,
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
                setForm((prev) => ({ ...prev, location: fullAddress }));
              }}
            />
          </div>

          <div className="mt-6 flex justify-end border-t border-[#E6E1D6] pt-5">
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1E4D2B] px-8 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#163A20]"
            >
              <CheckCircle2 className="h-4 w-4" />
              Simpan Perubahan Profil
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
