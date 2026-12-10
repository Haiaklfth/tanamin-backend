import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  PackageCheck,
  RefreshCw,
  ShoppingCart,
  Sprout,
  X,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import PhotoPlaceholder from '../../components/PhotoPlaceholder';
import FarmMapCard from '../../components/FarmMapCard';
import DeliveryTracker from '../../components/DeliveryTracker';
import {
  COMPLETED_ORDERS_STORAGE_KEY,
  formatHarvestDate,
  formatRupiah,
  getProductTypeMeta,
  readJsonStorage,
} from '../../utils/productHelpers';
import {
  FARMER_CONTACTS_STORAGE_KEY,
  WA_TEMPLATE_TYPES,
  WHATSAPP_CONTACTS_UPDATED_EVENT,
  buildWhatsAppUrl,
  getFarmerPhone,
} from '../../utils/whatsappSync';
import {
  CROP_PROGRESS_STORAGE_KEY,
  CROP_PROGRESS_UPDATED_EVENT,
  loadCropProgressLogs,
} from '../../utils/farmerHelpers';
import {
  GLOBAL_PRODUCT_MEDIA_KEY,
  GLOBAL_PROGRESS_MEDIA_KEY,
  MEDIA_UPDATED_EVENT,
  getProductPhoto,
  getProgressPhoto,
} from '../../utils/mediaSync';
import {
  GLOBAL_FARM_LOCATIONS_KEY,
  GLOBAL_PRODUCT_FARMERS_KEY,
  LOCATION_UPDATED_EVENT,
  SYNCED_ORDERS_KEY,
  buildGoogleMapsDirectionsUrl,
  getFarmLocation,
} from '../../utils/locationSync';
import {
  ORDER_STATUS,
  ORDER_SYNC_UPDATED_EVENT,
  PAYMENT_STATUS,
  getSyncedOrder,
  parseOrderShipping,
  resolveBuyerOrderState,
} from '../../utils/orderSync';

function getFarmerUpdates(order, farmerUserId) {
  const raw = order?.farmerUpdates;
  const updates = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  const matching = farmerUserId
    ? updates.filter((entry) => !entry?.farmerUserId || entry.farmerUserId === farmerUserId)
    : updates;
  return matching.length ? matching : updates;
}

function getFarmerUpdate(order, farmerUserId) {
  return getFarmerUpdates(order, farmerUserId).sort(
    (a, b) => new Date(b?.updatedAt || 0) - new Date(a?.updatedAt || 0),
  )[0] || null;
}

function getFarmerReports(order, farmerUserId) {
  const reports = getFarmerUpdates(order, farmerUserId).flatMap((entry) => {
    if (Array.isArray(entry?.reports)) return entry.reports;
    if (Array.isArray(entry?.progressNotes)) return entry.progressNotes;
    const note = entry?.progressNotes || entry?.progressNote;
    return typeof note === 'string'
      ? [{ id: entry.id, note, condition: entry.condition, percentage: entry.percentage, createdAt: entry.createdAt || entry.updatedAt }]
      : [];
  });
  const orderNotes = Array.isArray(order?.progressNotes)
    ? order.progressNotes
    : typeof order?.progressNotes === 'string'
      ? [{ note: order.progressNotes, condition: order.condition, percentage: order.percentage, createdAt: order.updatedAt }]
      : [];
  return [...reports, ...orderNotes]
    .map((report, index) => typeof report === 'string'
      ? { id: `progress-note-${index}`, note: report }
      : report)
    .filter((report) => report && (report.note || report.progressNote || report.condition))
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

function hasDeliveryTracking(update) {
  return ['ON_THE_WAY', 'ARRIVED'].includes(update?.deliveryStatus) ||
    Boolean(update?.courierInfo || update?.estimatedArrival);
}

function buildTimelineFromOrder(order, item, productInfo, buyerState = null) {
  const createdDate = new Date(order.createdAt).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const isPaymentApproved = buyerState
    ? buyerState.paymentStatus === PAYMENT_STATUS.APPROVED
    : order.payment?.status === 'APPROVED' ||
      order.status === 'CONFIRMED' ||
      order.status === 'COMPLETED';
  const isCompleted = buyerState
    ? buyerState.orderStatus === ORDER_STATUS.COMPLETED
    : order.status === 'COMPLETED';

  return [
    {
      title: 'Kontrak Titip Tanam & Pemesanan Diterima',
      date: createdDate,
      status: 'done',
      note: `Pemesanan ${item.quantity} slot ${item.product?.name || 'komoditas'} berhasil dicatat di sistem Escrow TANAMIN.`,
      photoLabel: 'Foto persiapan petak lahan kebun',
    },
    {
      title: 'Verifikasi Pembayaran & Penanaman Awal',
      date: isPaymentApproved
        ? 'Terverifikasi Admin'
        : 'Menunggu Verifikasi Pembayaran Admin',
      status: isPaymentApproved ? 'done' : 'current',
      note: isPaymentApproved
        ? 'Dana escrow terverifikasi. Petani mitra telah memulai penanaman dan perawatan rutin.'
        : 'Menunggu persetujuan bukti pembayaran oleh Admin TANAMIN sebelum penanaman & progres dimulai.',
      photoLabel: 'Foto bibit & kondisi bedengan',
    },
    {
      title: 'Perawatan Berkala & Pemantauan Pertumbuhan',
      date: isCompleted
        ? 'Selesai'
        : isPaymentApproved
          ? 'Sedang Berlangsung'
          : 'Tahap Berikutnya',
      status: isCompleted ? 'done' : isPaymentApproved ? 'current' : 'upcoming',
      note: 'Pemupukan berimbang, pengairan terjadwal, dan laporan progres berkala dari petani mitra.',
      photoLabel: 'Foto progres kebun mingguan',
    },
    {
      title: 'Panen & Ambil Langsung di Kebun',
      date: productInfo?.estimatedHarvest
        ? `Estimasi ${formatHarvestDate(productInfo.estimatedHarvest, 'long')}`
        : 'Sesuai Jadwal Panen',
      status: isCompleted ? 'done' : 'upcoming',
      note: 'Hasil panen disortir segar langsung dari kebun dan siap diambil langsung di lokasi kebun petani.',
      photoLabel: 'Foto hasil panen segar',
    },
  ];
}

function readCompletedOrderIds() {
  const parsed = readJsonStorage(COMPLETED_ORDERS_STORAGE_KEY, []);
  return Array.isArray(parsed) ? parsed : [];
}

export default function CustomerDashboard() {
  const { user } = useAuth();

  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedProject, setSelectedProject] = useState(null);
  const [mapModalProject, setMapModalProject] = useState(null);
  const [syncTick, setSyncTick] = useState(0);

  useEffect(() => {
    const bump = () => setSyncTick((t) => t + 1);
    const onStorage = (event) => {
      if (
        !event.key ||
        event.key === GLOBAL_PRODUCT_MEDIA_KEY ||
        event.key === GLOBAL_PROGRESS_MEDIA_KEY ||
        event.key === GLOBAL_FARM_LOCATIONS_KEY ||
        event.key === GLOBAL_PRODUCT_FARMERS_KEY ||
        event.key === SYNCED_ORDERS_KEY ||
        event.key === CROP_PROGRESS_STORAGE_KEY ||
        event.key === FARMER_CONTACTS_STORAGE_KEY
      ) {
        bump();
      }
    };
    window.addEventListener(MEDIA_UPDATED_EVENT, bump);
    window.addEventListener(LOCATION_UPDATED_EVENT, bump);
    window.addEventListener(ORDER_SYNC_UPDATED_EVENT, bump);
    window.addEventListener(CROP_PROGRESS_UPDATED_EVENT, bump);
    window.addEventListener(WHATSAPP_CONTACTS_UPDATED_EVENT, bump);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(MEDIA_UPDATED_EVENT, bump);
      window.removeEventListener(LOCATION_UPDATED_EVENT, bump);
      window.removeEventListener(ORDER_SYNC_UPDATED_EVENT, bump);
      window.removeEventListener(CROP_PROGRESS_UPDATED_EVENT, bump);
      window.removeEventListener(WHATSAPP_CONTACTS_UPDATED_EVENT, bump);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ordersRes, productsRes] = await Promise.all([
        api.get('/orders/my-orders'),
        api.get('/products'),
      ]);

      const completedIds = new Set(readCompletedOrderIds());
      const rawOrders = Array.isArray(ordersRes.data?.data)
        ? ordersRes.data.data
        : [];

      const normalizedOrders = rawOrders.map((order) =>
        completedIds.has(order.id) &&
          (order.payment?.status === 'APPROVED' ||
            order.status === 'CONFIRMED' ||
            order.status === 'COMPLETED')
          ? { ...order, status: 'COMPLETED' }
          : order,
      );

      const rawProducts = Array.isArray(productsRes.data?.data)
        ? productsRes.data.data
        : [];

      setOrders(normalizedOrders);
      setProducts(rawProducts);
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'Gagal memuat data dashboard dari server.'),
      );
      setOrders([]);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const productMap = useMemo(() => {
    const map = new Map();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const preOrderProjects = useMemo(() => {
    const derived = [];
    const allCropLogs = loadCropProgressLogs(null, null, {
      includeArchived: false,
    });
    const completedIds = new Set(
      readCompletedOrderIds().map((id) => String(id)),
    );

    orders.forEach((order) => {
      if (order.status === 'CANCELLED' || order.status === 'COMPLETED') return;

      const syncedMeta = getSyncedOrder(order.id);
      const parsedShippingInfo = parseOrderShipping(order.shippingAddress || syncedMeta?.shippingAddress);
      const deliveryUpdates = getFarmerUpdates(order);
      const hasDeliveryUpdate = deliveryUpdates.some(hasDeliveryTracking);
      const isDelivery = order.fulfillmentMethod === 'DELIVERY' ||
        order.deliveryMethod === 'DELIVERY' ||
        parsedShippingInfo.method === 'DELIVERY' ||
        hasDeliveryUpdate;
      const shippingInfo = { ...parsedShippingInfo, method: isDelivery ? 'DELIVERY' : 'PICKUP' };
      const buyerState = resolveBuyerOrderState(
        order,
        syncedMeta,
        completedIds.has(String(order.id)),
      );

      if (
        buyerState.orderStatus === ORDER_STATUS.COMPLETED ||
        buyerState.orderStatus === 'CANCELLED' ||
        buyerState.orderStatus === ORDER_STATUS.PAYMENT_REJECTED ||
        buyerState.paymentStatus === PAYMENT_STATUS.REJECTED
      ) {
        return;
      }

      const isPaymentApproved =
        buyerState.paymentStatus === PAYMENT_STATUS.APPROVED;
      const orderCreatedTs = new Date(order.createdAt || 0).getTime();

      (order.items || []).forEach((item) => {
        const productId = item.product?.id || item.productId;
        const productInfo = productMap.get(productId);
        const isPreOrder =
          productInfo?.type === 'PRE_ORDER' ||
          syncedMeta?.itemType === 'PRE_ORDER';

        if (!isPreOrder) return;

        const productName =
          item.product?.name || productInfo?.name || 'Proyek Titip Tanam';
        const resolvedLocation =
          syncedMeta?.pickupLocation ||
          getFarmLocation({
            farmerProfileId:
              productInfo?.farmerId ||
              productInfo?.farmer?.id ||
              syncedMeta?.farmerProfileId,
            productId,
            productName,
            farmName: productInfo?.farmer?.farmName,
            fallbackAddress: productInfo?.farmer?.location,
          });

        const localMatchingLogs = isPaymentApproved
          ? allCropLogs.filter((log) => {
              if (!log || log.archived) return false;
              const matchesOrderScope =
                (!log.orderId || String(log.orderId) === String(order.id)) &&
                (!Array.isArray(log.activeOrderIds) ||
                  log.activeOrderIds.length === 0 ||
                  log.activeOrderIds.some(
                    (id) => String(id) === String(order.id),
                  ));
              if (!matchesOrderScope) return false;

              const logTs = new Date(log.createdAt || 0).getTime();
              if (
                orderCreatedTs > 0 &&
                logTs > 0 &&
                logTs < orderCreatedTs - 60_000
              ) {
                return false;
              }

              return (
                (productId && String(log.productId) === String(productId)) ||
                (log.productName &&
                  log.productName.trim().toLowerCase() ===
                    productName.trim().toLowerCase())
              );
            })
          : [];
        const farmerUserId = item.product?.farmer?.userId || productInfo?.farmer?.userId;
        const farmerUpdate = getFarmerUpdate(order, farmerUserId);
        const apiReports = getFarmerReports(order, farmerUserId).map((report) => ({
          ...report,
          photoUrl: null,
          createdAt: report.createdAt || farmerUpdate.updatedAt || order.updatedAt,
        }));
        const matchingLogs = [...localMatchingLogs, ...apiReports].sort(
          (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
        );
        const latestLog = matchingLogs[0] || null;

        const isReadyForPickup =
          buyerState.orderStatus === ORDER_STATUS.SIAP_DIAMBIL ||
          buyerState.orderStatus === ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI;

        const progress = !isPaymentApproved
          ? 0
          : isReadyForPickup
            ? 100
            : latestLog?.percentage !== undefined
              ? Number(latestLog.percentage)
              : 0;

        const phase = !isPaymentApproved
          ? 'Menunggu Verifikasi Pembayaran Admin'
          : farmerUpdate?.deliveryStatus === 'ARRIVED'
            ? 'Pesanan sudah tiba di alamat'
            : farmerUpdate?.deliveryStatus === 'ON_THE_WAY'
              ? 'Pesanan sedang diantar ke alamat'
          : buyerState.orderStatus === ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI
            ? 'Menunggu Konfirmasi Penerimaan Anda'
            : buyerState.orderStatus === ORDER_STATUS.SIAP_DIAMBIL
              ? 'Siap Diambil di Kebun'
              : latestLog?.condition
                ? latestLog.condition
                : 'Pembayaran Terverifikasi · Menunggu Update Progres Petani';

        const statusLabel = !isPaymentApproved
          ? 'Menunggu Verifikasi Pembayaran Admin'
          : farmerUpdate?.deliveryStatus === 'ARRIVED'
            ? 'Pesanan sudah tiba di alamat'
            : farmerUpdate?.deliveryStatus === 'ON_THE_WAY'
              ? 'Pesanan sedang diantar'
          : buyerState.orderStatus === ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI
            ? 'Menunggu Konfirmasi Penerimaan'
            : buyerState.orderStatus === ORDER_STATUS.SIAP_DIAMBIL ||
                progress >= 100
              ? 'Siap Diambil di Kebun'
              : 'Sedang Tumbuh';

        const photoUrl = getProductPhoto({
          productId,
          productName,
          imageUrl: productInfo?.imageUrl,
        });

        const farmDisplayName =
          resolvedLocation?.farmName ||
          productInfo?.farmer?.farmName ||
          resolvedLocation?.farmerName ||
          'Kebun Mitra TANAMIN';
        const farmerDisplayName = resolvedLocation?.farmerName || '';
        const locationDisplay =
          resolvedLocation?.address ||
          productInfo?.farmer?.location ||
          'Petani Lokal Indonesia';

        const farmerTimeline =
          isPaymentApproved && matchingLogs.length > 0
            ? matchingLogs.map((log, idx) => ({
                title: `${log.condition} (${log.percentage}%)`,
                date: new Date(log.createdAt).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                }),
                status: idx === 0 ? 'current' : 'done',
                note: log.note,
                photoUrl: getProgressPhoto(log.id) || log.photoPreview || null,
                photoLabel: `Dokumentasi kebun · ${log.condition}`,
              }))
            : buildTimelineFromOrder(order, item, productInfo, buyerState);

        derived.push({
          id: `${order.id}-${item.id}`,
          orderId: order.id,
          productId,
          farmerId:
            resolvedLocation?.farmerId ||
            syncedMeta?.farmerId ||
            productInfo?.farmer?.userId ||
            null,
          farmerProfileId:
            resolvedLocation?.farmerProfileId ||
            syncedMeta?.farmerProfileId ||
            productInfo?.farmerId ||
            productInfo?.farmer?.id ||
            null,
          farmerEmail:
            resolvedLocation?.email ||
            syncedMeta?.farmerEmail ||
            productInfo?.farmer?.user?.email ||
            '',
          name: productName,
          farmName: farmDisplayName,
          farmerName: farmerDisplayName,
          location: locationDisplay,
          farmLocation: resolvedLocation,
          whatsapp:
            resolvedLocation?.whatsapp || productInfo?.farmer?.whatsapp || '',
          photoUrl,
          quantity: item.quantity,
          estimatedHarvest: productInfo?.estimatedHarvest || null,
          price: Number(item.price || productInfo?.price || 0),
          progress,
          phase,
          isPaymentApproved,
          paymentStatus: buyerState.paymentStatus,
          status: isPaymentApproved ? 'CONFIRMED' : 'PENDING',
          statusLabel,
          type: 'PRE_ORDER',
          timeline: farmerTimeline,
          deliveryMethod: shippingInfo.method,
          deliveryAddressInfo: shippingInfo,
          deliveryTracking: farmerUpdate,
          pickupSchedule: farmerUpdate?.pickupSchedule || order.pickupSchedule || '',
          farmerReports: apiReports,
        });
      });
    });

    return derived;
  }, [orders, productMap, syncTick]);

  const kpiStats = useMemo(() => {
    const completedIds = new Set(
      readCompletedOrderIds().map((id) => String(id)),
    );

    const activeTitipTanam = preOrderProjects.length;

    const ongoingOrders = orders.filter((order) => {
      if (order.status === 'CANCELLED' || order.status === 'COMPLETED') {
        return false;
      }
      const buyerState = resolveBuyerOrderState(
        order,
        getSyncedOrder(order.id),
        completedIds.has(String(order.id)),
      );
      return (
        buyerState.orderStatus !== ORDER_STATUS.COMPLETED &&
        buyerState.orderStatus !== 'CANCELLED'
      );
    }).length;

    const totalTransactions = orders
      .filter((order) => order.status !== 'CANCELLED')
      .reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);

    return {
      activeTitipTanam,
      ongoingOrders,
      totalTransactions,
    };
  }, [orders, preOrderProjects, syncTick]);

  const recommendedProducts = useMemo(() => products.slice(0, 4), [products]);

  const firstName = (user?.name || 'Pembeli').split(' ')[0];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <section className="relative isolate overflow-hidden rounded-3xl border border-[#1E4D2B] bg-[#1E4D2B] text-white shadow-xs">
        <img
          src="/images/hero-farmer.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-[82%_center] sm:object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#163A20]/95 via-[#1E4D2B]/82 to-[#1E4D2B]/60" />
        <div className="relative z-10 grid grid-cols-1 items-center gap-6 p-6 sm:p-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#EBF2EC]">
              <Sprout className="h-3.5 w-3.5" />
              Beranda Pembeli TANAMIN
            </span>
            <h1 className="font-display mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl lg:text-4xl">
              Selamat Datang, {firstName}!
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#EBF2EC]/90 sm:text-base">
              Pantau proyek titip tanammu, lacak status pesanan aktif, dan
              temukan pasokan bahan pangan segar langsung dari kebun petani
              lokal.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/catalog?type=PRE_ORDER"
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
              >
                Jelajahi Titip Tanam
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/orders"
                className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
              >
                Lihat Pesanan Saya
              </Link>
            </div>
          </div>

          <div className="hidden lg:col-span-4 lg:block">
            <div className="flex h-44 flex-col items-center justify-center rounded-2xl border border-white/20 bg-white/10 p-5 text-center backdrop-blur-xs">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
                <Sprout className="h-6 w-6" />
              </div>
              <p className="font-display mt-3 text-sm font-bold tracking-tight text-white">
                Ekosistem Pangan Adil
              </p>
              <p className="mt-1 text-xs text-[#EBF2EC]/85">
                Transaksi dilindungi sistem Escrow hingga panen diterima
              </p>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-amber-900">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadDashboardData}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#163A20]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
        </div>
      )}

      <section className="mt-7" aria-label="Ringkasan statistik pembeli">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="flex items-center gap-4 rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
              <Sprout className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#5A655D]">
                Titip Tanam Aktif
              </p>
              {loading ? (
                <div className="mt-1.5 h-7 w-14 animate-pulse rounded bg-[#EAE5DC]" />
              ) : (
                <p className="font-display mt-0.5 text-2xl font-extrabold tracking-tight text-[#18221B] tabular-nums">
                  {kpiStats.activeTitipTanam}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
              <ShoppingCart className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#5A655D]">
                Pesanan Berjalan
              </p>
              {loading ? (
                <div className="mt-1.5 h-7 w-14 animate-pulse rounded bg-[#EAE5DC]" />
              ) : (
                <p className="font-display mt-0.5 text-2xl font-extrabold tracking-tight text-[#18221B] tabular-nums">
                  {kpiStats.ongoingOrders}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
              <CreditCard className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#5A655D]">
                Total Transaksi
              </p>
              {loading ? (
                <div className="mt-1.5 h-7 w-28 animate-pulse rounded bg-[#EAE5DC]" />
              ) : (
                <p className="font-display mt-0.5 truncate text-2xl font-extrabold tracking-tight text-[#1E4D2B] tabular-nums">
                  {formatRupiah(kpiStats.totalTransactions)}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold tracking-tight text-[#18221B] sm:text-2xl">
              Proyek Titip Tanam Saya
            </h2>
            <p className="mt-1 text-sm text-[#5A655D]">
              Pantau pertumbuhan tanaman, catatan perawatan petani, dan jadwal
              estimasi panen secara berkala.
            </p>
          </div>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1 text-sm font-bold text-[#1E4D2B] hover:text-[#163A20]"
          >
            Semua Pesanan Saya
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {[1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-xs"
              >
                <div className="h-40 animate-pulse rounded-xl bg-[#EAE5DC]" />
                <div className="mt-4 h-5 w-2/3 animate-pulse rounded bg-[#EAE5DC]" />
                <div className="mt-2 h-3.5 w-1/2 animate-pulse rounded bg-[#F7F4EE]" />
                <div className="mt-4 h-2.5 w-full animate-pulse rounded-full bg-[#EBF2EC]" />
              </div>
            ))}
          </div>
        ) : preOrderProjects.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-[#E6E1D6] bg-white px-6 py-12 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
              <Sprout className="h-6 w-6" />
            </div>
            <h3 className="font-display mt-4 text-base font-extrabold tracking-tight text-[#18221B]">
              Belum ada proyek Titip Tanam yang sedang berjalan.
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#5A655D]">
              Jelajahi katalog untuk mendukung proyek Titip Tanam langsung
              bersama mitra petani lokal terverifikasi, atau lihat riwayat
              proyek yang telah tuntas di halaman Pesanan Saya.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/catalog?tab=preorder"
                className="inline-flex items-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#163A20]"
              >
                Jelajahi Titip Tanam
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/orders"
                className="inline-flex items-center gap-2 rounded-full border border-[#1E4D2B] bg-white px-5 py-2.5 text-sm font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
              >
                Riwayat Selesai
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {preOrderProjects.map((project) => {
              const farmerPhone = getFarmerPhone({
                farmerId: project.farmerId || project.farmLocation?.farmerId || null,
                farmerProfileId:
                  project.farmerProfileId ||
                  project.farmLocation?.farmerProfileId ||
                  null,
                productId: project.productId,
                productName: project.name,
                farmName: project.farmName,
                farmerName: project.farmerName,
                farmerEmail:
                  project.farmerEmail || project.farmLocation?.email || '',
                fallbackPhone: project.whatsapp,
              });
              const waUrl = buildWhatsAppUrl({
                phone: farmerPhone,
                type: project.deliveryMethod === 'DELIVERY' ? WA_TEMPLATE_TYPES.DELIVERY_COORDINATION : WA_TEMPLATE_TYPES.ORDER_COORDINATION,
                payload: {
                  farmName: project.farmName,
                  farmerName: project.farmerName,
                  buyerName: user?.name || 'Pembeli',
                  orderId: project.orderId,
                  productName: project.name,
                  quantity: project.quantity,
                  productType: 'PRE_ORDER',
                  unit: 'slot',
                },
              });

              return (
                <article
                  key={project.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white shadow-xs transition-colors hover:border-[#1E4D2B]/30"
                >
                  <div className="relative p-4 pb-0">
                    {project.photoUrl ? (
                      <img
                        src={project.photoUrl}
                        alt={project.name}
                        className="h-44 w-full rounded-xl border border-[#E6E1D6] object-cover"
                      />
                    ) : (
                      <PhotoPlaceholder
                        tone="green"
                        icon="sprout"
                        label={`Foto Lahan · ${project.name}`}
                        className="h-44 w-full rounded-xl"
                        iconClassName="h-9 w-9"
                      />
                    )}
                    <span
                      className={`absolute top-7 right-7 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                        project.isPaymentApproved
                          ? 'bg-[#1E4D2B] text-white'
                          : project.paymentStatus === PAYMENT_STATUS.REJECTED
                            ? 'border border-red-200 bg-red-50 text-red-700'
                            : 'border border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      <Sprout className="h-3.5 w-3.5" />
                      {project.statusLabel}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
                          {project.name}
                        </h3>
                        <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#5A655D]">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" />
                          <span>
                            {project.farmName}
                            {project.farmerName &&
                              project.farmerName !== project.farmName
                              ? ` (${project.farmerName})`
                              : ''}{' '}
                            · {project.location}
                          </span>
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#EBF2EC] px-2.5 py-1 text-xs font-bold text-[#1E4D2B] tabular-nums">
                        {project.quantity} Slot
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5A655D]">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#1E4D2B]" />
                        Estimasi Panen:{' '}
                        <strong className="text-[#18221B] tabular-nums">
                          {formatHarvestDate(project.estimatedHarvest, 'long')}
                        </strong>
                      </span>
                    </div>

                    <div className="mt-4 rounded-xl border border-[#E6E1D6] bg-[#F7F4EE] p-3.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#18221B]">
                          {project.phase}
                        </span>
                        <span className="font-extrabold text-[#1E4D2B] tabular-nums">
                          {project.progress}%
                        </span>
                      </div>
                      <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#EBF2EC]">
                        <div
                          className="h-full rounded-full bg-[#1E4D2B] transition-all duration-500"
                          style={{ width: `${project.progress}%` }}
                        />
                      </div>
                    </div>

                    {project.deliveryMethod === 'DELIVERY' && (
                      <div className="mt-3 space-y-3">
                        <div className="rounded-xl border border-[#1E4D2B]/15 bg-[#EBF2EC] p-3.5 text-xs text-[#1E4D2B]">
                          <p className="font-bold">Diantar ke Alamat</p>
                          <p className="mt-1 text-[#18221B]">{project.deliveryAddressInfo?.address || 'Alamat pengantaran tidak tersedia.'}</p>
                          {project.deliveryAddressInfo?.landmark && <p className="mt-1">Patokan: <strong>{project.deliveryAddressInfo.landmark}</strong></p>}
                          {(project.deliveryAddressInfo?.mapsUrl || (project.deliveryAddressInfo?.latitude && project.deliveryAddressInfo?.longitude)) && (
                            <a href={project.deliveryAddressInfo.mapsUrl || buildGoogleMapsDirectionsUrl({ latitude: project.deliveryAddressInfo.latitude, longitude: project.deliveryAddressInfo.longitude, address: project.deliveryAddressInfo.address })} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-bold underline">
                              Lihat Titik Alamat di Maps <Navigation className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        {project.isPaymentApproved && <DeliveryTracker stage={project.deliveryTracking?.deliveryStatus || 'PREPARING'} courierInfo={project.deliveryTracking?.courierInfo} estimatedArrival={project.deliveryTracking?.estimatedArrival} />}
                      </div>
                    )}
                    {project.pickupSchedule && (
                      <div className="mt-3 rounded-xl border border-[#1E4D2B]/15 bg-[#EBF2EC] p-3.5 text-xs text-[#1E4D2B]">
                        <p className="font-bold">Jadwal Ambil dari Petani</p>
                        <p className="mt-1 text-[#18221B]">{project.pickupSchedule}</p>
                      </div>
                    )}
                    {project.farmerReports?.length > 0 && (
                      <div className="mt-3 rounded-xl border border-[#1E4D2B]/15 bg-white p-3.5 text-xs text-[#18221B]">
                        <p className="font-bold text-[#1E4D2B]">Riwayat Laporan Progres Petani</p>
                        <ul className="mt-2 space-y-2">
                          {project.farmerReports.slice(0, 5).map((report, index) => (
                            <li key={report.id || `${report.createdAt || 'report'}-${index}`} className="border-t border-[#1E4D2B]/10 pt-2 first:border-0 first:pt-0">
                              <p className="font-semibold">{report.condition || 'Pembaruan progres'}{report.percentage != null ? ` · ${report.percentage}%` : ''}</p>
                              <p className="mt-0.5 leading-relaxed">{report.note || report.progressNote}</p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="mt-5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedProject(project)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#163A20]"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Lihat Progres
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapModalProject(project)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#1E4D2B] bg-[#EBF2EC] px-4 py-2.5 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#1E4D2B] hover:text-white"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Lokasi Kebun (Maps)
                      </button>
                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#E6E1D6] bg-white px-4 py-2 text-xs font-bold text-[#18221B] transition-colors hover:border-[#1E4D2B] hover:text-[#1E4D2B]"
                        >
                          <MessageCircle className="h-3.5 w-3.5 text-[#1E4D2B]" />
                          Tanya Petani via WhatsApp
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="inline-flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-4 py-2 text-xs font-semibold text-[#5A655D]"
                        >
                          <MessageCircle className="h-3.5 w-3.5 opacity-60" />
                          Nomor WA Petani Belum Tersedia
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold tracking-tight text-[#18221B] sm:text-2xl">
              Rekomendasi Hasil Tani &amp; Titip Tanam
            </h2>
            <p className="mt-1 text-sm text-[#5A655D]">
              Komoditas segar pilihan langsung dari petani lokal terverifikasi.
            </p>
          </div>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1 text-sm font-bold text-[#1E4D2B] hover:text-[#163A20]"
          >
            Lihat Semua Katalog
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-xs"
              >
                <div className="h-36 animate-pulse rounded-xl bg-[#EAE5DC]" />
                <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-[#EAE5DC]" />
                <div className="mt-2 h-3.5 w-1/2 animate-pulse rounded bg-[#F7F4EE]" />
                <div className="mt-4 h-9 w-full animate-pulse rounded-full bg-[#EBF2EC]" />
              </div>
            ))}
          </div>
        ) : recommendedProducts.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-[#E6E1D6] bg-white px-6 py-12 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAE5DC] text-[#1E4D2B]/70">
              <Package className="h-6 w-6" />
            </div>
            <h3 className="font-display mt-4 text-base font-extrabold tracking-tight text-[#18221B]">
              Belum Ada Produk Tersedia
            </h3>
            <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-[#5A655D]">
              Belum ada produk atau stok yang tersedia dari petani saat ini.
              Produk akan muncul setelah mitra petani menambahkan komoditas dan
              disetujui Admin.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {recommendedProducts.map((item) => {
              const typeMeta = getProductTypeMeta(item.type);
              const syncedPhoto =
                syncTick >= 0
                  ? getProductPhoto({
                    productId: item.id,
                    productName: item.name,
                    imageUrl: item.imageUrl,
                  })
                  : null;
              const farmMeta =
                syncTick >= 0
                  ? getFarmLocation({
                    farmerProfileId: item.farmerId || item.farmer?.id,
                    productId: item.id,
                    productName: item.name,
                    farmName: item.farmer?.farmName,
                    fallbackAddress: item.farmer?.location,
                  })
                  : null;
              const recFarmName =
                farmMeta?.farmName ||
                item.farmer?.farmName ||
                farmMeta?.farmerName ||
                'Kebun Mitra TANAMIN';
              const recLocation =
                farmMeta?.address || item.farmer?.location || '';

              return (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white shadow-xs transition-all hover:-translate-y-0.5 hover:border-[#1E4D2B]/30"
                >
                  <div className="relative p-3 pb-0">
                    {syncedPhoto ? (
                      <img
                        src={syncedPhoto}
                        alt={item.name}
                        className="h-36 w-full rounded-xl border border-[#E6E1D6] object-cover"
                      />
                    ) : (
                      <PhotoPlaceholder
                        tone={item.type === 'PRE_ORDER' ? 'green' : 'warm'}
                        icon={item.type === 'PRE_ORDER' ? 'sprout' : 'wheat'}
                        label={item.name}
                        className="h-36 w-full rounded-xl"
                        iconClassName="h-7 w-7"
                      />
                    )}
                    <span className="absolute top-5 right-5 inline-flex items-center gap-1 rounded-full bg-[#1E4D2B] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      {item.type === 'PRE_ORDER' ? (
                        <Sprout className="h-3 w-3" />
                      ) : (
                        <PackageCheck className="h-3 w-3" />
                      )}
                      {typeMeta.shortLabel}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="font-display line-clamp-1 text-base font-bold tracking-tight text-[#18221B]">
                      {item.name}
                    </h3>
                    <p className="mt-1 flex items-center gap-1 text-xs text-[#5A655D]">
                      <MapPin className="h-3 w-3 shrink-0 text-[#1E4D2B]" />
                      <span className="truncate">
                        {recFarmName}
                        {recLocation ? ` · ${recLocation}` : ''}
                      </span>
                    </p>
                    <div className="mt-3 flex items-baseline justify-between">
                      <p className="text-base font-extrabold text-[#1E4D2B] tabular-nums">
                        {formatRupiah(item.price)}
                        <span className="text-xs font-medium text-[#5A655D]">
                          {' '}
                          / kg
                        </span>
                      </p>
                      <span className="text-[11px] font-semibold text-[#5A655D] tabular-nums">
                        Stok: {item.stock}
                      </span>
                    </div>

                    <div className="mt-4 pt-1">
                      <Link
                        to={`/products/${item.id}`}
                        className="block w-full rounded-full bg-[#1E4D2B] py-2 text-center text-xs font-bold text-white transition-colors hover:bg-[#163A20]"
                      >
                        {item.type === 'PRE_ORDER'
                          ? 'Mulai Titip Tanam'
                          : 'Beli Hasil Tani'}
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {selectedProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18221B]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="progress-modal-title"
          onClick={() => setSelectedProject(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-md sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E1D6] pb-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-3 py-1 text-xs font-bold text-[#1E4D2B]">
                  <Sprout className="h-3.5 w-3.5" />
                  Catatan Progres Kebun
                </span>
                <h2
                  id="progress-modal-title"
                  className="font-display mt-2 text-xl font-extrabold tracking-tight text-[#18221B]"
                >
                  {selectedProject.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#5A655D]">
                  {selectedProject.farmName} · {selectedProject.location} ·
                  Estimasi Panen{' '}
                  <strong className="text-[#18221B] tabular-nums">
                    {formatHarvestDate(selectedProject.estimatedHarvest, 'long')}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                className="rounded-xl border border-[#E6E1D6] p-2 text-[#5A655D] hover:bg-[#F7F4EE] hover:text-[#18221B]"
                aria-label="Tutup modal progres"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE] p-4">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-[#18221B]">{selectedProject.phase}</span>
                <span className="text-[#1E4D2B] tabular-nums">
                  {selectedProject.progress}% Selesai
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#EBF2EC]">
                <div
                  className="h-full rounded-full bg-[#1E4D2B]"
                  style={{ width: `${selectedProject.progress}%` }}
                />
              </div>
            </div>

            <ol className="mt-6 space-y-5">
              {selectedProject.timeline.map((step, index) => {
                const isLast = index === selectedProject.timeline.length - 1;
                const isDone = step.status === 'done';
                const isCurrent = step.status === 'current';

                return (
                  <li key={step.title} className="relative flex gap-4">
                    {!isLast && (
                      <span
                        className={`absolute top-8 left-3.5 h-[calc(100%-1.5rem)] w-0.5 ${isDone ? 'bg-[#1E4D2B]' : 'bg-[#E6E1D6]'
                          }`}
                        aria-hidden="true"
                      />
                    )}
                    <div
                      className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${isDone
                        ? 'bg-[#1E4D2B] text-white'
                        : isCurrent
                          ? 'border-2 border-[#1E4D2B] bg-[#EBF2EC] text-[#1E4D2B]'
                          : 'border border-[#E6E1D6] bg-[#F7F4EE] text-[#5A655D]'
                        }`}
                    >
                      {isDone ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : isCurrent ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        index + 1
                      )}
                    </div>

                    <div className="flex-1 rounded-2xl border border-[#E6E1D6] bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-sm font-bold tracking-tight text-[#18221B]">
                          {step.title}
                        </h3>
                        <span className="rounded-full bg-[#F7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#5A655D] tabular-nums">
                          {step.date}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#5A655D]">
                        {step.note}
                      </p>

                      {step.status !== 'upcoming' &&
                        (step.photoUrl ? (
                          <img
                            src={step.photoUrl}
                            alt={step.photoLabel}
                            className="mt-3 h-40 w-full rounded-xl border border-[#E6E1D6] object-cover"
                          />
                        ) : (
                          <PhotoPlaceholder
                            tone={isCurrent ? 'green' : 'warm'}
                            icon="camera"
                            label={step.photoLabel}
                            className="mt-3 h-28 w-full rounded-xl"
                            iconClassName="h-6 w-6"
                          />
                        ))}
                    </div>
                  </li>
                );
              })}
            </ol>

            <div className="mt-6 flex flex-col justify-end gap-3 border-t border-[#E6E1D6] pt-4 sm:flex-row">
              {(() => {
                const modalFarmerPhone = getFarmerPhone({
                  farmerId:
                    selectedProject.farmerId ||
                    selectedProject.farmLocation?.farmerId ||
                    null,
                  farmerProfileId:
                    selectedProject.farmerProfileId ||
                    selectedProject.farmLocation?.farmerProfileId ||
                    null,
                  productId: selectedProject.productId,
                  productName: selectedProject.name,
                  farmName: selectedProject.farmName,
                  farmerName: selectedProject.farmerName,
                  farmerEmail:
                    selectedProject.farmerEmail ||
                    selectedProject.farmLocation?.email ||
                    '',
                  fallbackPhone: selectedProject.whatsapp,
                });
                const modalWaUrl = buildWhatsAppUrl({
                  phone: modalFarmerPhone,
                  type: selectedProject.deliveryMethod === 'DELIVERY' ? WA_TEMPLATE_TYPES.DELIVERY_COORDINATION : WA_TEMPLATE_TYPES.ORDER_COORDINATION,
                  payload: {
                    farmName: selectedProject.farmName,
                    farmerName: selectedProject.farmerName,
                    buyerName: user?.name || 'Pembeli',
                    orderId: selectedProject.orderId,
                    productName: selectedProject.name,
                    quantity: selectedProject.quantity,
                    productType: 'PRE_ORDER',
                    unit: 'slot',
                  },
                });

                return modalWaUrl ? (
                  <a
                    href={modalWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#1E4D2B] bg-white px-5 py-2.5 text-sm font-bold text-[#1E4D2B] hover:bg-[#EBF2EC]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Tanya Petani via WhatsApp
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-5 py-2.5 text-sm font-semibold text-[#5A655D]"
                  >
                    <MessageCircle className="h-4 w-4 opacity-60" />
                    Nomor WA Petani Belum Tersedia
                  </button>
                );
              })()}
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                className="rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#163A20]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {mapModalProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18221B]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="farm-map-modal-title"
          onClick={() => setMapModalProject(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E1D6] pb-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-3 py-1 text-xs font-bold text-[#1E4D2B]">
                  <MapPin className="h-3.5 w-3.5" />
                  Navigasi Kebun Titip Tanam
                </span>
                <h2
                  id="farm-map-modal-title"
                  className="font-display mt-2 text-xl font-extrabold tracking-tight text-[#18221B]"
                >
                  {mapModalProject.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#5A655D]">
                  {mapModalProject.farmName} · {mapModalProject.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMapModalProject(null)}
                className="rounded-xl border border-[#E6E1D6] p-2 text-[#5A655D] hover:bg-[#F7F4EE] hover:text-[#18221B]"
                aria-label="Tutup modal lokasi kebun"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5">
              <FarmMapCard
                mode="preview"
                location={mapModalProject.farmLocation}
                title={`Lokasi Kebun ${mapModalProject.farmName}`}
              />
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setMapModalProject(null)}
                className="rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#163A20]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
