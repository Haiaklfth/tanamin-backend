import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileImage,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  RefreshCw,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import PhotoPlaceholder from '../../components/PhotoPlaceholder';
import FarmMapCard from '../../components/FarmMapCard';
import DeliveryTracker from '../../components/DeliveryTracker';
import {
  COMPLETED_ORDERS_STORAGE_KEY,
  REVIEWS_STORAGE_KEY,
  formatRupiah,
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
  GLOBAL_PRODUCT_MEDIA_KEY,
  MEDIA_UPDATED_EVENT,
  getProductPhoto,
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
  ORDER_FEES_STORAGE_KEY,
  ORDER_FEES_UPDATED_EVENT,
  ORDER_STATUS,
  ORDER_SYNC_UPDATED_EVENT,
  confirmOrderReceivedByCustomer,
  getSyncedOrder,
  parseOrderShipping,
  markOrderPaymentReuploaded,
  resolveBuyerOrderState,
  resolveOrderFinancials,
  upsertSyncedOrder,
} from '../../utils/orderSync';

const INITIAL_VISIBLE_ORDERS = 3;

const STATUS_TABS = [
  { key: 'ALL', label: 'Semua' },
  { key: 'PENDING', label: 'Menunggu Pembayaran/Verifikasi' },
  { key: 'CONFIRMED', label: 'Diproses/Ditanam' },
  { key: 'COMPLETED', label: 'Selesai' },
  { key: 'CANCELLED', label: 'Dibatalkan' },
];

const RATING_LABELS = {
  1: 'Sangat Kurang',
  2: 'Kurang Memuaskan',
  3: 'Cukup Baik',
  4: 'Memuaskan',
  5: 'Sangat Memuaskan!',
};

const ALLOWED_PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

function formatShortOrderCode(orderId) {
  const raw = String(orderId || '').trim();
  if (!raw) return '#-';
  if (raw.length <= 6) return `#${raw}`;
  return `#...${raw.slice(-6)}`;
}

function getCompactDeliveryStageLabel(stage) {
  if (stage === 'ON_THE_WAY') return 'Status Antar: Sedang Diantar';
  if (stage === 'ARRIVED') return 'Status Antar: Pesanan Tiba';
  return 'Status Antar: Sedang Disiapkan';
}

function getFarmerUpdates(order) {
  const raw = order?.farmerUpdates;
  const updates = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  const farmerIds = new Set(
    (order?.items || []).map((item) => item?.product?.farmer?.userId).filter(Boolean),
  );
  const matched = updates.filter((entry) => !entry?.farmerUserId || farmerIds.has(entry.farmerUserId));
  return matched.length ? matched : updates;
}

function getFarmerUpdate(order) {
  return getFarmerUpdates(order).sort(
    (a, b) => new Date(b?.updatedAt || 0) - new Date(a?.updatedAt || 0),
  )[0] || null;
}

function getFarmerReports(order) {
  const reports = getFarmerUpdates(order).flatMap((entry) => {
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

function getLatestFarmerStatus(update, reports, fallback) {
  if (update?.deliveryStatus === 'ARRIVED') return 'Pesanan sudah tiba di alamat';
  if (update?.deliveryStatus === 'ON_THE_WAY') return 'Pesanan sedang diantar ke alamat';
  if (hasDeliveryTracking(update)) return 'Pengantaran sedang disiapkan petani';
  if (reports[0]?.condition) {
    const percentage = reports[0].percentage;
    return `Progres petani: ${reports[0].condition}${percentage != null ? ` (${percentage}%)` : ''}`;
  }
  if (update?.pickupSchedule) return 'Jadwal pengambilan diperbarui petani';
  return fallback;
}

function formatPickupSchedule(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('id-ID', {
        day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      });
}

export default function OrderHistoryPage() {
  const { user } = useAuth();
  const uploadInputRef = useRef(null);
  const ordersListTopRef = useRef(null);

  const [orders, setOrders] = useState([]);
  const [productsById, setProductsById] = useState({});
  const [mapModalTarget, setMapModalTarget] = useState(null);
  const [syncTick, setSyncTick] = useState(0);
  const [reviewsMap, setReviewsMap] = useState(() => {
    const list = readJsonStorage(REVIEWS_STORAGE_KEY, []);
    const map = {};
    if (Array.isArray(list)) {
      list.forEach((rev) => {
        if (rev?.orderId) map[rev.orderId] = rev;
      });
    }
    return map;
  });

  const [activeStatus, setActiveStatus] = useState('ALL');
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_ORDERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedOrderIds, setExpandedOrderIds] = useState({});
  const [copiedOrderId, setCopiedOrderId] = useState(null);

  const [toast, setToast] = useState(null);

  const [uploadTargetOrder, setUploadTargetOrder] = useState(null);
  const [proofFile, setProofFile] = useState(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);

  const [confirmTargetOrder, setConfirmTargetOrder] = useState(null);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewText, setReviewText] = useState('');

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
  }, []);

  const toggleOrderDetail = useCallback((orderId) => {
    setExpandedOrderIds((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  }, []);

  const handleCopyOrderId = useCallback(async (orderId) => {
    if (!orderId) return;
    const text = String(orderId);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const tempInput = document.createElement('input');
      tempInput.value = text;
      document.body.appendChild(tempInput);
      tempInput.select();
      document.execCommand('copy');
      document.body.removeChild(tempInput);
    }
    setCopiedOrderId(text);
    setTimeout(() => {
      setCopiedOrderId((prev) => (prev === text ? null : prev));
    }, 2000);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!proofFile) {
      setProofPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(proofFile);
    setProofPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [proofFile]);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ordersRes, productsRes] = await Promise.all([
        api.get('/orders/my-orders'),
        api.get('/products').catch(() => ({ data: { data: [] } })),
      ]);
      const rawOrders = Array.isArray(ordersRes.data?.data)
        ? ordersRes.data.data
        : [];
      const rawProducts = Array.isArray(productsRes.data?.data)
        ? productsRes.data.data
        : [];
      const pMap = {};
      rawProducts.forEach((p) => {
        if (p?.id) pMap[p.id] = p;
      });
      setProductsById(pMap);

      rawOrders.forEach((order) => {
        const existingSynced = getSyncedOrder(order.id);
        if (
          order.payment?.status === 'APPROVED' &&
          existingSynced &&
          existingSynced.paymentStatus !== 'APPROVED'
        ) {
          upsertSyncedOrder(order.id, {
            paymentStatus: 'APPROVED',
            orderStatus:
              order.status === 'COMPLETED'
                ? ORDER_STATUS.COMPLETED
                : ORDER_STATUS.PERLU_DIPROSES,
            status:
              order.status === 'COMPLETED'
                ? ORDER_STATUS.COMPLETED
                : ORDER_STATUS.PERLU_DIPROSES,
            adminVerifiedAt:
              order.payment?.verifiedAt || new Date().toISOString(),
            rejectionReason: '',
          });
        }
      });

      setOrders(rawOrders);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Gagal memuat riwayat pesanan.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    const bump = () => setSyncTick((t) => t + 1);
    const onStorage = (event) => {
      if (
        !event.key ||
        event.key === GLOBAL_PRODUCT_MEDIA_KEY ||
        event.key === GLOBAL_FARM_LOCATIONS_KEY ||
        event.key === GLOBAL_PRODUCT_FARMERS_KEY ||
        event.key === SYNCED_ORDERS_KEY ||
        event.key === ORDER_FEES_STORAGE_KEY ||
        event.key === FARMER_CONTACTS_STORAGE_KEY
      ) {
        bump();
      }
    };
    window.addEventListener(MEDIA_UPDATED_EVENT, bump);
    window.addEventListener(LOCATION_UPDATED_EVENT, bump);
    window.addEventListener(ORDER_SYNC_UPDATED_EVENT, bump);
    window.addEventListener(ORDER_FEES_UPDATED_EVENT, bump);
    window.addEventListener(WHATSAPP_CONTACTS_UPDATED_EVENT, bump);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(MEDIA_UPDATED_EVENT, bump);
      window.removeEventListener(LOCATION_UPDATED_EVENT, bump);
      window.removeEventListener(ORDER_SYNC_UPDATED_EVENT, bump);
      window.removeEventListener(ORDER_FEES_UPDATED_EVENT, bump);
      window.removeEventListener(WHATSAPP_CONTACTS_UPDATED_EVENT, bump);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_ORDERS);
  }, [activeStatus]);

  const resolvedOrders = useMemo(() => {
    const locallyCompletedIds = new Set(
      readJsonStorage(COMPLETED_ORDERS_STORAGE_KEY, []).map((id) => String(id)),
    );

    return orders.map((order) => {
      const syncedMeta = getSyncedOrder(order.id);
      const state = resolveBuyerOrderState(
        order,
        syncedMeta,
        locallyCompletedIds.has(String(order.id)),
      );
      return { order, syncedMeta, state };
    });
  }, [orders, syncTick]);

  const statusCounts = useMemo(() => {
    const counts = {
      ALL: resolvedOrders.length,
      PENDING: 0,
      CONFIRMED: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };
    resolvedOrders.forEach(({ state }) => {
      if (counts[state.tabBucket] !== undefined) {
        counts[state.tabBucket] += 1;
      }
    });
    return counts;
  }, [resolvedOrders]);

  const filteredOrders = useMemo(() => {
    if (activeStatus === 'ALL') return resolvedOrders;
    return resolvedOrders.filter(({ state }) => state.tabBucket === activeStatus);
  }, [resolvedOrders, activeStatus]);

  const displayedOrders = useMemo(
    () => filteredOrders.slice(0, visibleCount),
    [filteredOrders, visibleCount],
  );
  const remainingOrdersCount = Math.max(0, filteredOrders.length - visibleCount);

  const handleOpenUploadModal = (order) => {
    setUploadTargetOrder(order);
    setProofFile(null);
    setUploadError('');
  };

  const handleCloseUploadModal = () => {
    if (uploading) return;
    setUploadTargetOrder(null);
    setProofFile(null);
    setUploadError('');
  };

  const handleProofFileSelect = (file) => {
    setUploadError('');
    if (!file) return;
    if (!ALLOWED_PROOF_TYPES.includes(file.type)) {
      setUploadError(
        'Format file harus berupa gambar JPG, JPEG, PNG, atau WebP.',
      );
      return;
    }
    if (file.size > MAX_PROOF_BYTES) {
      setUploadError('Ukuran file maksimal 5 MB.');
      return;
    }
    setProofFile(file);
  };

  const handleUploadSubmit = async (event) => {
    event.preventDefault();
    if (!uploadTargetOrder) return;
    if (!proofFile) {
      setUploadError('Pilih gambar bukti transfer terlebih dahulu.');
      return;
    }

    setUploading(true);
    setUploadError('');
    try {
      const formData = new FormData();
      formData.append('proof', proofFile);

      const response = await api.post(
        `/orders/${uploadTargetOrder.id}/payment`,
        formData,
      );

      markOrderPaymentReuploaded(uploadTargetOrder.id, {
        customerId: user?.id || null,
        customerEmail: user?.email?.trim().toLowerCase() || '',
        totalAmount: Number(uploadTargetOrder.totalAmount || 0),
      });

      setUploadTargetOrder(null);
      setProofFile(null);
      showToast(
        response.data?.message ||
        'Bukti pembayaran berhasil diunggah. Menunggu verifikasi admin.',
      );
      await fetchOrders();
    } catch (err) {
      setUploadError(
        getApiErrorMessage(err, 'Gagal mengunggah bukti pembayaran.'),
      );
    } finally {
      setUploading(false);
    }
  };

  const handleOpenConfirmModal = (order) => {
    setConfirmTargetOrder(order);
    setRating(5);
    setHoverRating(0);
    setReviewText('');
  };

  const handleCompleteOrderAndReview = (event) => {
    event.preventDefault();
    if (!confirmTargetOrder) return;

    const orderId = confirmTargetOrder.id;
    const syncedMeta = getSyncedOrder(orderId);
    const locallyCompletedIds = readJsonStorage(
      COMPLETED_ORDERS_STORAGE_KEY,
      [],
    );
    const isLocallyCompleted =
      Array.isArray(locallyCompletedIds) &&
      locallyCompletedIds.some((id) => String(id) === String(orderId));
    const currentState = resolveBuyerOrderState(
      confirmTargetOrder,
      syncedMeta,
      isLocallyCompleted,
    );
    const orderShipping = parseOrderShipping(syncedMeta?.shippingAddress || confirmTargetOrder.shippingAddress);
    const tracking = getFarmerUpdate(confirmTargetOrder);
    const deliveryArrived = tracking?.deliveryStatus === 'ARRIVED';
    const alreadyCompleted = currentState.orderStatus === ORDER_STATUS.COMPLETED;
    if (!currentState.canConfirmReceived && !deliveryArrived && !alreadyCompleted) {
      setConfirmTargetOrder(null);
      return;
    }

    const firstOrderItem = confirmTargetOrder.items?.[0] || null;
    const firstProductId =
      firstOrderItem?.product?.id || firstOrderItem?.productId || null;
    const matchedProduct = firstProductId ? productsById[firstProductId] : null;
    const resolvedFarm =
      syncedMeta?.pickupLocation ||
      getFarmLocation({
        productId: firstProductId,
        productName: firstOrderItem?.product?.name || matchedProduct?.name,
        farmerProfileId:
          matchedProduct?.farmerId ||
          matchedProduct?.farmer?.id ||
          syncedMeta?.farmerProfileId ||
          null,
        farmName: matchedProduct?.farmer?.farmName,
      });

    if (!alreadyCompleted) {
      confirmOrderReceivedByCustomer(confirmTargetOrder, {
        farmLocation: resolvedFarm,
        productInfo: matchedProduct,
        customerName: user?.name || 'Pembeli TANAMIN',
      });

      if (
        Array.isArray(locallyCompletedIds) &&
        !locallyCompletedIds.includes(orderId)
      ) {
        localStorage.setItem(
          COMPLETED_ORDERS_STORAGE_KEY,
          JSON.stringify([...locallyCompletedIds, orderId]),
        );
      }
    }

    const existingReviews = readJsonStorage(REVIEWS_STORAGE_KEY, []);

    const newReview = {
      orderId,
      userId: user?.id || null,
      userEmail: user?.email?.trim().toLowerCase() || '',
      rating,
      productRating: rating,
      farmerRating: rating,
      farmerName:
        matchedProduct?.farmer?.farmName ||
        matchedProduct?.farmer?.farmerName ||
        resolvedFarm?.farmName ||
        resolvedFarm?.farmerName ||
        'Mitra Petani TANAMIN',
      comment: reviewText.trim(),
      reviewerName: user?.name || 'Pembeli TANAMIN',
      items: (confirmTargetOrder.items || []).map((item) => ({
        productId: item.product?.id || item.productId || null,
        name: item.product?.name || 'Komoditas',
        quantity: item.quantity,
      })),
      totalAmount: Number(confirmTargetOrder.totalAmount || 0),
      createdAt: new Date().toISOString(),
    };

    const filteredExisting = Array.isArray(existingReviews)
      ? existingReviews.filter((r) => r.orderId !== orderId)
      : [];
    const nextReviews = [newReview, ...filteredExisting];
    localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(nextReviews));
    window.dispatchEvent(new Event('tanamin_reviews_updated'));

    setReviewsMap((prev) => ({ ...prev, [orderId]: newReview }));
    setSyncTick((t) => t + 1);
    setConfirmTargetOrder(null);
    showToast(
      alreadyCompleted
        ? `Terima kasih! Ulasan Anda untuk pesanan ${formatShortOrderCode(orderId)} berhasil disimpan.`
        : `Pesanan #${orderId} selesai! Dana escrow kini siap dicairkan Admin ke petani. Terima kasih atas ulasan Anda.`,
    );
  };

  const isConfirmModalReviewOnly = useMemo(() => {
    if (!confirmTargetOrder) return false;
    const syncedMeta = getSyncedOrder(confirmTargetOrder.id);
    const locallyCompletedIds = readJsonStorage(
      COMPLETED_ORDERS_STORAGE_KEY,
      [],
    );
    const isLocallyCompleted =
      Array.isArray(locallyCompletedIds) &&
      locallyCompletedIds.some(
        (id) => String(id) === String(confirmTargetOrder.id),
      );
    const modalState = resolveBuyerOrderState(
      confirmTargetOrder,
      syncedMeta,
      isLocallyCompleted,
    );
    return modalState.orderStatus === ORDER_STATUS.COMPLETED;
  }, [confirmTargetOrder, syncTick]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {toast && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 flex max-w-md items-start gap-3 rounded-2xl border border-[#1E4D2B]/25 bg-[#1E4D2B] px-5 py-4 text-sm text-white shadow-xl"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#EBF2EC]" />
          <p className="leading-relaxed font-medium">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 rounded-lg p-0.5 text-white/75 hover:bg-white/15 hover:text-white"
            aria-label="Tutup notifikasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#18221B] sm:text-3xl">
            Riwayat Pesanan
          </h1>
          <p className="mt-1 text-sm text-[#5A655D]">
            Pantau semua pesanan hasil tani &amp; proyek Titip Tanam kamu di
            satu tempat.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchOrders}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-white px-4 py-2 text-xs font-bold text-[#18221B] hover:border-[#1E4D2B] hover:text-[#1E4D2B]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </button>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-5 py-2 text-xs font-bold text-white hover:bg-[#163A20]"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Belanja Lagi
          </Link>
        </div>
      </div>

      <div
        className="mt-6 flex flex-wrap items-center gap-2"
        role="tablist"
        aria-label="Filter status pesanan"
      >
        {STATUS_TABS.map((tab) => {
          const isActive = activeStatus === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveStatus(tab.key)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${isActive
                ? 'bg-[#1E4D2B] text-white shadow-xs'
                : 'border border-[#E6E1D6] bg-white text-[#5A655D] hover:bg-[#EBF2EC] hover:text-[#1E4D2B]'
                }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${isActive
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F7F4EE] text-[#18221B]'
                  }`}
              >
                {statusCounts[tab.key]}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchOrders}
            className="rounded-full bg-[#1E4D2B] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#163A20]"
          >
            Coba Lagi
          </button>
        </div>
      )}

      <div ref={ordersListTopRef} className="mt-6 scroll-mt-24 space-y-5">
        {loading ? (
          [1, 2, 3].map((item) => (
            <div
              key={item}
              className="rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-xs"
            >
              <div className="flex gap-4">
                <div className="h-24 w-28 animate-pulse rounded-xl bg-[#EAE5DC]" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-5 w-40 animate-pulse rounded-full bg-[#EBF2EC]" />
                  <div className="h-6 w-2/3 animate-pulse rounded bg-[#EAE5DC]" />
                  <div className="h-4 w-1/3 animate-pulse rounded bg-[#F7F4EE]" />
                </div>
              </div>
            </div>
          ))
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#E6E1D6] bg-white px-6 py-16 text-center shadow-xs">
            <Package className="mx-auto h-12 w-12 text-[#1E4D2B]/40" />
            <h2 className="font-display mt-4 text-lg font-extrabold tracking-tight text-[#18221B]">
              {activeStatus === 'ALL'
                ? 'Belum Ada Riwayat Pesanan'
                : 'Tidak Ada Pesanan dengan Status Ini'}
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#5A655D]">
              {activeStatus === 'ALL'
                ? 'Mulai jelajahi hasil tani segar dan proyek Titip Tanam langsung dari kebun petani lokal.'
                : 'Pilih tab status lain untuk melihat daftar pesanan Anda.'}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              {activeStatus !== 'ALL' ? (
                <button
                  type="button"
                  onClick={() => setActiveStatus('ALL')}
                  className="rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#163A20]"
                >
                  Tampilkan Semua Pesanan
                </button>
              ) : (
                <Link
                  to="/catalog"
                  className="rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#163A20]"
                >
                  Jelajahi Katalog
                </Link>
              )}
            </div>
          </div>
        ) : (
          displayedOrders.map(({ order, syncedMeta, state }) => {
            const paymentStatusInfo = state.paymentBadge;
            const needsPaymentUpload = state.needsPaymentUpload;
            const parsedDeliveryInfo = parseOrderShipping(order.shippingAddress || syncedMeta?.shippingAddress);
            const deliveryTracking = getFarmerUpdate(order);
            const farmerProgressReports = getFarmerReports(order);
            const isDelivery = order.fulfillmentMethod === 'DELIVERY' ||
              order.deliveryMethod === 'DELIVERY' ||
              parsedDeliveryInfo.method === 'DELIVERY' ||
              hasDeliveryTracking(deliveryTracking);
            const deliveryInfo = { ...parsedDeliveryInfo, method: isDelivery ? 'DELIVERY' : 'PICKUP' };
            const financials = resolveOrderFinancials(order, syncedMeta);
            const farmerStatusLabel = state.paymentStatus === 'APPROVED' && state.orderStatus !== ORDER_STATUS.COMPLETED
              ? getLatestFarmerStatus(deliveryTracking, farmerProgressReports, state.farmerStepLabel)
              : state.farmerStepLabel;
            const farmerHasUpdate = farmerStatusLabel !== state.farmerStepLabel;
            const orderStatusInfo = farmerHasUpdate && state.orderStatus !== ORDER_STATUS.COMPLETED
              ? { ...state.orderBadge, label: farmerStatusLabel }
              : state.orderBadge;
            const isOrderCompleted =
              state.orderStatus === ORDER_STATUS.COMPLETED;
            const canConfirmReceived =
              !isOrderCompleted &&
              (state.canConfirmReceived ||
                (state.paymentStatus === 'APPROVED' &&
                  deliveryTracking?.deliveryStatus === 'ARRIVED'));
            const deliveryMapsUrl = deliveryInfo.mapsUrl || buildGoogleMapsDirectionsUrl({
              address: deliveryInfo.address,
              latitude: deliveryInfo.latitude,
              longitude: deliveryInfo.longitude,
            });

            const firstItem = order.items?.[0];
            const firstProductId = firstItem?.product?.id || firstItem?.productId;
            const firstProductInfo = firstProductId
              ? productsById[firstProductId]
              : null;
            const firstItemName =
              firstItem?.product?.name || 'Pesanan Komoditas TANAMIN';
            const savedReview = reviewsMap[order.id];
            const isExpanded = Boolean(expandedOrderIds[order.id]);
            const canGiveReviewOnly = isOrderCompleted && !savedReview;

            const orderPhoto =
              syncTick >= 0
                ? getProductPhoto({
                    productId: firstProductId || syncedMeta?.productId,
                    productName: firstItemName,
                    imageUrl: firstProductInfo?.imageUrl,
                  })
                : null;
            const farmLocation =
              syncTick >= 0
                ? syncedMeta?.pickupLocation ||
                  getFarmLocation({
                    farmerProfileId:
                      firstProductInfo?.farmerId ||
                      firstProductInfo?.farmer?.id ||
                      syncedMeta?.farmerProfileId,
                    productId: firstProductId || syncedMeta?.productId,
                    productName: firstItemName,
                    farmName: firstProductInfo?.farmer?.farmName,
                    fallbackAddress: firstProductInfo?.farmer?.location,
                  })
                : null;
            const directMapsUrl = buildGoogleMapsDirectionsUrl(farmLocation);

            const farmerPhone = getFarmerPhone({
              farmerId: syncedMeta?.farmerId || farmLocation?.farmerId || null,
              farmerProfileId:
                firstProductInfo?.farmerId ||
                firstProductInfo?.farmer?.id ||
                syncedMeta?.farmerProfileId ||
                farmLocation?.farmerProfileId ||
                null,
              productId: firstProductId || syncedMeta?.productId || null,
              productName: firstItemName,
              farmName:
                farmLocation?.farmName ||
                syncedMeta?.farmName ||
                firstProductInfo?.farmer?.farmName ||
                '',
              farmerName:
                farmLocation?.farmerName || syncedMeta?.farmerName || '',
              farmerEmail:
                syncedMeta?.farmerEmail || farmLocation?.email || '',
              fallbackPhone:
                farmLocation?.whatsapp || firstProductInfo?.farmer?.whatsapp || '',
            });
            const resolvedProductType =
              firstProductInfo?.type || syncedMeta?.itemType || 'READY_STOCK';
            const unitLabel =
              resolvedProductType === 'PRE_ORDER' ? 'slot' : 'kg';
            const totalQuantity =
              (order.items || []).reduce(
                (sum, item) => sum + Number(item?.quantity || 0),
                0,
              ) ||
              Number(firstItem?.quantity || syncedMeta?.quantity || 1);
            const farmDisplayName =
              farmLocation?.farmName ||
              syncedMeta?.farmName ||
              firstProductInfo?.farmer?.farmName ||
              farmLocation?.farmerName ||
              syncedMeta?.farmerName ||
              'Kebun Mitra TANAMIN';
            const pickupAddressDisplay =
              farmLocation?.address ||
              deliveryInfo.address ||
              firstProductInfo?.farmer?.location ||
              'Lokasi kebun mitra TANAMIN';
            const waUrl = buildWhatsAppUrl({
              phone: farmerPhone,
              type: isDelivery ? WA_TEMPLATE_TYPES.DELIVERY_COORDINATION : WA_TEMPLATE_TYPES.ORDER_COORDINATION,
              payload: {
                farmName:
                  farmLocation?.farmName ||
                  syncedMeta?.farmName ||
                  firstProductInfo?.farmer?.farmName ||
                  '',
                farmerName:
                  farmLocation?.farmerName || syncedMeta?.farmerName || '',
                buyerName:
                  user?.name || syncedMeta?.recipientName || 'Pembeli',
                orderId: order.id,
                productName: firstItemName,
                quantity: firstItem?.quantity || syncedMeta?.quantity || 1,
                productType: resolvedProductType,
                unit: unitLabel,
              },
            });

            return (
              <article
                key={order.id}
                className="rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-xs transition-colors hover:border-[#1E4D2B]/35 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold sm:px-3 sm:py-1 sm:text-xs ${orderStatusInfo.badgeClass}`}
                    >
                      {orderStatusInfo.label}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#1E4D2B]/20 bg-[#F7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E4D2B] sm:py-1 sm:text-xs">
                      {isDelivery ? (
                        <Truck className="h-3 w-3 shrink-0" />
                      ) : (
                        <MapPin className="h-3 w-3 shrink-0" />
                      )}
                      {isDelivery ? 'Diantar ke Alamat' : 'Ambil di Kebun'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-[#5A655D] tabular-nums">
                    <span>
                      {new Date(order.createdAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                    <span className="text-[#D8D1C2]" aria-hidden="true">
                      •
                    </span>
                    <span className="font-mono font-semibold text-[#18221B]">
                      {formatShortOrderCode(order.id)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-3.5 sm:gap-4">
                  {orderPhoto ? (
                    <img
                      src={orderPhoto}
                      alt={firstItemName}
                      className="h-14 w-14 shrink-0 rounded-xl border border-[#E6E1D6] object-cover sm:h-16 sm:w-16"
                    />
                  ) : (
                    <PhotoPlaceholder
                      tone={state.tabBucket === 'CONFIRMED' ? 'green' : 'warm'}
                      icon="wheat"
                      compact
                      className="h-14 w-14 shrink-0 rounded-xl sm:h-16 sm:w-16"
                      iconClassName="h-6 w-6"
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <h2 className="font-display truncate text-base font-semibold tracking-tight text-[#1B2A1E] sm:text-lg">
                      {firstItemName}
                      {order.items?.length > 1
                        ? ` +${order.items.length - 1} lainnya`
                        : ''}
                    </h2>
                    <p className="mt-0.5 truncate text-xs text-[#5C6B5E] tabular-nums sm:text-sm">
                      {totalQuantity} {unitLabel} • {farmDisplayName}
                    </p>
                    {isDelivery &&
                      state.paymentStatus === 'APPROVED' &&
                      !isOrderCompleted && (
                        <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E4D2B]">
                          <Truck className="h-3 w-3 shrink-0" />
                          {getCompactDeliveryStageLabel(deliveryTracking?.deliveryStatus)}
                        </span>
                      )}
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-[11px] font-medium text-[#6B7A6D]">
                      Total Bayar
                    </p>
                    <p className="font-display text-base font-bold tracking-tight text-[#1E4D2B] tabular-nums sm:text-lg">
                      {formatRupiah(order.totalAmount || financials.grandTotal)}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECE7DC] pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {savedReview ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/90 bg-amber-50/85 px-2.5 py-1 text-xs font-bold text-[#18221B] tabular-nums">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        <span>{Number(savedReview.rating || 5).toFixed(1)}</span>
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold sm:text-xs ${paymentStatusInfo.badgeClass}`}
                      >
                        {paymentStatusInfo.label}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {needsPaymentUpload && (
                      <button
                        type="button"
                        onClick={() => handleOpenUploadModal(order)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E4D2B] px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20] sm:text-sm"
                      >
                        <Upload className="h-3.5 w-3.5 shrink-0" />
                        <span>Unggah Bukti Transfer</span>
                      </button>
                    )}

                    {canConfirmReceived && (
                      <button
                        type="button"
                        onClick={() => handleOpenConfirmModal(order)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E4D2B] px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20] sm:text-sm"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>Konfirmasi Pesanan Diterima</span>
                      </button>
                    )}

                    {canGiveReviewOnly && (
                      <button
                        type="button"
                        onClick={() => handleOpenConfirmModal(order)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E4D2B] px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20] sm:text-sm"
                      >
                        <Star className="h-3.5 w-3.5 shrink-0" />
                        <span>Beri Ulasan</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleOrderDetail(order.id)}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8D1C2] bg-[#FAF8F4] px-3.5 py-2 text-xs font-semibold text-[#1E4D2B] transition-colors hover:border-[#1E4D2B]/30 hover:bg-[#EBF2EC] sm:text-sm"
                    >
                      <span>{isExpanded ? 'Tutup Detail' : 'Lihat Detail'}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-transform duration-300 ease-out ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div
                  aria-hidden={!isExpanded}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                    isExpanded
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'pointer-events-none grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="mt-4 space-y-4 border-t border-dashed border-[#E6E1D6] pt-4">
                      {needsPaymentUpload && (
                        <div
                          className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                            state.paymentStatus === 'REJECTED'
                              ? 'border-red-200 bg-red-50 text-red-800'
                              : 'border-amber-200 bg-amber-50 text-amber-900'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 text-xs leading-relaxed">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <div>
                              {state.paymentStatus === 'REJECTED' ? (
                                <>
                                  <p className="font-bold">
                                    Bukti transfer sebelumnya ditolak oleh Admin
                                  </p>
                                  {state.rejectionReason && (
                                    <p className="mt-0.5">
                                      Alasan:{' '}
                                      <strong>{state.rejectionReason}</strong>
                                    </p>
                                  )}
                                </>
                              ) : (
                                <>
                                  <p className="font-bold">
                                    Menunggu bukti transfer pembayaran
                                  </p>
                                  <p className="mt-0.5">
                                    Segera transfer ke Rekening Escrow TANAMIN
                                    dan unggah bukti transfer agar pesanan
                                    diproses.
                                  </p>
                                </>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenUploadModal(order)}
                            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#163A20]"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            Upload Bukti Transfer
                          </button>
                        </div>
                      )}

                      {canConfirmReceived && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-[#1E4D2B]/25 bg-[#EBF2EC] p-4 text-xs leading-relaxed text-[#1E4D2B]">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                          <div>
                            <p className="font-bold">
                              {isDelivery
                                ? 'Pesanan telah tiba di alamat tujuan Anda'
                                : state.orderStatus ===
                                    ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI
                                  ? 'Petani menandai hasil panen telah diambil di kebun'
                                  : 'Hasil panen sudah siap diambil di kebun petani'}
                            </p>
                            <p className="mt-0.5 text-[#18221B]/80">
                              Jika hasil panen sudah Anda terima dengan baik,
                              tekan tombol Konfirmasi Pesanan Diterima agar dana
                              escrow dapat diteruskan ke petani.
                            </p>
                          </div>
                        </div>
                      )}

                      {isDelivery ? (
                        <div className="space-y-3">
                          <div className="rounded-xl border border-[#1E4D2B]/15 bg-[#EBF2EC] p-3.5 text-xs text-[#1E4D2B]">
                            <p className="font-bold">Alamat Tujuan</p>
                            <p className="mt-1 text-[#18221B]">
                              {deliveryInfo.address ||
                                'Alamat pengantaran tidak tersedia.'}
                            </p>
                            {deliveryInfo.landmark && (
                              <p className="mt-1">
                                Patokan: <strong>{deliveryInfo.landmark}</strong>
                              </p>
                            )}
                            {deliveryMapsUrl && (
                              <a
                                href={deliveryMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-2 inline-flex items-center gap-1 font-bold underline"
                              >
                                Lihat Titik Alamat di Maps
                                <Navigation className="h-3 w-3" />
                              </a>
                            )}
                          </div>

                          {state.paymentStatus === 'APPROVED' && (
                            <DeliveryTracker
                              stage={
                                isOrderCompleted
                                  ? 'COMPLETED'
                                  : deliveryTracking?.deliveryStatus || 'PREPARING'
                              }
                              orderStatus={state.orderStatus}
                              isCompleted={isOrderCompleted}
                              courierInfo={deliveryTracking?.courierInfo}
                              estimatedArrival={
                                deliveryTracking?.estimatedArrival
                              }
                            />
                          )}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-[#1E4D2B]/15 bg-[#EBF2EC]/70 p-3.5 text-xs text-[#1E4D2B]">
                          <p className="font-bold">
                            Lokasi Pengambilan Mandiri (Self-Pickup)
                          </p>
                          <p className="mt-1 font-semibold text-[#18221B]">
                            {farmDisplayName}
                          </p>
                          <p className="mt-0.5 text-[#18221B]/85">
                            {pickupAddressDisplay}
                          </p>
                        </div>
                      )}

                      {(deliveryTracking?.pickupSchedule || order.pickupSchedule || syncedMeta?.pickupSchedule) && (
                        <div className="rounded-xl border border-[#1E4D2B]/15 bg-[#EBF2EC]/70 p-3 text-xs text-[#1E4D2B]">
                          <p className="font-bold">Jadwal Pengambilan dari Petani</p>
                          <p className="mt-1 inline-flex items-center gap-1.5 font-semibold tabular-nums">
                            <Clock className="h-3 w-3 shrink-0" />
                            {formatPickupSchedule(deliveryTracking?.pickupSchedule || order.pickupSchedule || syncedMeta.pickupSchedule)}
                          </p>
                        </div>
                      )}

                      {farmerProgressReports.length > 0 && (
                        <div className="rounded-xl border border-[#1E4D2B]/15 bg-[#EBF2EC]/70 p-3.5 text-xs text-[#18221B]">
                          <p className="font-bold text-[#1E4D2B]">Riwayat Laporan Progres Petani</p>
                          <ul className="mt-2 space-y-2">
                            {farmerProgressReports.slice(0, 5).map((report, index) => (
                              <li key={report.id || `${report.createdAt || 'report'}-${index}`} className="border-t border-[#1E4D2B]/10 pt-2 first:border-0 first:pt-0">
                                <p className="font-semibold">
                                  {report.condition || 'Pembaruan progres'}
                                  {report.percentage != null ? ` · ${report.percentage}%` : ''}
                                  {report.createdAt && ` · ${new Date(report.createdAt).toLocaleDateString('id-ID')}`}
                                </p>
                                <p className="mt-0.5 leading-relaxed">{report.note || report.progressNote}</p>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/70 px-4 py-3.5 text-xs sm:text-sm">
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E1D6] pb-2.5">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-[#5A655D]">
                              ID Pesanan Lengkap
                            </p>
                            <p className="truncate font-mono text-xs font-bold text-[#18221B] tabular-nums">
                              #{order.id}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyOrderId(order.id)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                          >
                            {copiedOrderId === String(order.id) ? (
                              <>
                                <Check className="h-3 w-3" />
                                Tersalin
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Salin ID
                              </>
                            )}
                          </button>
                        </div>

                        <ul className="space-y-1.5">
                          {(order.items || []).map((item) => (
                            <li
                              key={item.id}
                              className="flex items-center justify-between gap-3"
                            >
                              <span className="font-medium text-[#18221B]">
                                {item.product?.name || 'Produk'}{' '}
                                <span className="text-[#5A655D] tabular-nums">
                                  × {item.quantity} {unitLabel} (
                                  {formatRupiah(
                                    item.price || item.product?.price,
                                  )}
                                  )
                                </span>
                              </span>
                              <span className="shrink-0 font-bold text-[#18221B] tabular-nums">
                                {formatRupiah(item.subtotal)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-3 space-y-1 border-t border-[#E6E1D6] pt-2.5 text-xs">
                          <div className="flex items-center justify-between gap-3 text-[#5A655D]">
                            <span>Subtotal Komoditas</span>
                            <span className="font-semibold text-[#18221B] tabular-nums">
                              {formatRupiah(financials.subtotal)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 text-[#5A655D]">
                            <span>
                              Biaya Ongkir
                              {isDelivery
                                ? financials.distanceKm !== null &&
                                  !financials.isEstimatedFlat
                                  ? ` (${financials.distanceKm} km)`
                                  : financials.shippingFee > 0
                                    ? ' (Estimasi Flat)'
                                    : ''
                                : ' (Ambil di Kebun)'}
                            </span>
                            <span
                              className={`font-semibold tabular-nums ${
                                !isDelivery
                                  ? 'text-[#1E4D2B]'
                                  : 'text-[#18221B]'
                              }`}
                            >
                              {!isDelivery
                                ? 'Gratis'
                                : formatRupiah(financials.shippingFee)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 text-[#5A655D]">
                            <span>Biaya Layanan</span>
                            <span className="font-semibold text-[#18221B] tabular-nums">
                              {formatRupiah(financials.serviceFee)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 border-t border-[#E6E1D6] pt-2 font-bold text-[#18221B]">
                            <span>Total Bayar</span>
                            <span className="text-[#1E4D2B] tabular-nums">
                              {formatRupiah(
                                order.totalAmount || financials.grandTotal,
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#E6E1D6] bg-[#F7F4EE] p-4 text-xs text-[#5A655D]">
                        <p className="font-bold text-[#18221B] tabular-nums">
                          Status Alur Escrow Pesanan{' '}
                          {formatShortOrderCode(order.id)}
                        </p>
                        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <div className="rounded-lg border border-[#E6E1D6] bg-white p-2.5">
                            <p className="text-[11px] text-[#5A655D]">
                              1. Pembayaran
                            </p>
                            <p className="mt-0.5 font-bold text-[#1E4D2B]">
                              {paymentStatusInfo.label}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#E6E1D6] bg-white p-2.5">
                            <p className="text-[11px] text-[#5A655D]">
                              2. Progres Pesanan
                            </p>
                            <p className="mt-0.5 font-bold text-[#1E4D2B]">
                              {orderStatusInfo.label}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#5A655D]">
                              {farmerStatusLabel}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#E6E1D6] bg-white p-2.5">
                            <p className="text-[11px] text-[#5A655D]">
                              3. Verifikasi Admin
                            </p>
                            <p className="mt-0.5 font-bold text-[#18221B] tabular-nums">
                              {order.payment?.verifiedAt ||
                              syncedMeta?.adminVerifiedAt
                                ? new Date(
                                    order.payment?.verifiedAt ||
                                      syncedMeta?.adminVerifiedAt,
                                  ).toLocaleDateString('id-ID')
                                : 'Menunggu verifikasi Admin'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {savedReview ? (
                        <div className="rounded-xl border border-[#E6E1D6] bg-[#EBF2EC] p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#1E4D2B]">
                              Ulasan Anda untuk Petani
                            </span>
                            <div
                              className="flex items-center gap-0.5"
                              aria-label={`Rating ${savedReview.rating} dari 5`}
                            >
                              {[1, 2, 3, 4, 5].map((starNum) => (
                                <Star
                                  key={starNum}
                                  className={`h-4 w-4 ${
                                    starNum <= savedReview.rating
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-[#E6E1D6]'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          {savedReview.comment && (
                            <p className="mt-1.5 text-xs leading-relaxed text-[#5A655D]">
                              &ldquo;{savedReview.comment}&rdquo;
                            </p>
                          )}
                        </div>
                      ) : canGiveReviewOnly ? (
                        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E6E1D6] bg-[#F7F4EE] p-3.5 sm:flex-row sm:items-center">
                          <p className="text-xs font-medium text-[#5A655D]">
                            Pesanan selesai. Bagikan pengalaman Anda untuk
                            membantu petani mitra TANAMIN.
                          </p>
                          <button
                            type="button"
                            onClick={() => handleOpenConfirmModal(order)}
                            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#163A20]"
                          >
                            <Star className="h-3.5 w-3.5" />
                            Beri Ulasan
                          </button>
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setMapModalTarget({
                              orderId: order.id,
                              productName: firstItemName,
                              farmLocation,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#1E4D2B] bg-white px-4 py-2 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          Lokasi Kebun (Maps)
                        </button>

                        {directMapsUrl && (
                          <a
                            href={directMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B]/10 px-4 py-2 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#1E4D2B] hover:text-white"
                          >
                            <Navigation className="h-3.5 w-3.5" />
                            Navigasi Google Maps ke Kebun
                          </a>
                        )}

                        {waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF2EC] px-4 py-2 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#1E4D2B] hover:text-white"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            {isDelivery
                              ? 'Chat Petani / Minta Live Location WA'
                              : 'Chat Petani via WhatsApp'}
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-4 py-2 text-xs font-semibold text-[#5A655D]"
                          >
                            <MessageCircle className="h-3.5 w-3.5 opacity-60" />
                            Nomor WA Petani Belum Tersedia
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}

        {!loading && filteredOrders.length > INITIAL_VISIBLE_ORDERS && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#E6E1D6] bg-white px-5 py-4 text-center shadow-2xs">
            <p className="text-xs font-semibold text-[#5A655D] tabular-nums">
              Menampilkan {displayedOrders.length} dari {filteredOrders.length}{' '}
              pesanan
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {remainingOrdersCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) => prev + INITIAL_VISIBLE_ORDERS)
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-5 py-2.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20] sm:text-sm"
                >
                  <span>
                    Tampilkan Pesanan Lainnya ({remainingOrdersCount} tersisa)
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0" />
                </button>
              )}

              {remainingOrdersCount > INITIAL_VISIBLE_ORDERS && (
                <button
                  type="button"
                  onClick={() => setVisibleCount(filteredOrders.length)}
                  className="inline-flex items-center rounded-full border border-[#1E4D2B]/25 bg-[#EBF2EC] px-4 py-2.5 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#DDE9DF] sm:text-sm"
                >
                  Tampilkan Semua
                </button>
              )}

              {visibleCount > INITIAL_VISIBLE_ORDERS && (
                <button
                  type="button"
                  onClick={() => {
                    setVisibleCount(INITIAL_VISIBLE_ORDERS);
                    ordersListTopRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'start',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-white px-4 py-2.5 text-xs font-bold text-[#5A655D] transition-colors hover:border-[#1E4D2B] hover:text-[#1E4D2B] sm:text-sm"
                >
                  <span>Tampilkan Lebih Sedikit</span>
                  <ChevronUp className="h-4 w-4 shrink-0" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {uploadTargetOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18221B]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-proof-modal-title"
          onClick={handleCloseUploadModal}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-md sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E1D6] pb-4">
              <div>
                <h2
                  id="upload-proof-modal-title"
                  className="font-display text-lg font-extrabold tracking-tight text-[#18221B]"
                >
                  Upload Bukti Transfer
                </h2>
                <p className="mt-0.5 text-xs text-[#5A655D] tabular-nums">
                  Pesanan #{uploadTargetOrder.id} · Total{' '}
                  <strong className="text-[#1E4D2B]">
                    {formatRupiah(uploadTargetOrder.totalAmount)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseUploadModal}
                className="rounded-xl border border-[#E6E1D6] p-1.5 text-[#5A655D] hover:bg-[#F7F4EE]"
                aria-label="Tutup modal upload"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-[#E6E1D6] bg-[#F7F4EE] p-3.5 text-xs text-[#5A655D]">
              <p className="font-bold text-[#1E4D2B]">
                Rekening Escrow PT Tanamin Pangan Nusantara:
              </p>
              <p className="mt-1 tabular-nums">
                BCA:{' '}
                <strong className="font-mono text-[#18221B]">1234567890</strong>{' '}
                · Mandiri:{' '}
                <strong className="font-mono text-[#18221B]">0987654321</strong>
              </p>
            </div>

            <form onSubmit={handleUploadSubmit} className="mt-4">
              <input
                ref={uploadInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  handleProofFileSelect(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />

              {!proofFile ? (
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#E6E1D6] bg-[#F7F4EE]/60 px-6 py-8 text-center transition-colors hover:border-[#1E4D2B] hover:bg-[#EBF2EC]/40"
                >
                  <Upload className="h-7 w-7 text-[#1E4D2B]" />
                  <span className="mt-2.5 text-sm font-bold text-[#18221B]">
                    Pilih Gambar Bukti Transfer
                  </span>
                  <span className="mt-1 text-xs text-[#5A655D]">
                    Format JPG, JPEG, PNG, atau WebP (maks. 5 MB)
                  </span>
                </button>
              ) : (
                <div className="rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/60 p-4">
                  <div className="flex items-center gap-4">
                    <img
                      src={proofPreviewUrl}
                      alt="Pratinjau bukti transfer"
                      className="h-24 w-24 shrink-0 rounded-xl border border-[#E6E1D6] bg-white object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1 text-xs font-bold text-[#1E4D2B]">
                        <FileImage className="h-3.5 w-3.5" />
                        File terpilih
                      </p>
                      <p className="mt-1 truncate text-sm font-semibold text-[#18221B]">
                        {proofFile.name}
                      </p>
                      <div className="mt-2.5 flex gap-2">
                        <button
                          type="button"
                          onClick={() => uploadInputRef.current?.click()}
                          className="rounded-lg border border-[#1E4D2B] bg-white px-3 py-1 text-xs font-semibold text-[#1E4D2B]"
                        >
                          Ganti
                        </button>
                        <button
                          type="button"
                          onClick={() => setProofFile(null)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700"
                        >
                          <Trash2 className="h-3 w-3" />
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {uploadError && (
                <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-red-600">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {uploadError}
                </p>
              )}

              <div className="mt-6 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleCloseUploadModal}
                  disabled={uploading}
                  className="rounded-full border border-[#E6E1D6] px-5 py-2.5 text-xs font-bold text-[#18221B] hover:bg-[#F7F4EE]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={uploading || !proofFile}
                  className="inline-flex items-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#163A20] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {uploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {uploading ? 'Mengunggah...' : 'Kirim Bukti Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmTargetOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18221B]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-received-modal-title"
          onClick={() => setConfirmTargetOrder(null)}
        >
          <div
            className="w-full max-w-xl rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-md sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E1D6] pb-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-3 py-1 text-xs font-bold text-[#1E4D2B]">
                  {isConfirmModalReviewOnly ? (
                    <Star className="h-3.5 w-3.5" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {isConfirmModalReviewOnly
                    ? 'Penilaian Pesanan'
                    : 'Penyelesaian Pesanan'}
                </span>
                <h2
                  id="confirm-received-modal-title"
                  className="font-display mt-2 text-xl font-extrabold tracking-tight text-[#18221B] sm:text-2xl"
                >
                  {isConfirmModalReviewOnly
                    ? 'Beri Ulasan untuk Petani'
                    : 'Konfirmasi Pesanan Diterima'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setConfirmTargetOrder(null)}
                className="rounded-xl border border-[#E6E1D6] p-1.5 text-[#5A655D] hover:bg-[#F7F4EE]"
                aria-label="Tutup modal konfirmasi"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE] p-4">
              <div className="flex items-center gap-3.5">
                <PhotoPlaceholder
                  tone="green"
                  icon="wheat"
                  compact
                  className="h-16 w-16 shrink-0 rounded-xl"
                  iconClassName="h-6 w-6"
                />
                <div>
                  <h3 className="font-display text-sm font-extrabold tracking-tight text-[#18221B] sm:text-base">
                    {confirmTargetOrder.items?.[0]?.product?.name ||
                      'Hasil Tani TANAMIN'}
                    {confirmTargetOrder.items?.length === 1
                      ? ` (${confirmTargetOrder.items[0].quantity} kg)`
                      : ` (+${confirmTargetOrder.items.length - 1} lainnya)`}
                  </h3>
                  <p className="mt-0.5 font-mono text-xs text-[#5A655D] tabular-nums">
                    Nomor pesanan #{confirmTargetOrder.id}
                  </p>
                  <p className="text-xs text-[#5A655D] tabular-nums">
                    Dipesan{' '}
                    {new Date(confirmTargetOrder.createdAt).toLocaleDateString(
                      'id-ID',
                      { day: 'numeric', month: 'long', year: 'numeric' },
                    )}
                  </p>
                </div>
              </div>
              <p className="font-display shrink-0 text-base font-extrabold tracking-tight text-[#1E4D2B] tabular-nums">
                {formatRupiah(confirmTargetOrder.totalAmount)}
              </p>
            </div>

            <form
              onSubmit={handleCompleteOrderAndReview}
              className="mt-6 space-y-5"
            >
              <div>
                <p className="text-sm font-bold text-[#18221B]">
                  Beri nilai untuk Petani Mitra
                </p>
                <div className="mt-3 flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((starValue) => {
                    const active = starValue <= (hoverRating || rating);
                    return (
                      <button
                        key={starValue}
                        type="button"
                        onMouseEnter={() => setHoverRating(starValue)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => setRating(starValue)}
                        className="rounded-lg p-1 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4D2B]"
                        aria-label={`Beri ${starValue} bintang`}
                      >
                        <Star
                          className={`h-9 w-9 transition-colors ${active
                            ? 'fill-amber-400 text-amber-400'
                            : 'fill-[#EAE5DC] text-[#EAE5DC]'
                            }`}
                        />
                      </button>
                    );
                  })}
                  <span className="ml-2 text-sm font-bold text-[#1E4D2B]">
                    {RATING_LABELS[hoverRating || rating]}
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="farmer-review-input"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Ulasan untuk Petani (Opsional)
                </label>
                <textarea
                  id="farmer-review-input"
                  rows={4}
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  placeholder="Ceritakan pengalamanmu menerima hasil panen segar dari petani..."
                  className="mt-2 w-full rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-3 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setConfirmTargetOrder(null)}
                  className="rounded-full border border-[#E6E1D6] px-6 py-3 text-sm font-bold text-[#18221B] hover:bg-[#F7F4EE]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex items-center justify-center gap-2 rounded-full bg-[#1E4D2B] px-7 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#163A20]"
                >
                  {isConfirmModalReviewOnly ? (
                    <Star className="h-4 w-4" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  {isConfirmModalReviewOnly
                    ? 'Kirim Ulasan'
                    : 'Selesaikan Pesanan & Kirim Ulasan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {mapModalTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18221B]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-map-modal-title"
          onClick={() => setMapModalTarget(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E1D6] pb-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-3 py-1 text-xs font-bold text-[#1E4D2B]">
                  <MapPin className="h-3.5 w-3.5" />
                  Navigasi Pengambilan Hasil Panen
                </span>
                <h2
                  id="order-map-modal-title"
                  className="font-display mt-2 text-xl font-extrabold tracking-tight text-[#18221B]"
                >
                  {mapModalTarget.productName}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-[#5A655D] tabular-nums">
                  Pesanan #{mapModalTarget.orderId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMapModalTarget(null)}
                className="rounded-xl border border-[#E6E1D6] p-2 text-[#5A655D] hover:bg-[#F7F4EE] hover:text-[#18221B]"
                aria-label="Tutup modal peta kebun"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5">
              <FarmMapCard
                mode="preview"
                location={mapModalTarget.farmLocation}
                title="Titik Pengambilan di Kebun Petani"
              />
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setMapModalTarget(null)}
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
