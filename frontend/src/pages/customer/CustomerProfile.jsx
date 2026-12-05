import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Save,
  ShieldCheck,
  ShoppingBag,
  Sprout,
  Star,
  Trash2,
  User,
  X,
} from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import LocationPickerMap from '../../components/LocationPickerMap';
import {
  COMPLETED_ORDERS_STORAGE_KEY,
  REVIEWS_STORAGE_KEY,
  getInitials,
  readJsonStorage,
} from '../../utils/productHelpers';
import { compressImageToDataUrl } from '../../utils/mediaSync';
import {
  LOCATION_UPDATED_EVENT,
  SYNCED_ORDERS_KEY,
  getAllSyncedOrdersMeta,
  getFarmLocation,
  getLinkedFarmerMeta,
} from '../../utils/locationSync';
import {
  getCustomerProfile,
  saveCustomerProfile,
} from '../../utils/customerProfileSync';

const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

function formatIndonesianDate(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function formatDateTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function normalizePhoneDigits(raw) {
  return String(raw || '').replace(/[^\d]/g, '');
}

function StarRow({ value }) {
  const score = Math.max(0, Math.min(5, Math.round(Number(value) || 0)));
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${score} dari 5 bintang`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`h-3.5 w-3.5 ${
            star <= score
              ? 'fill-amber-400 text-amber-400'
              : 'text-[#E6E1D6]'
          }`}
        />
      ))}
    </span>
  );
}

export default function CustomerProfile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const avatarInputRef = useRef(null);

  const [form, setForm] = useState(() => getCustomerProfile(user));
  const [formError, setFormError] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [toast, setToast] = useState(null);

  const [orders, setOrders] = useState([]);
  const [productsById, setProductsById] = useState({});
  const [loadingStats, setLoadingStats] = useState(true);
  const [syncTick, setSyncTick] = useState(0);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const loaded = getCustomerProfile(user);
    setForm(loaded);
    setFormError('');
  }, [user?.id, user?.name, user?.email]);

  useEffect(() => {
    let active = true;

    async function loadAccountActivity() {
      if (!user?.id) {
        if (active) {
          setOrders([]);
          setProductsById({});
          setLoadingStats(false);
        }
        return;
      }

      setLoadingStats(true);
      try {
        const [ordersRes, productsRes] = await Promise.all([
          api.get('/orders/my-orders').catch(() => ({ data: { data: [] } })),
          api.get('/products').catch(() => ({ data: { data: [] } })),
        ]);

        if (!active) return;

        const rawOrders = Array.isArray(ordersRes.data?.data)
          ? ordersRes.data.data
          : [];
        const rawProducts = Array.isArray(productsRes.data?.data)
          ? productsRes.data.data
          : [];

        const pMap = {};
        rawProducts.forEach((product) => {
          if (product?.id !== undefined && product?.id !== null) {
            pMap[String(product.id)] = product;
          }
        });

        const completedIds = new Set(
          readJsonStorage(COMPLETED_ORDERS_STORAGE_KEY, []).map((id) =>
            String(id),
          ),
        );

        const normalizedOrders = rawOrders.map((order) =>
          completedIds.has(String(order.id)) &&
          (order.payment?.status === 'APPROVED' ||
            order.status === 'CONFIRMED' ||
            order.status === 'COMPLETED')
            ? { ...order, status: 'COMPLETED' }
            : order,
        );

        setOrders(normalizedOrders);
        setProductsById(pMap);
      } finally {
        if (active) setLoadingStats(false);
      }
    }

    loadAccountActivity();
    return () => {
      active = false;
    };
  }, [user?.id, syncTick]);

  useEffect(() => {
    const bump = () => setSyncTick((t) => t + 1);
    const onStorage = (event) => {
      if (
        !event.key ||
        event.key === REVIEWS_STORAGE_KEY ||
        event.key === SYNCED_ORDERS_KEY ||
        event.key === COMPLETED_ORDERS_STORAGE_KEY
      ) {
        bump();
      }
    };
    window.addEventListener(LOCATION_UPDATED_EVENT, bump);
    window.addEventListener('tanamin_reviews_updated', bump);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(LOCATION_UPDATED_EVENT, bump);
      window.removeEventListener('tanamin_reviews_updated', bump);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const { totalOrdersCount, activePreOrderCount, userReviews } = useMemo(() => {
    if (!user?.id) {
      return {
        totalOrdersCount: 0,
        activePreOrderCount: 0,
        userReviews: [],
      };
    }

    const userIdStr = String(user.id);
    const userEmailLower = (user.email || '').trim().toLowerCase();
    const syncedMap = getAllSyncedOrdersMeta();

    const mergedById = new Map();

    orders.forEach((order) => {
      const idStr = String(order.id);
      const syncedMeta = syncedMap[idStr] || null;
      const itemTypes = (order.items || []).map((item) => {
        const pid = item.product?.id || item.productId;
        const productInfo = pid ? productsById[String(pid)] : null;
        return item.product?.type || productInfo?.type || syncedMeta?.itemType || null;
      });
      const isPreOrder =
        itemTypes.includes('PRE_ORDER') || syncedMeta?.itemType === 'PRE_ORDER';

      mergedById.set(idStr, {
        id: idStr,
        status: order.status || 'PENDING',
        isPreOrder,
      });
    });

    Object.values(syncedMap).forEach((entry) => {
      if (!entry || !entry.orderId) return;
      const entryId = String(entry.orderId);
      if (mergedById.has(entryId)) return;

      const ownedByUserId =
        entry.customerId !== undefined &&
        entry.customerId !== null &&
        String(entry.customerId) === userIdStr;
      const ownedByEmail =
        typeof entry.customerEmail === 'string' &&
        entry.customerEmail.trim().toLowerCase() !== '' &&
        entry.customerEmail.trim().toLowerCase() === userEmailLower;

      if (!ownedByUserId && !ownedByEmail) return;

      mergedById.set(entryId, {
        id: entryId,
        status: entry.status || 'PROCESSING',
        isPreOrder: entry.itemType === 'PRE_ORDER',
      });
    });

    const ownedOrdersList = Array.from(mergedById.values());
    const ownedOrderIds = new Set(ownedOrdersList.map((o) => o.id));

    const activePreOrders = ownedOrdersList.filter(
      (order) =>
        order.isPreOrder &&
        order.status !== 'COMPLETED' &&
        order.status !== 'CANCELLED',
    ).length;

    const rawReviews = readJsonStorage(REVIEWS_STORAGE_KEY, []);
    const allReviews = Array.isArray(rawReviews) ? rawReviews : [];

    const filteredReviews = allReviews
      .filter((review) => {
        if (!review || typeof review !== 'object') return false;

        const hasExplicitOwner = Boolean(
          review.userId || review.customerId || review.userEmail,
        );

        if (hasExplicitOwner) {
          const matchesId =
            (review.userId && String(review.userId) === userIdStr) ||
            (review.customerId && String(review.customerId) === userIdStr);
          const matchesEmail =
            typeof review.userEmail === 'string' &&
            review.userEmail.trim().toLowerCase() === userEmailLower &&
            userEmailLower !== '';
          return Boolean(matchesId || matchesEmail);
        }

        if (review.orderId && ownedOrderIds.has(String(review.orderId))) {
          return true;
        }
        return false;
      })
      .map((review) => {
        const firstItem = Array.isArray(review.items) ? review.items[0] : null;
        const firstProductId = review.productId || firstItem?.productId || null;
        const productInfo = firstProductId
          ? productsById[String(firstProductId)]
          : null;

        const productNames =
          review.productName ||
          (Array.isArray(review.items) && review.items.length > 0
            ? review.items
                .map((it) => it?.name)
                .filter(Boolean)
                .join(', ')
            : productInfo?.name || 'Produk Pertanian');

        const linkedFarmer = getLinkedFarmerMeta({
          productId: firstProductId,
          productName: firstItem?.name || review.productName,
          farmerProfileId: productInfo?.farmerId || productInfo?.farmer?.id,
        });
        const farmLocation = getFarmLocation({
          productId: firstProductId,
          productName: firstItem?.name || review.productName,
          farmerProfileId: productInfo?.farmerId || productInfo?.farmer?.id,
          farmName: productInfo?.farmer?.farmName,
        });

        const farmerName =
          review.farmerName ||
          productInfo?.farmer?.farmName ||
          productInfo?.farmer?.farmerName ||
          linkedFarmer?.farmName ||
          linkedFarmer?.farmerName ||
          farmLocation?.farmName ||
          farmLocation?.farmerName ||
          'Mitra Petani TANAMIN';

        const productRating = Number(review.productRating ?? review.rating ?? 0);
        const farmerRating = Number(review.farmerRating ?? review.rating ?? 0);

        return {
          ...review,
          resolvedProductName: productNames,
          resolvedFarmerName: farmerName,
          productRating,
          farmerRating,
        };
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime(),
      );

    return {
      totalOrdersCount: ownedOrdersList.length,
      activePreOrderCount: activePreOrders,
      userReviews: filteredReviews,
    };
  }, [orders, productsById, user?.id, user?.email, syncTick]);

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (formError) setFormError('');
  };

  const handleAvatarUpload = async (file) => {
    if (!file || !user?.id) return;
    setFormError('');

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      setFormError(
        'Format foto tidak didukung. Pilih gambar berformat JPG, PNG, atau WebP.',
      );
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setFormError('Ukuran foto profil maksimal 5 MB.');
      return;
    }

    setUploadingAvatar(true);
    try {
      const compressedDataUrl = await compressImageToDataUrl(file, {
        maxWidth: 300,
        quality: 0.78,
      });

      const updated = { ...form, avatarDataUrl: compressedDataUrl };
      setForm(updated);
      const saved = saveCustomerProfile(user.id, updated);
      if (saved?.updatedAt) {
        setForm((prev) => ({ ...prev, updatedAt: saved.updatedAt }));
      }
      showToast('Foto profil berhasil diperbarui.');
    } catch {
      setFormError('Gagal memproses foto profil. Coba pilih file gambar lain.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = () => {
    if (!user?.id) return;
    const updated = { ...form, avatarDataUrl: '' };
    setForm(updated);
    const saved = saveCustomerProfile(user.id, updated);
    if (saved?.updatedAt) {
      setForm((prev) => ({ ...prev, updatedAt: saved.updatedAt }));
    }
    showToast('Foto profil telah dihapus.');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setFormError('');

    if (!user?.id) {
      setFormError('Sesi akun tidak ditemukan. Silakan masuk kembali.');
      return;
    }

    const trimmedName = form.fullName.trim();
    if (!trimmedName || trimmedName.length < 2) {
      setFormError('Nama lengkap wajib diisi minimal 2 karakter.');
      return;
    }

    const phoneClean = form.phone.trim();
    if (phoneClean) {
      const digits = normalizePhoneDigits(phoneClean);
      const validPrefix = digits.startsWith('08') || digits.startsWith('628');
      if (!validPrefix || digits.length < 10 || digits.length > 15) {
        setFormError(
          'Format nomor WhatsApp tidak valid. Gunakan awalan 08... atau 628... (10-15 digit).',
        );
        return;
      }
    }

    const saved = saveCustomerProfile(user.id, {
      fullName: trimmedName,
      phone: phoneClean,
      mapLocation: form.mapLocation,
      city: form.city.trim(),
      defaultNotes: form.defaultNotes.trim(),
      avatarDataUrl: form.avatarDataUrl,
    });

    if (saved) {
      setForm((prev) => ({
        ...prev,
        ...saved,
        email: user.email || prev.email,
      }));
      showToast(
        'Perubahan profil berhasil disimpan dan otomatis tersinkron ke Checkout.',
      );
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const displayName = form.fullName.trim() || user?.name || 'Pembeli TANAMIN';
  const initials = getInitials(displayName, user?.email, 'P');

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {toast && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 flex max-w-md items-start gap-3 rounded-2xl border border-[#1E4D2B] bg-[#1E4D2B] px-5 py-4 text-sm text-white shadow-lg"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#EBF2EC]" />
          <p className="leading-relaxed font-medium">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 rounded-lg p-0.5 text-white/80 hover:bg-white/15 hover:text-white"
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
              Kelola informasi akun, kontak koordinasi pengambilan panen di
              kebun, dan pantau aktivitas belanja hasil tani Anda.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-3.5 py-1.5 text-xs font-bold text-[#1E4D2B]">
            <ShieldCheck className="h-4 w-4" />
            Pembeli TANAMIN
          </span>
        </div>
      </div>

      <div className="mt-7 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <aside className="space-y-5 lg:col-span-4">
          <div className="rounded-3xl border border-[#E6E1D6] bg-white p-6 text-center shadow-xs">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                handleAvatarUpload(event.target.files?.[0]);
                event.target.value = '';
              }}
              className="hidden"
            />

            <div className="relative mx-auto w-fit">
              {form.avatarDataUrl ? (
                <img
                  src={form.avatarDataUrl}
                  alt={displayName}
                  className="h-24 w-24 rounded-full border-2 border-[#E6E1D6] object-cover"
                />
              ) : (
                <div className="font-display flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#E6E1D6] bg-[#E6EDE8] text-2xl font-extrabold tracking-tight text-[#1E4D2B]">
                  {initials}
                </div>
              )}

              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={uploadingAvatar}
                className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#1E4D2B] text-white shadow-xs transition-colors hover:bg-[#163A20] disabled:opacity-60"
                title="Unggah atau ganti foto profil"
                aria-label="Unggah atau ganti foto profil"
              >
                {uploadingAvatar ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={uploadingAvatar}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-3 py-1 text-xs font-semibold text-[#18221B] transition-colors hover:border-[#1E4D2B] hover:text-[#1E4D2B] disabled:opacity-60"
              >
                <Camera className="h-3.5 w-3.5" />
                {form.avatarDataUrl ? 'Ganti Foto' : 'Unggah Foto'}
              </button>

              {form.avatarDataUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50/70 px-3 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
                >
                  <Trash2 className="h-3 w-3" />
                  Hapus Foto
                </button>
              )}
            </div>

            <h2 className="font-display mt-4 truncate text-xl font-extrabold tracking-tight text-[#18221B]">
              {displayName}
            </h2>
            <p className="mt-0.5 truncate text-xs text-[#5A655D]">
              {user?.email || '-'}
            </p>

            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#EBF2EC] px-3 py-1 text-xs font-bold text-[#1E4D2B]">
              <User className="h-3.5 w-3.5" />
              Pembeli TANAMIN
            </span>
          </div>

          <div className="rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-extrabold tracking-tight text-[#18221B]">
                Ringkasan Aktivitas
              </h3>
              {loadingStats && (
                <Loader2 className="h-4 w-4 animate-spin text-[#1E4D2B]" />
              )}
            </div>

            <div className="mt-4 divide-y divide-[#E6E1D6]">
              <div className="flex items-center justify-between py-3 first:pt-0">
                <div className="flex items-center gap-2.5 text-sm text-[#5A655D]">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EBF2EC] text-[#1E4D2B]">
                    <Package className="h-4 w-4" />
                  </span>
                  <span>Total Pesanan</span>
                </div>
                <span className="font-display text-lg font-extrabold text-[#18221B] tabular-nums">
                  {totalOrdersCount}
                </span>
              </div>

              <div className="flex items-center justify-between py-3">
                <div className="flex items-center gap-2.5 text-sm text-[#5A655D]">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EBF2EC] text-[#1E4D2B]">
                    <Sprout className="h-4 w-4" />
                  </span>
                  <span>Titip Tanam Aktif</span>
                </div>
                <span className="font-display text-lg font-extrabold text-[#1E4D2B] tabular-nums">
                  {activePreOrderCount}
                </span>
              </div>

              <div className="flex items-center justify-between py-3 last:pb-0">
                <div className="flex items-center gap-2.5 text-sm text-[#5A655D]">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EBF2EC] text-[#1E4D2B]">
                    <Star className="h-4 w-4" />
                  </span>
                  <span>Ulasan Diberikan</span>
                </div>
                <span className="font-display text-lg font-extrabold text-[#18221B] tabular-nums">
                  {userReviews.length}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 rounded-3xl border border-[#E6E1D6] bg-white p-5 shadow-xs">
            <Link
              to="/orders"
              className="flex w-full items-center justify-between rounded-2xl border border-[#1E4D2B]/20 bg-[#EBF2EC] px-4 py-3 text-sm font-bold text-[#1E4D2B] transition-colors hover:bg-[#1E4D2B] hover:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <ShoppingBag className="h-4 w-4" />
                Lihat Pesanan Saya
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50/70 px-4 py-3 text-sm font-bold text-red-700 transition-colors hover:bg-red-100"
            >
              <LogOut className="h-4 w-4" />
              Keluar Akun (Logout)
            </button>
          </div>
        </aside>

        <div className="space-y-6 lg:col-span-8">
          <form
            onSubmit={handleSubmit}
            className="rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs sm:p-7"
            noValidate
          >
            {formError && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
                Informasi Pribadi &amp; Kontak Koordinasi
              </h2>
              <p className="mt-0.5 text-xs text-[#5A655D]">
                Kontak terisi otomatis di Checkout. Tambahkan titik alamat
                domisili melalui peta di bawah.
              </p>

              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#1E4D2B]/15 bg-[#EBF2EC] p-3.5 text-xs text-[#1E4D2B]">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="leading-relaxed">
                  Alamat domisili, patokan, serta titik Google Maps yang disimpan di sini akan terisi otomatis saat Anda memilih metode{' '}
                  <strong>Antar ke Alamat</strong> pada halaman Checkout.
                </p>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="customer-fullName"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Nama Lengkap
                  </label>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A655D]" />
                    <input
                      id="customer-fullName"
                      name="fullName"
                      type="text"
                      required
                      value={form.fullName}
                      onChange={handleFieldChange}
                      placeholder="Masukkan nama lengkap Anda"
                      className="w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/55 py-2.5 pr-4 pl-10 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="customer-email"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Email Akun
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A655D]/70" />
                    <input
                      id="customer-email"
                      type="email"
                      value={user?.email || ''}
                      disabled
                      readOnly
                      className="w-full cursor-not-allowed rounded-xl border border-[#E6E1D6] bg-[#F7F4EE] py-2.5 pr-4 pl-10 text-sm text-[#5A655D]"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[#5A655D]">
                    Email akun terdaftar dan tidak dapat diubah.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="customer-phone"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Nomor WhatsApp Aktif
                  </label>
                  <div className="relative mt-1.5">
                    <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A655D]" />
                    <input
                      id="customer-phone"
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      value={form.phone}
                      onChange={handleFieldChange}
                      placeholder="081234567890 atau 62812..."
                      className="w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/55 py-2.5 pr-4 pl-10 text-sm text-[#18221B] tabular-nums placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[#5A655D]">
                    Digunakan saat koordinasi pengambilan hasil panen di kebun
                    dengan petani.
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="customer-city"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Kota / Domisili{' '}
                    <span className="font-normal text-[#5A655D]/75">
                      (Opsional)
                    </span>
                  </label>
                  <input
                    id="customer-city"
                    name="city"
                    type="text"
                    value={form.city}
                    onChange={handleFieldChange}
                    placeholder="Contoh: Kota Bogor, Jawa Barat"
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/55 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="customer-address"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Alamat Domisili (Opsional)
                  </label>
                  <input
                    id="customer-address"
                    type="text"
                    value={form.mapLocation.address}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        mapLocation: {
                          ...prev.mapLocation,
                          address: event.target.value,
                        },
                      }))
                    }
                    placeholder="Contoh: Jl. Melati No. 12, Sukamaju"
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/55 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="customer-landmark"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Patokan Lokasi (Opsional)
                  </label>
                  <input
                    id="customer-landmark"
                    type="text"
                    value={form.mapLocation.landmark || ''}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        mapLocation: { ...prev.mapLocation, landmark: event.target.value },
                      }))
                    }
                    placeholder="Contoh: pager ijo, dekat masjid"
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/55 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <LocationPickerMap
                    locationType="address"
                    title="Tandai Titik Alamat Domisili di Peta"
                    description="Cari nama tempat, geser peta untuk menempatkan pin, atau tekan tombol GPS agar alamat Anda tersimpan akurat."
                    value={form.mapLocation}
                    onChange={(mapLocation) =>
                      setForm((prev) => ({ ...prev, mapLocation }))
                    }
                    onApplyAddress={({ fullAddress, city }) => {
                      setForm((prev) => ({
                        ...prev,
                        city: city || prev.city,
                        mapLocation: {
                          ...prev.mapLocation,
                          address: fullAddress || prev.mapLocation.address,
                        },
                      }));
                    }}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="customer-defaultNotes"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Catatan Default untuk Petani{' '}
                    <span className="font-normal text-[#5A655D]/75">
                      (Opsional)
                    </span>
                  </label>
                  <input
                    id="customer-defaultNotes"
                    name="defaultNotes"
                    type="text"
                    value={form.defaultNotes}
                    onChange={handleFieldChange}
                    placeholder="Contoh: Mohon kabari via WhatsApp jika panen siap diambil pagi hari"
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/55 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-col-reverse items-start justify-between gap-3 border-t border-[#E6E1D6] pt-5 sm:flex-row sm:items-center">
              <p className="text-xs text-[#5A655D] tabular-nums">
                {form.updatedAt
                  ? `Terakhir diperbarui: ${formatDateTime(form.updatedAt)}`
                  : 'Belum ada perubahan tersimpan.'}
              </p>

              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#163A20] sm:w-auto"
              >
                <Save className="h-4 w-4" />
                Simpan Perubahan Profil
              </button>
            </div>
          </form>

          <section className="rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
                  Riwayat Ulasan Saya
                </h2>
                <p className="mt-0.5 text-xs text-[#5A655D]">
                  Daftar penilaian produk dan petani yang telah Anda kirimkan
                  setelah pesanan selesai.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-3 py-1 text-xs font-bold text-[#1E4D2B] tabular-nums">
                <Star className="h-3.5 w-3.5 fill-[#1E4D2B] text-[#1E4D2B]" />
                {userReviews.length} Ulasan
              </span>
            </div>

            {userReviews.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/60 px-6 py-10 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <h3 className="font-display mt-3 text-base font-bold tracking-tight text-[#18221B]">
                  Belum Ada Ulasan
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#5A655D]">
                  Ulasan yang Anda berikan setelah mengonfirmasi penerimaan
                  hasil panen akan tampil di sini.
                </p>
                <Link
                  to="/orders"
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#1E4D2B] bg-white px-4 py-2 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                >
                  Buka Riwayat Pesanan
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="mt-5 space-y-3.5">
                {userReviews.map((review, index) => (
                  <article
                    key={`${review.orderId || 'rev'}-${review.createdAt || index}`}
                    className="rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/45 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-sm font-extrabold tracking-tight text-[#18221B]">
                            {review.resolvedProductName}
                          </h3>
                          {review.orderId && (
                            <span className="rounded-full border border-[#E6E1D6] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#5A655D] tabular-nums">
                              Pesanan #{review.orderId}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#5A655D]">
                          <Sprout className="h-3.5 w-3.5 text-[#1E4D2B]" />
                          {review.resolvedFarmerName}
                        </p>
                      </div>

                      <span className="text-xs text-[#5A655D] tabular-nums">
                        {formatIndonesianDate(review.createdAt)}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-[#E6E1D6]/80 py-2.5 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[#5A655D]">
                          Rating Produk:
                        </span>
                        <StarRow value={review.productRating} />
                        <span className="font-bold text-[#18221B] tabular-nums">
                          {review.productRating}/5
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[#5A655D]">
                          Rating Petani:
                        </span>
                        <StarRow value={review.farmerRating} />
                        <span className="font-bold text-[#18221B] tabular-nums">
                          {review.farmerRating}/5
                        </span>
                      </div>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-[#18221B]">
                      {review.comment ? (
                        review.comment
                      ) : (
                        <span className="italic text-[#5A655D]">
                          Tidak ada catatan ulasan tertulis.
                        </span>
                      )}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
