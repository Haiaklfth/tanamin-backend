import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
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
  ORDER_STATUS,
  ORDER_SYNC_UPDATED_EVENT,
  confirmOrderReceivedByCustomer,
  getDeliveryTracking,
  getSyncedOrder,
  parseOrderShipping,
  markOrderPaymentReuploaded,
  resolveBuyerOrderState,
  upsertSyncedOrder,
} from '../../utils/orderSync';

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

export default function OrderHistoryPage() {
  const { user } = useAuth();
  const uploadInputRef = useRef(null);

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState(null);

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
        event.key === FARMER_CONTACTS_STORAGE_KEY
      ) {
        bump();
      }
    };
    window.addEventListener(MEDIA_UPDATED_EVENT, bump);
    window.addEventListener(LOCATION_UPDATED_EVENT, bump);
    window.addEventListener(ORDER_SYNC_UPDATED_EVENT, bump);
    window.addEventListener(WHATSAPP_CONTACTS_UPDATED_EVENT, bump);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(MEDIA_UPDATED_EVENT, bump);
      window.removeEventListener(LOCATION_UPDATED_EVENT, bump);
      window.removeEventListener(ORDER_SYNC_UPDATED_EVENT, bump);
      window.removeEventListener(WHATSAPP_CONTACTS_UPDATED_EVENT, bump);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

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
    const currentState = resolveBuyerOrderState(
      confirmTargetOrder,
      syncedMeta,
      false,
    );
    const orderShipping = parseOrderShipping(syncedMeta?.shippingAddress || confirmTargetOrder.shippingAddress);
    const tracking = getDeliveryTracking(orderId);
    const deliveryArrived = orderShipping.method === 'DELIVERY' && tracking?.stage === 'ARRIVED';
    if (!currentState.canConfirmReceived && !deliveryArrived) {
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

    confirmOrderReceivedByCustomer(confirmTargetOrder, {
      farmLocation: resolvedFarm,
      productInfo: matchedProduct,
      customerName: user?.name || 'Pembeli TANAMIN',
    });

    const completedIds = readJsonStorage(COMPLETED_ORDERS_STORAGE_KEY, []);
    if (Array.isArray(completedIds) && !completedIds.includes(orderId)) {
      localStorage.setItem(
        COMPLETED_ORDERS_STORAGE_KEY,
        JSON.stringify([...completedIds, orderId]),
      );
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
      `Pesanan #${orderId} selesai! Dana escrow kini siap dicairkan Admin ke petani. Terima kasih atas ulasan Anda.`,
    );
  };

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

      <div className="mt-6 space-y-5">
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
          filteredOrders.map(({ order, syncedMeta, state }) => {
            const orderStatusInfo = state.orderBadge;
            const paymentStatusInfo = state.paymentBadge;
            const needsPaymentUpload = state.needsPaymentUpload;
            const deliveryInfo = parseOrderShipping(syncedMeta?.shippingAddress || order.shippingAddress);
            const isDelivery = deliveryInfo.method === 'DELIVERY';
            const deliveryTracking = getDeliveryTracking(order.id);
            const canConfirmReceived = state.canConfirmReceived || (isDelivery && state.paymentStatus === 'APPROVED' && deliveryTracking?.stage === 'ARRIVED');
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
            const isExpanded = expandedOrderId === order.id;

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
                unit: resolvedProductType === 'PRE_ORDER' ? 'slot' : 'kg',
              },
            });

            return (
              <article
                key={order.id}
                className="rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-xs transition-colors hover:border-[#1E4D2B]/30 sm:p-6"
              >
                <div className="flex flex-col gap-5 sm:flex-row">
                  {orderPhoto ? (
                    <img
                      src={orderPhoto}
                      alt={firstItemName}
                      className="h-28 w-full shrink-0 rounded-xl border border-[#E6E1D6] object-cover sm:h-28 sm:w-32"
                    />
                  ) : (
                    <PhotoPlaceholder
                      tone={state.tabBucket === 'CONFIRMED' ? 'green' : 'warm'}
                      icon="wheat"
                      compact
                      className="h-28 w-full shrink-0 rounded-xl sm:h-28 sm:w-32"
                      iconClassName="h-8 w-8"
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${orderStatusInfo.badgeClass}`}
                        >
                          {orderStatusInfo.label}
                        </span>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${paymentStatusInfo.badgeClass}`}
                        >
                          {paymentStatusInfo.label}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#1E4D2B]/20 bg-[#F7F4EE] px-2.5 py-1 text-xs font-semibold text-[#1E4D2B]">
                          <MapPin className="h-3 w-3" />
                          {isDelivery ? 'Diantar ke Alamat' : 'Ambil di Kebun'}
                        </span>
                        {syncedMeta?.pickupSchedule && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#E6E1D6] bg-white px-2.5 py-1 text-xs font-medium text-[#5A655D] tabular-nums">
                            <Clock className="h-3 w-3 text-[#1E4D2B]" />
                            Rencana Ambil:{' '}
                            {new Date(syncedMeta.pickupSchedule).toLocaleString(
                              'id-ID',
                              {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              },
                            )}
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs text-[#5A655D] tabular-nums">
                        <Clock className="h-3.5 w-3.5" />
                        {new Date(order.createdAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </span>
                    </div>

                    {isDelivery && (
                      <div className="mt-3 rounded-xl border border-[#1E4D2B]/15 bg-[#EBF2EC] p-3.5 text-xs text-[#1E4D2B]">
                        <p className="font-bold">Alamat Tujuan</p>
                        <p className="mt-1 text-[#18221B]">{deliveryInfo.address || 'Alamat pengantaran tidak tersedia.'}</p>
                        {deliveryInfo.landmark && <p className="mt-1">Patokan: <strong>{deliveryInfo.landmark}</strong></p>}
                        {deliveryMapsUrl && <a href={deliveryMapsUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-bold underline">Lihat Titik Alamat di Maps <Navigation className="h-3 w-3" /></a>}
                      </div>
                    )}

                    {isDelivery && state.paymentStatus === 'APPROVED' && (
                      <div className="mt-3">
                        <DeliveryTracker stage={deliveryTracking?.stage || 'PREPARING'} courierInfo={deliveryTracking?.courierInfo} estimatedArrival={deliveryTracking?.estimatedArrival} />
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
                          {firstItemName}
                          {order.items?.length > 1
                            ? ` +${order.items.length - 1} produk lainnya`
                            : ''}
                        </h2>
                        <p className="mt-0.5 font-mono text-xs text-[#5A655D] tabular-nums">
                          ID Pesanan: #{order.id}
                        </p>
                      </div>
                      <p className="font-display text-lg font-extrabold tracking-tight text-[#1E4D2B] tabular-nums">
                        {formatRupiah(order.totalAmount)}
                      </p>
                    </div>

                    <ul className="mt-3 space-y-1.5 rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/70 px-4 py-3 text-xs sm:text-sm">
                      {(order.items || []).map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-3"
                        >
                          <span className="font-medium text-[#18221B]">
                            {item.product?.name || 'Produk'}{' '}
                            <span className="text-[#5A655D] tabular-nums">
                              × {item.quantity} kg (
                              {formatRupiah(item.price || item.product?.price)})
                            </span>
                          </span>
                          <span className="shrink-0 font-bold text-[#18221B] tabular-nums">
                            {formatRupiah(item.subtotal)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {needsPaymentUpload && (
                      <div
                        className={`mt-4 flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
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
                                  Segera transfer ke Rekening Escrow TANAMIN dan
                                  unggah bukti transfer agar pesanan diproses.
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
                      <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-[#1E4D2B]/25 bg-[#EBF2EC] p-4 sm:flex-row sm:items-center">
                        <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#1E4D2B]">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                          <div>
                            <p className="font-bold">
                              {state.orderStatus ===
                              ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI
                                ? 'Petani menandai hasil panen telah diambil di kebun'
                                : 'Hasil panen sudah siap diambil di kebun petani'}
                            </p>
                            <p className="mt-0.5 text-[#18221B]/80">
                              Jika hasil panen sudah Anda terima dengan baik di
                              kebun, tekan tombol konfirmasi di bawah agar dana
                              escrow dapat diteruskan ke petani.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {savedReview && (
                      <div className="mt-4 rounded-xl border border-[#E6E1D6] bg-[#EBF2EC] p-3.5">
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
                                className={`h-4 w-4 ${starNum <= savedReview.rating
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
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedOrderId(isExpanded ? null : order.id)
                        }
                        className="rounded-full border border-[#E6E1D6] bg-white px-4 py-2 text-xs font-bold text-[#18221B] transition-colors hover:border-[#1E4D2B] hover:text-[#1E4D2B]"
                      >
                        {isExpanded ? 'Tutup Detail Status' : 'Lihat Detail Status'}
                      </button>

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
                          {isDelivery ? 'Chat Petani / Minta Live Location WA' : 'Chat Petani via WhatsApp'}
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

                      {canConfirmReceived && (
                        <button
                          type="button"
                          onClick={() => handleOpenConfirmModal(order)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#163A20]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Konfirmasi Pesanan Diterima
                        </button>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="mt-4 rounded-xl border border-[#E6E1D6] bg-[#F7F4EE] p-4 text-xs text-[#5A655D]">
                        <p className="font-bold text-[#18221B] tabular-nums">
                          Status Alur Escrow Pesanan #{order.id}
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
                              {state.farmerStepLabel}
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
                    )}
                  </div>
                </div>
              </article>
            );
          })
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
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Penyelesaian Pesanan
                </span>
                <h2
                  id="confirm-received-modal-title"
                  className="font-display mt-2 text-xl font-extrabold tracking-tight text-[#18221B] sm:text-2xl"
                >
                  Konfirmasi Pesanan Diterima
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
                  <CheckCircle2 className="h-4 w-4" />
                  Selesaikan Pesanan &amp; Kirim Ulasan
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
