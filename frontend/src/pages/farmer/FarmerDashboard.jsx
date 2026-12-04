import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  Camera,
  ClipboardList,
  CreditCard,
  Package,
  PackageCheck,
  Plus,
  RefreshCw,
  ShoppingBag,
  Sprout,
  Star,
  TrendingUp,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import PhotoPlaceholder from '../../components/PhotoPlaceholder';
import {
  REVIEWS_STORAGE_KEY,
  formatHarvestDate,
  formatRupiah,
  getProductTypeMeta,
} from '../../utils/productHelpers';
import {
  CROP_PROGRESS_STORAGE_KEY,
  CROP_PROGRESS_UPDATED_EVENT,
  loadCropProgressLogs,
  loadFarmerProfile,
  mergeFarmerProducts,
} from '../../utils/farmerHelpers';
import {
  GLOBAL_PRODUCT_MEDIA_KEY,
  MEDIA_UPDATED_EVENT,
  getProductPhoto,
} from '../../utils/mediaSync';
import {
  LOCATION_UPDATED_EVENT,
  SYNCED_ORDERS_KEY,
} from '../../utils/locationSync';
import {
  ORDER_STATUS,
  ORDER_SYNC_UPDATED_EVENT,
  getFarmerVerifiedOrders,
  matchVerifiedOrdersForProduct,
} from '../../utils/orderSync';

const ORDER_STATUS_BADGE = {
  [ORDER_STATUS.PERLU_DIPROSES]: {
    label: 'Perlu Diproses',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  [ORDER_STATUS.SIAP_DIAMBIL]: {
    label: 'Siap Diambil',
    className: 'bg-[#EBF2EC] text-[#1E4D2B] border border-[#1E4D2B]/20',
  },
  [ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI]: {
    label: 'Menunggu Konfirmasi Pembeli',
    className: 'bg-[#F7F4EE] text-[#1E4D2B] border border-[#1E4D2B]/30',
  },
  [ORDER_STATUS.COMPLETED]: {
    label: 'Selesai',
    className: 'bg-[#1E4D2B] text-white border border-[#1E4D2B]',
  },
};

export default function FarmerDashboard() {
  const { user } = useAuth();

  const [profile, setProfile] = useState(() => loadFarmerProfile(user));
  const [products, setProducts] = useState([]);
  const [productCounts, setProductCounts] = useState({
    approved: 0,
    pending: 0,
  });
  const [orders, setOrders] = useState(() =>
    getFarmerVerifiedOrders(user, loadFarmerProfile(user)),
  );
  const [progressLogs, setProgressLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mediaTick, setMediaTick] = useState(0);

  useEffect(() => {
    const bump = () => setMediaTick((t) => t + 1);
    const refreshVerifiedOrders = () => {
      if (!user?.id) {
        setOrders([]);
        return;
      }
      setOrders(getFarmerVerifiedOrders(user, loadFarmerProfile(user)));
    };
    const onStorage = (event) => {
      if (!event.key || event.key === GLOBAL_PRODUCT_MEDIA_KEY) bump();
      if (!event.key || event.key === SYNCED_ORDERS_KEY) refreshVerifiedOrders();
      if (!event.key || event.key === CROP_PROGRESS_STORAGE_KEY) {
        if (user?.id) setProgressLogs(loadCropProgressLogs(user.id));
      }
    };
    const refreshProgress = () => {
      if (user?.id) setProgressLogs(loadCropProgressLogs(user.id));
    };
    window.addEventListener(MEDIA_UPDATED_EVENT, bump);
    window.addEventListener(ORDER_SYNC_UPDATED_EVENT, refreshVerifiedOrders);
    window.addEventListener(LOCATION_UPDATED_EVENT, refreshVerifiedOrders);
    window.addEventListener(CROP_PROGRESS_UPDATED_EVENT, refreshProgress);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(MEDIA_UPDATED_EVENT, bump);
      window.removeEventListener(
        ORDER_SYNC_UPDATED_EVENT,
        refreshVerifiedOrders,
      );
      window.removeEventListener(LOCATION_UPDATED_EVENT, refreshVerifiedOrders);
      window.removeEventListener(CROP_PROGRESS_UPDATED_EVENT, refreshProgress);
      window.removeEventListener('storage', onStorage);
    };
  }, [user?.id, user?.email]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    setProducts([]);
    setProductCounts({ approved: 0, pending: 0 });
    setOrders([]);
    setProgressLogs([]);

    if (!user?.id) {
      setLoading(false);
      return;
    }

    const currentProfile = loadFarmerProfile(user);
    setProfile(currentProfile);
    setOrders(getFarmerVerifiedOrders(user, currentProfile));

    try {
      const response = await api.get('/products');
      const apiProducts = Array.isArray(response.data?.data)
        ? response.data.data
        : [];
      const merged = mergeFarmerProducts(apiProducts, user, currentProfile);
      const ownedIds = new Set(merged.products.map((p) => String(p.id)));
      setProducts(merged.products);
      setProductCounts({
        approved: merged.approvedCount,
        pending: merged.pendingCount,
      });
      setProgressLogs(loadCropProgressLogs(user.id, ownedIds));
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'Gagal memuat data produk dari server.'),
      );
      const fallbackMerged = mergeFarmerProducts([], user, currentProfile);
      const ownedIds = new Set(
        fallbackMerged.products.map((p) => String(p.id)),
      );
      setProducts(fallbackMerged.products);
      setProductCounts({
        approved: 0,
        pending: fallbackMerged.pendingCount,
      });
      setProgressLogs(loadCropProgressLogs(user.id, ownedIds));
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.email, user?.name]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const preOrderProjects = useMemo(
    () =>
      products
        .filter(
          (item) => item.type === 'PRE_ORDER' && item.status === 'APPROVED',
        )
        .map((item) => {
          const match = matchVerifiedOrdersForProduct(orders, item);
          if (match.activeOrders.length === 0) return null;
          return {
            ...item,
            activeOrderCount: match.activeOrders.length,
            totalBookedSlots: match.totalBookedSlots,
          };
        })
        .filter(Boolean),
    [products, orders],
  );

  const kpiStats = useMemo(() => {
    const completedRevenue = orders
      .filter((order) => order.orderStatus === ORDER_STATUS.COMPLETED)
      .reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);

    const activeIncomingOrders = orders.filter(
      (order) => order.orderStatus !== ORDER_STATUS.COMPLETED,
    ).length;

    let ratingAverage = 0;
    let ratingCount = 0;
    if (products.length > 0) {
      try {
        const rawReviews = localStorage.getItem(REVIEWS_STORAGE_KEY);
        const parsedReviews = rawReviews ? JSON.parse(rawReviews) : [];
        const allReviews = Array.isArray(parsedReviews) ? parsedReviews : [];
        const ownedIds = new Set(products.map((p) => String(p.id)));
        const ownedNames = new Set(
          products.map((p) => p.name?.trim().toLowerCase()).filter(Boolean),
        );

        const matchedReviews = allReviews.filter((rev) => {
          if (rev?.productId && ownedIds.has(String(rev.productId))) {
            return true;
          }
          if (Array.isArray(rev?.items)) {
            return rev.items.some(
              (item) =>
                (item?.productId && ownedIds.has(String(item.productId))) ||
                (item?.name && ownedNames.has(item.name.trim().toLowerCase())),
            );
          }
          return false;
        });

        ratingCount = matchedReviews.length;
        if (ratingCount > 0) {
          const sumScore = matchedReviews.reduce(
            (acc, rev) => acc + Number(rev.rating || 0),
            0,
          );
          ratingAverage = sumScore / ratingCount;
        }
      } catch {
        ratingAverage = 0;
        ratingCount = 0;
      }
    }

    return {
      totalRevenue: completedRevenue,
      incomingOrders: activeIncomingOrders,
      totalActiveProducts: products.length,
      ratingAverage,
      ratingCount,
    };
  }, [orders, products]);

  const latestPreOrderProject = preOrderProjects[0] || null;
  const latestProgressForProject = useMemo(() => {
    if (!latestPreOrderProject) return null;
    return (
      progressLogs.find((log) => log.productId === latestPreOrderProject.id) ||
      null
    );
  }, [latestPreOrderProject, progressLogs]);

  const displayName = profile.name || user?.name || 'Mitra Petani';
  const farmSubtitle = profile.farmName
    ? `${profile.farmName}${profile.location ? ` · ${profile.location}` : ''}`
    : 'Lengkapi profil kebun & rekening pencairan di menu Profil Saya';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <section className="relative isolate overflow-hidden rounded-3xl border border-[#1E4D2B] bg-[#1E4D2B] p-6 text-white shadow-xs sm:p-8">
        <img
          src="/images/hero-farmer.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-[82%_center] sm:object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#163A20]/95 via-[#1E4D2B]/82 to-[#1E4D2B]/60" />
        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#EBF2EC]">
              <Sprout className="h-3.5 w-3.5" />
              Beranda Mitra Petani TANAMIN
            </span>
            <h1 className="font-display mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl lg:text-4xl">
              Selamat Datang, {displayName}!
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#EBF2EC]/90 sm:text-base">
              {farmSubtitle} — pantau pesanan masuk, progres Titip Tanam, dan
              hasil panen lahanmu di sini.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/farmer/products?action=new"
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#1E4D2B] shadow-xs transition-colors hover:bg-[#EBF2EC]"
            >
              <Plus className="h-4 w-4" />
              Tambah Produk Baru
            </Link>
            <Link
              to="/farmer/progress"
              className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
            >
              <TrendingUp className="h-4 w-4" />
              Update Progres
            </Link>
          </div>
        </div>
      </section>

      {error && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-amber-900">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#163A20]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
        </div>
      )}

      <section className="mt-7" aria-label="Ringkasan statistik mitra petani">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#5A655D]">
                Total Pendapatan
              </p>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EBF2EC] text-[#1E4D2B]">
                <CreditCard className="h-5 w-5" />
              </span>
            </div>
            {loading ? (
              <div className="mt-2 h-8 w-32 animate-pulse rounded bg-[#EAE5DC]" />
            ) : (
              <p className="font-display mt-2 text-2xl font-extrabold tracking-tight text-[#1E4D2B] tabular-nums">
                {formatRupiah(kpiStats.totalRevenue)}
              </p>
            )}
            <p className="mt-1 text-xs text-[#5A655D]">
              Dari pesanan yang telah selesai &amp; dicairkan
            </p>
          </div>

          <div className="rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#5A655D]">
                Pesanan Masuk
              </p>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EBF2EC] text-[#1E4D2B]">
                <ShoppingBag className="h-5 w-5" />
              </span>
            </div>
            {loading ? (
              <div className="mt-2 h-8 w-20 animate-pulse rounded bg-[#EAE5DC]" />
            ) : (
              <p className="font-display mt-2 text-2xl font-extrabold tracking-tight text-[#18221B] tabular-nums">
                {kpiStats.incomingOrders}{' '}
                <span className="font-sans text-sm font-semibold text-[#5A655D]">
                  Pesanan
                </span>
              </p>
            )}
            <p className="mt-1 text-xs text-[#5A655D]">
              Pesanan terverifikasi yang perlu diproses atau siap diambil
            </p>
          </div>

          <div className="rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#5A655D]">
                Produk &amp; Proyek Aktif
              </p>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EBF2EC] text-[#1E4D2B]">
                <Sprout className="h-5 w-5" />
              </span>
            </div>
            {loading ? (
              <div className="mt-2 h-8 w-20 animate-pulse rounded bg-[#EAE5DC]" />
            ) : (
              <p className="font-display mt-2 text-2xl font-extrabold tracking-tight text-[#18221B] tabular-nums">
                {kpiStats.totalActiveProducts}{' '}
                <span className="font-sans text-sm font-semibold text-[#5A655D]">
                  Komoditas
                </span>
              </p>
            )}
            <p className="mt-1 text-xs text-[#5A655D] tabular-nums">
              {productCounts.approved} disetujui · {productCounts.pending}{' '}
              menunggu · {preOrderProjects.length} Titip Tanam aktif
            </p>
          </div>

          <div className="rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#5A655D]">
                Rating Petani
              </p>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EBF2EC] text-[#1E4D2B]">
                <Star className="h-5 w-5" />
              </span>
            </div>
            {loading ? (
              <div className="mt-2 h-8 w-20 animate-pulse rounded bg-[#EAE5DC]" />
            ) : (
              <p className="font-display mt-2 text-2xl font-extrabold tracking-tight text-[#18221B] tabular-nums">
                {kpiStats.ratingCount > 0
                  ? kpiStats.ratingAverage.toFixed(1)
                  : '0'}{' '}
                <span className="font-sans text-sm font-semibold text-[#5A655D]">
                  / 5.0
                </span>
              </p>
            )}
            <p className="mt-1 text-xs text-[#5A655D] tabular-nums">
              {kpiStats.ratingCount > 0
                ? `Dari ${kpiStats.ratingCount} ulasan pembeli`
                : 'Belum ada ulasan pembeli'}
            </p>
          </div>
        </div>
      </section>

      {!loading && preOrderProjects.length > 0 && latestPreOrderProject && (
        <section className="mt-7 rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-xs sm:p-6">
          <h2 className="font-display text-base font-extrabold tracking-tight text-[#18221B]">
            Update Progres Titip Tanam
          </h2>
          <div className="mt-3 flex flex-col justify-between gap-4 rounded-xl border border-[#E6E1D6] bg-[#F7F4EE] p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <AlertTriangle className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#18221B]">
                  Proyek: {latestPreOrderProject.name}
                  {preOrderProjects.length > 1
                    ? ` (+${preOrderProjects.length - 1} proyek Titip Tanam lainnya)`
                    : ''}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-[#1E4D2B] tabular-nums">
                  {latestPreOrderProject.activeOrderCount} Pesanan Aktif •{' '}
                  {latestPreOrderProject.totalBookedSlots} Slot Terpesan
                </p>
                <p className="mt-0.5 text-xs text-[#5A655D] tabular-nums">
                  {latestProgressForProject
                    ? `Progres terakhir: ${latestProgressForProject.percentage}% (${latestProgressForProject.condition})`
                    : 'Belum ada catatan progres — kirim kabar pertumbuhan minggu ini agar pembeli tenang.'}
                </p>
              </div>
            </div>
            <Link
              to="/farmer/progress"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#1E4D2B] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#163A20]"
            >
              <Camera className="h-3.5 w-3.5" />
              Unggah Foto &amp; Catatan Minggu Ini
            </Link>
          </div>
        </section>
      )}

      <section className="mt-8 rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
              Pesanan Terbaru
            </h2>
            <p className="mt-0.5 text-xs text-[#5A655D]">
              Ringkasan transaksi pembeli yang masuk untuk komoditas lahan Anda.
            </p>
          </div>
          <Link
            to="/farmer/orders"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#1E4D2B] hover:text-[#163A20]"
          >
            Lihat Semua Pesanan
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {orders.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/50 px-6 py-10 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF2EC] text-[#1E4D2B]">
              <ClipboardList className="h-5 w-5" />
            </div>
            <h3 className="font-display mt-3 text-base font-bold tracking-tight text-[#18221B]">
              Belum Ada Pesanan Masuk
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#5A655D]">
              Pesanan dari pembeli akan tampil otomatis di sini setelah produk
              Anda disetujui Admin dan transaksi pembayaran terverifikasi.
            </p>
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E6E1D6] text-xs uppercase text-[#5A655D]">
                <tr>
                  <th className="py-3 pr-4">Kode Pesanan</th>
                  <th className="py-3 pr-4">Pembeli</th>
                  <th className="py-3 pr-4">Produk</th>
                  <th className="py-3 pr-4">Total Bayar</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E1D6]/70">
                {orders.slice(0, 5).map((order) => {
                  const badge =
                    ORDER_STATUS_BADGE[order.orderStatus] ||
                    ORDER_STATUS_BADGE[ORDER_STATUS.PERLU_DIPROSES];
                  return (
                    <tr key={order.id}>
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#18221B] tabular-nums">
                        #{order.id}
                      </td>
                      <td className="py-3 pr-4 font-medium text-[#18221B]">
                        {order.customerName}
                      </td>
                      <td className="py-3 pr-4 text-[#5A655D]">
                        {order.productSummary}
                      </td>
                      <td className="py-3 pr-4 font-bold text-[#1E4D2B] tabular-nums">
                        {formatRupiah(order.totalAmount)}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <Link
                          to="/farmer/orders"
                          className="text-xs font-bold text-[#1E4D2B] hover:underline"
                        >
                          Kelola
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold tracking-tight text-[#18221B] sm:text-2xl">
              Produk Saya
            </h2>
            <p className="mt-1 text-sm text-[#5A655D]">
              Daftar komoditas hasil tani dan proyek Titip Tanam yang terdaftar
              dari lahan Anda.
            </p>
          </div>
          <Link
            to="/farmer/products"
            className="inline-flex items-center gap-1 text-sm font-bold text-[#1E4D2B] hover:text-[#163A20]"
          >
            Lihat Semua Produk
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-xs"
              >
                <div className="h-40 animate-pulse rounded-xl bg-[#EAE5DC]" />
                <div className="mt-4 h-5 w-2/3 animate-pulse rounded bg-[#EAE5DC]" />
                <div className="mt-2 h-3.5 w-1/2 animate-pulse rounded bg-[#F7F4EE]" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-[#E6E1D6] bg-white px-6 py-14 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
              <Package className="h-6 w-6" />
            </div>
            <h3 className="font-display mt-4 text-base font-extrabold tracking-tight text-[#18221B]">
              Belum Ada Produk Terdaftar
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[#5A655D]">
              Mulai pasarkan hasil panen siap jual atau buka proyek Titip Tanam
              langsung dari kebun Anda sekarang.
            </p>
            <Link
              to="/farmer/products?action=new"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#163A20]"
            >
              <Plus className="h-4 w-4" />
              Tambah Produk Baru
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.slice(0, 6).map((product) => {
              const typeMeta = getProductTypeMeta(product.type);
              const isApproved = product.status === 'APPROVED';
              const syncedPhoto =
                mediaTick >= 0
                  ? getProductPhoto({
                      productId: product.id,
                      productName: product.name,
                      imageUrl: product.imageUrl || product.localPhotoPreview,
                    })
                  : null;

              return (
                <article
                  key={product.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white shadow-xs transition-colors hover:border-[#1E4D2B]/30"
                >
                  <div className="relative p-3 pb-0">
                    {syncedPhoto ? (
                      <img
                        src={syncedPhoto}
                        alt={product.name}
                        className="h-40 w-full rounded-xl border border-[#E6E1D6] object-cover"
                      />
                    ) : (
                      <PhotoPlaceholder
                        tone={product.type === 'PRE_ORDER' ? 'green' : 'warm'}
                        icon={product.type === 'PRE_ORDER' ? 'sprout' : 'wheat'}
                        label={product.name}
                        className="h-40 w-full rounded-xl"
                        iconClassName="h-8 w-8"
                      />
                    )}
                    <span
                      className={`absolute top-5 right-5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        isApproved
                          ? 'bg-[#1E4D2B] text-white'
                          : 'border border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {isApproved
                        ? 'Aktif (Disetujui)'
                        : 'Menunggu Persetujuan Admin'}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-bold text-[#1E4D2B]">
                        {product.type === 'PRE_ORDER' ? (
                          <Sprout className="h-3 w-3" />
                        ) : (
                          <PackageCheck className="h-3 w-3" />
                        )}
                        {typeMeta.shortLabel}
                      </span>
                      <span className="text-xs font-semibold text-[#5A655D] tabular-nums">
                        Stok: {product.stock} kg
                      </span>
                    </div>

                    <h3 className="font-display mt-2.5 line-clamp-1 text-lg font-extrabold tracking-tight text-[#18221B]">
                      {product.name}
                    </h3>

                    <div className="mt-2 space-y-1 text-xs text-[#5A655D]">
                      <p className="flex items-center gap-1.5 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-[#1E4D2B]" />
                        {product.type === 'PRE_ORDER'
                          ? `Estimasi Panen: ${formatHarvestDate(product.estimatedHarvest, 'monthYear')}`
                          : 'Panen Segar · Siap Diambil di Kebun'}
                      </p>
                      <p className="pt-1 font-display text-base font-extrabold text-[#1E4D2B] tabular-nums">
                        {formatRupiah(product.price)}
                        <span className="font-sans text-xs font-medium text-[#5A655D]">
                          {' '}
                          / kg
                        </span>
                      </p>
                    </div>

                    <div className="mt-4 pt-1">
                      <Link
                        to="/farmer/products"
                        className="block w-full rounded-full border border-[#1E4D2B] bg-white py-2 text-center text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                      >
                        Kelola Produk &amp; Stok
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
