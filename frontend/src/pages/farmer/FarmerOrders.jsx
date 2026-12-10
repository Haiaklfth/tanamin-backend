import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Package,
  PackageCheck,
  Search,
  ShieldCheck,
  Sprout,
  Truck,
  X,
} from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import FarmerDeliveryControls, {
  DeliveryStatusPill,
} from '../../components/FarmerDeliveryControls';
import { formatPickupSchedule, formatRupiah } from '../../utils/productHelpers';
import { loadFarmerProfile } from '../../utils/farmerHelpers';
import {
  LOCATION_UPDATED_EVENT,
  SYNCED_ORDERS_KEY,
} from '../../utils/locationSync';
import {
  DELIVERY_TRACKING_UPDATED_EVENT,
  ORDER_STATUS,
  ORDER_SYNC_UPDATED_EVENT,
  advanceFarmerOrderStatus,
  getFarmerVerifiedOrders,
  parseOrderShipping,
} from '../../utils/orderSync';
import {
  WA_TEMPLATE_TYPES,
  buildWhatsAppUrl,
  getCustomerPhone,
} from '../../utils/whatsappSync';

const INITIAL_VISIBLE_ORDERS = 5;

const ORDER_TABS = [
  { key: 'ALL', label: 'Semua' },
  { key: ORDER_STATUS.PERLU_DIPROSES, label: 'Perlu Diproses' },
  { key: ORDER_STATUS.SIAP_DIAMBIL, label: 'Siap Diambil' },
  { key: ORDER_STATUS.COMPLETED, label: 'Selesai' },
];

const STATUS_META = {
  [ORDER_STATUS.PERLU_DIPROSES]: {
    label: 'Perlu Diproses',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
    nextLabel: 'Proses & Siapkan Panen',
    toastMessage: (id) =>
      `Pesanan #${id} telah diproses dan berstatus "Siap Diambil".`,
  },
  [ORDER_STATUS.SIAP_DIAMBIL]: {
    label: 'Siap Diambil',
    badgeClass: 'bg-[#EBF2EC] text-[#1E4D2B] border border-[#1E4D2B]/25',
    nextLabel: 'Konfirmasi Panen Sudah Diambil Pembeli',
    toastMessage: (id) =>
      `Pesanan #${id} ditandai telah diambil pembeli di kebun. Menunggu konfirmasi penerimaan dari Pembeli.`,
  },
  [ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI]: {
    label: 'Menunggu Konfirmasi Pembeli',
    badgeClass: 'bg-[#F7F4EE] text-[#1E4D2B] border border-[#1E4D2B]/30',
    nextLabel: null,
    waitingBuyer: true,
  },
  [ORDER_STATUS.COMPLETED]: {
    label: 'Selesai',
    badgeClass: 'bg-[#1E4D2B] text-white border border-[#1E4D2B]',
    nextLabel: null,
    waitingBuyer: false,
  },
};

function formatShortOrderCode(orderId) {
  const str = String(orderId || '').trim();
  if (!str) return '#-';
  return str.length > 6 ? `#...${str.slice(-6)}` : `#${str}`;
}

function formatOrderDate(dateValue) {
  if (!dateValue) return '';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function formatCommoditySummary(order, isPreOrder) {
  const unit = isPreOrder ? 'slot' : 'kg';
  if (Array.isArray(order.items) && order.items.length > 0) {
    return order.items
      .map(
        (item) =>
          `${item.name || item.product?.name || 'Komoditas'} • ${item.quantity || 1} ${unit}`,
      )
      .join(', ');
  }
  if (order.productName) {
    return `${order.productName} • ${order.quantity || 1} ${unit}`;
  }
  return order.productSummary || 'Pesanan Hasil Tani';
}

export default function FarmerOrders() {
  const { user } = useAuth();
  const listTopRef = useRef(null);

  const [orders, setOrders] = useState(() =>
    getFarmerVerifiedOrders(user, loadFarmerProfile(user)),
  );
  const [productTypeById, setProductTypeById] = useState({});
  const [activeTab, setActiveTab] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_ORDERS);
  const [toast, setToast] = useState(null);

  const syncOrders = useCallback(() => {
    if (!user?.id) {
      setOrders([]);
      return;
    }
    const profile = loadFarmerProfile(user);
    setOrders(getFarmerVerifiedOrders(user, profile));
  }, [user?.id, user?.email]);

  useEffect(() => {
    syncOrders();
  }, [syncOrders]);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_ORDERS);
  }, [activeTab, searchQuery]);

  useEffect(() => {
    let active = true;
    api
      .get('/products')
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        const map = {};
        list.forEach((product) => {
          if (product?.id && product?.type) {
            map[String(product.id)] = product.type;
          }
        });
        setProductTypeById(map);
      })
      .catch(() => {
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    const onStorage = (event) => {
      if (!event.key || event.key === SYNCED_ORDERS_KEY) {
        syncOrders();
      }
    };
    window.addEventListener(ORDER_SYNC_UPDATED_EVENT, syncOrders);
    window.addEventListener(DELIVERY_TRACKING_UPDATED_EVENT, syncOrders);
    window.addEventListener(LOCATION_UPDATED_EVENT, syncOrders);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ORDER_SYNC_UPDATED_EVENT, syncOrders);
      window.removeEventListener(DELIVERY_TRACKING_UPDATED_EVENT, syncOrders);
      window.removeEventListener(LOCATION_UPDATED_EVENT, syncOrders);
      window.removeEventListener('storage', onStorage);
    };
  }, [syncOrders]);

  const showToast = useCallback((message) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const counts = useMemo(() => {
    const map = {
      ALL: orders.length,
      [ORDER_STATUS.PERLU_DIPROSES]: 0,
      [ORDER_STATUS.SIAP_DIAMBIL]: 0,
      [ORDER_STATUS.COMPLETED]: 0,
    };

    orders.forEach((order) => {
      if (order.orderStatus === ORDER_STATUS.PERLU_DIPROSES) {
        map[ORDER_STATUS.PERLU_DIPROSES] += 1;
      } else if (
        order.orderStatus === ORDER_STATUS.SIAP_DIAMBIL ||
        order.orderStatus === ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI
      ) {
        map[ORDER_STATUS.SIAP_DIAMBIL] += 1;
      } else if (order.orderStatus === ORDER_STATUS.COMPLETED) {
        map[ORDER_STATUS.COMPLETED] += 1;
      }
    });

    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesTab =
        activeTab === 'ALL' ||
        (activeTab === ORDER_STATUS.SIAP_DIAMBIL
          ? order.orderStatus === ORDER_STATUS.SIAP_DIAMBIL ||
            order.orderStatus === ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI
          : order.orderStatus === activeTab);

      const matchesQuery =
        !query ||
        String(order.id).toLowerCase().includes(query) ||
        order.customerName?.toLowerCase().includes(query) ||
        order.productSummary?.toLowerCase().includes(query);

      return matchesTab && matchesQuery;
    });
  }, [orders, activeTab, searchQuery]);

  const displayedOrders = useMemo(
    () => filteredOrders.slice(0, visibleCount),
    [filteredOrders, visibleCount],
  );
  const remainingCount = Math.max(0, filteredOrders.length - visibleCount);

  const isOrderPreOrder = useCallback(
    (order) => {
      if (order?.itemType === 'PRE_ORDER') return true;
      if (order?.itemType === 'READY_STOCK') return false;
      if (order?.productId && productTypeById[String(order.productId)]) {
        return productTypeById[String(order.productId)] === 'PRE_ORDER';
      }
      if (Array.isArray(order?.items)) {
        return order.items.some((item) => {
          const pid = item?.productId || item?.product?.id;
          return pid && productTypeById[String(pid)] === 'PRE_ORDER';
        });
      }
      return false;
    },
    [productTypeById],
  );

  const handleAdvanceStatus = (order) => {
    if (isOrderPreOrder(order)) return;

    const meta = STATUS_META[order.orderStatus];
    if (!meta?.nextLabel) return;

    const profile = loadFarmerProfile(user);
    const updated = advanceFarmerOrderStatus(order.id, user, profile);
    if (!updated) return;

    syncOrders();
    if (meta.toastMessage) {
      showToast(meta.toastMessage(order.id));
    }
  };

  const farmerProfile = loadFarmerProfile(user);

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

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#18221B] sm:text-3xl">
            Pesanan Masuk
          </h1>
          <p className="mt-1 text-sm text-[#5A655D]">
            Kelola pesanan <strong>Stok Tersedia</strong> secara langsung di
            sini, dan pantau tahapan <strong>Titip Tanam</strong> melalui
            halaman Update Progres Tanam.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-3.5 py-1.5 text-xs font-bold text-[#1E4D2B]">
          <ShieldCheck className="h-4 w-4" />
          Escrow Terverifikasi Admin
        </span>
      </div>

      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Filter status pesanan masuk"
        >
          {ORDER_TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
                  active
                    ? 'bg-[#1E4D2B] text-white shadow-xs'
                    : 'border border-[#E6E1D6] bg-white text-[#5A655D] hover:bg-[#EBF2EC] hover:text-[#1E4D2B]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-[#F7F4EE] text-[#18221B]'
                  }`}
                >
                  {counts[tab.key]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A655D]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode pesanan atau pembeli..."
            className="w-full rounded-xl border border-[#E6E1D6] bg-white py-2.5 pr-9 pl-10 text-sm text-[#18221B] placeholder:text-[#5A655D]/70 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-[#5A655D] hover:bg-[#F7F4EE]"
              aria-label="Hapus pencarian"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div ref={listTopRef} className="mt-6 scroll-mt-24">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
            Daftar Pesanan dan Titip Tanam {user?.name}
          </h2>
          <span className="text-xs font-semibold text-[#5A655D] tabular-nums">
            Menampilkan {displayedOrders.length} dari {filteredOrders.length}{' '}
            pesanan
          </span>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#E6E1D6] bg-white px-6 py-14 text-center shadow-xs">
            <div className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
              <ClipboardList className="h-6 w-6" />
            </div>
            <h3 className="font-display mt-4 text-lg font-extrabold tracking-tight text-[#18221B]">
              {orders.length === 0
                ? 'Belum Ada Pesanan Masuk Terverifikasi'
                : 'Tidak Ada Pesanan pada Filter Ini'}
            </h3>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#5A655D]">
              {orders.length === 0
                ? 'Pesanan dari pembeli baru akan muncul otomatis di sini setelah bukti pembayaran disetujui oleh Admin TANAMIN.'
                : 'Ubah tab status atau kata kunci pencarian untuk melihat pesanan lainnya.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {orders.length === 0 ? (
                <Link
                  to="/farmer/products"
                  className="inline-flex items-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#163A20]"
                >
                  <Package className="h-4 w-4" />
                  Kelola Produk Saya
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('ALL');
                    setSearchQuery('');
                  }}
                  className="rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#163A20]"
                >
                  Tampilkan Semua Pesanan
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {displayedOrders.map((order) => {
              const shippingInfo = parseOrderShipping(order.shippingAddress);
              const isDelivery =
                order.deliveryMethod === 'DELIVERY' ||
                shippingInfo.method === 'DELIVERY';
              const destinationMapUrl =
                shippingInfo.mapsUrl ||
                (shippingInfo.latitude && shippingInfo.longitude
                  ? `https://www.google.com/maps?q=${shippingInfo.latitude},${shippingInfo.longitude}`
                  : '');
              const statusMeta =
                STATUS_META[order.orderStatus] ||
                STATUS_META[ORDER_STATUS.PERLU_DIPROSES];
              const isPreOrder = isOrderPreOrder(order);
              const isCompleted =
                order.orderStatus === ORDER_STATUS.COMPLETED ||
                order.status === ORDER_STATUS.COMPLETED;

              const shortCode = formatShortOrderCode(order.id);
              const orderDateText = formatOrderDate(
                order.createdAt || order.adminVerifiedAt || order.updatedAt,
              );
              const commodityDisplay = formatCommoditySummary(
                order,
                isPreOrder,
              );

              const customerPhone = getCustomerPhone({
                customerId: order.customerId,
                order,
              });
              const waHref = buildWhatsAppUrl({
                phone: customerPhone,
                type: isDelivery
                  ? WA_TEMPLATE_TYPES.FARMER_DELIVERY_UPDATE
                  : WA_TEMPLATE_TYPES.FARMER_TO_CUSTOMER,
                payload: {
                  buyerName: order.customerName || 'Pembeli',
                  farmerName:
                    farmerProfile?.name || user?.name || 'Mitra Petani',
                  farmName:
                    farmerProfile?.farmName ||
                    `Kebun ${farmerProfile?.name || user?.name || 'Mitra'}`,
                  orderId: order.id,
                  productName: order.productName || order.productSummary,
                  quantity: order.quantity || 1,
                  productType: isPreOrder ? 'PRE_ORDER' : 'READY_STOCK',
                  unit: isPreOrder ? 'slot' : 'kg',
                },
              });

              const progressTargetUrl = order.productId
                ? `/farmer/progress?productId=${encodeURIComponent(order.productId)}`
                : '/farmer/progress';

              return (
                <article
                  key={order.id}
                  className={`rounded-2xl border p-5 transition-all ${
                    isCompleted
                      ? 'border-[#E6E1D6] bg-[#FCFBF8]'
                      : 'border-[#1E4D2B]/30 border-l-4 border-l-[#1E4D2B] bg-white shadow-xs'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold sm:text-sm ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.waitingBuyer ? (
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                        ) : isCompleted ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : null}
                        {statusMeta.label}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                          isPreOrder
                            ? 'border border-[#1E4D2B]/20 bg-[#EBF2EC] text-[#1E4D2B]'
                            : 'border border-[#E6E1D6] bg-[#F7F4EE] text-[#5A655D]'
                        }`}
                      >
                        {isPreOrder ? (
                          <>
                            <Sprout className="h-3.5 w-3.5 shrink-0" />
                            Titip Tanam
                          </>
                        ) : (
                          <>
                            <PackageCheck className="h-3.5 w-3.5 shrink-0" />
                            Stok Tersedia
                          </>
                        )}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                          isDelivery
                            ? 'border border-[#1E4D2B]/20 bg-white text-[#1E4D2B]'
                            : 'border border-[#E6E1D6] bg-white text-[#5A655D]'
                        }`}
                      >
                        {isDelivery ? (
                          <>
                            <Truck className="h-3.5 w-3.5 shrink-0" />
                            Diantar ke Alamat
                          </>
                        ) : (
                          <>
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" />
                            Ambil di Kebun
                          </>
                        )}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A655D] tabular-nums">
                      <span
                        title={`ID Lengkap: #${order.id}`}
                        className="rounded-lg border border-[#E6E1D6] bg-[#F7F4EE] px-2.5 py-1 font-mono font-bold text-[#18221B]"
                      >
                        {shortCode}
                      </span>
                      {orderDateText && (
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Calendar className="h-3.5 w-3.5 text-[#1E4D2B]" />
                          {orderDateText}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
                    <div className="min-w-0 space-y-2.5 md:col-span-7">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wide text-[#5A655D]">
                          Pembeli
                        </p>
                        <h3 className="font-display mt-0.5 text-base font-bold tracking-tight text-[#1B2A1E] sm:text-lg">
                          {order.customerName}
                        </h3>
                      </div>

                      {isDelivery ? (
                        <div className="space-y-2">
                          {shippingInfo.address && (
                            <p className="text-sm leading-relaxed text-[#5A655D]">
                              {shippingInfo.address}
                            </p>
                          )}
                          {shippingInfo.landmark && (
                            <p className="text-xs text-[#5A655D]">
                              <strong className="text-[#18221B]">
                                Patokan:
                              </strong>{' '}
                              {shippingInfo.landmark}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            {order.paymentStatus === 'APPROVED' && (
                              <DeliveryStatusPill
                                orderId={order.id}
                                isCompleted={isCompleted}
                              />
                            )}
                            {destinationMapUrl && (
                              <a
                                href={destinationMapUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E4D2B]/25 bg-white px-3 py-1 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                              >
                                <MapPin className="h-3.5 w-3.5 shrink-0" />
                                <span>Buka Peta Alamat</span>
                                <ExternalLink className="h-3 w-3 shrink-0" />
                              </a>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <p className="inline-flex items-center gap-1.5 text-sm text-[#5A655D]">
                            <MapPin className="h-4 w-4 shrink-0 text-[#1E4D2B]" />
                            <span>Pembeli mengambil langsung ke kebun</span>
                          </p>
                          {order.pickupSchedule && (
                            <div>
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-3 py-1 text-xs font-semibold text-[#18221B] tabular-nums">
                                <Calendar className="h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" />
                                Jadwal Ambil:{' '}
                                {formatPickupSchedule(order.pickupSchedule)}
                              </span>
                            </div>
                          )}
                          <FarmerDeliveryControls
                            orderId={order.id}
                            orderCode={shortCode}
                            buyerName={order.customerName}
                            isCompleted={isCompleted}
                            buttonLabel="Update Jadwal / Laporan"
                            onSaved={showToast}
                          />
                        </div>
                      )}
                    </div>

                    <div className="md:col-span-5">
                      <div className="flex h-full flex-col justify-between gap-3 rounded-xl border border-[#E6E1D6]/80 bg-[#F7F4EE] p-3.5 sm:p-4">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wide text-[#5A655D]">
                            Komoditas Dipesan
                          </p>
                          <p className="mt-1 text-sm font-bold leading-snug text-[#18221B] sm:text-base">
                            {commodityDisplay}
                          </p>
                        </div>

                        <div className="flex items-baseline justify-between gap-2 border-t border-[#E6E1D6] pt-2.5">
                          <span className="text-xs font-semibold text-[#5A655D]">
                            Total Bayar
                          </span>
                          <span className="font-display text-lg font-extrabold tracking-tight text-[#1E4D2B] tabular-nums sm:text-xl">
                            {formatRupiah(order.totalAmount)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#ECE7DC] pt-3.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {waHref ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#1E4D2B]/25 bg-white px-4 py-2 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                        >
                          <MessageCircle className="h-4 w-4 shrink-0" />
                          <span>Chat WhatsApp</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="inline-flex cursor-not-allowed items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-4 py-2 text-xs font-semibold text-[#5A655D]"
                        >
                          <MessageCircle className="h-4 w-4 shrink-0 opacity-60" />
                          <span>WA Belum Tersedia</span>
                        </button>
                      )}

                      {isDelivery &&
                        order.paymentStatus === 'APPROVED' &&
                        !isCompleted && (
                          <FarmerDeliveryControls
                            orderId={order.id}
                            orderCode={shortCode}
                            buyerName={order.customerName}
                            address={shippingInfo.address}
                            landmark={shippingInfo.landmark}
                            mapsUrl={destinationMapUrl}
                            isCompleted={isCompleted}
                            triggerOnly
                            buttonLabel="Update Pengantaran"
                            buttonClassName="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#1E4D2B]/25 bg-[#EBF2EC] px-4 py-2 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#DDE9DF]"
                            onSaved={(message) => {
                              syncOrders();
                              showToast(message);
                            }}
                          />
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-4 py-2 text-xs font-bold text-[#1E4D2B]">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>Pesanan Tuntas</span>
                        </span>
                      ) : isPreOrder ? (
                        <Link
                          to={progressTargetUrl}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#1E4D2B] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20]"
                        >
                          <Sprout className="h-4 w-4 shrink-0" />
                          <span>Kelola Progres Tanam</span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                        </Link>
                      ) : statusMeta.nextLabel ? (
                        <button
                          type="button"
                          onClick={() => handleAdvanceStatus(order)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2 text-center text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20]"
                        >
                          <PackageCheck className="h-4 w-4 shrink-0" />
                          <span>{statusMeta.nextLabel}</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-4 py-2 text-xs font-semibold text-[#5A655D]">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" />
                          <span>Menunggu Konfirmasi Pembeli</span>
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}

            {filteredOrders.length > INITIAL_VISIBLE_ORDERS && (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#E6E1D6] bg-white px-5 py-4 text-center shadow-2xs">
                <p className="text-xs font-semibold text-[#5A655D] tabular-nums">
                  Menampilkan {displayedOrders.length} dari{' '}
                  {filteredOrders.length} pesanan
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {remainingCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCount((prev) => prev + INITIAL_VISIBLE_ORDERS)
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-5 py-2.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20] sm:text-sm"
                    >
                      <span>
                        Lihat Pesanan Lainnya ({remainingCount} tersisa)
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0" />
                    </button>
                  )}

                  {remainingCount > INITIAL_VISIBLE_ORDERS && (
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
                        listTopRef.current?.scrollIntoView({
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
        )}
      </div>
    </div>
  );
}
