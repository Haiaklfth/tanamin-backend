import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  MessageCircle,
  Package,
  PackageCheck,
  Search,
  ShieldCheck,
  Sprout,
  X,
} from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import FarmerDeliveryControls from '../../components/FarmerDeliveryControls';
import { formatPickupSchedule, formatRupiah } from '../../utils/productHelpers';
import { loadFarmerProfile } from '../../utils/farmerHelpers';
import {
  LOCATION_UPDATED_EVENT,
  SYNCED_ORDERS_KEY,
} from '../../utils/locationSync';
import {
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

export default function FarmerOrders() {
  const { user } = useAuth();

  const [orders, setOrders] = useState(() =>
    getFarmerVerifiedOrders(user, loadFarmerProfile(user)),
  );
  const [productTypeById, setProductTypeById] = useState({});
  const [activeTab, setActiveTab] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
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
    window.addEventListener(LOCATION_UPDATED_EVENT, syncOrders);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ORDER_SYNC_UPDATED_EVENT, syncOrders);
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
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
            sini, dan kelola tahapan panen <strong>Titip Tanam</strong> melalui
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
            className="w-full rounded-xl border border-[#E6E1D6] bg-white py-2 pr-9 pl-10 text-sm text-[#18221B] placeholder:text-[#5A655D]/70 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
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

      <div className="mt-6 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E1D6] pb-4">
          <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
            Daftar Pesanan dan Titip Tanam {user?.name}
          </h2>
          <span className="text-xs font-semibold text-[#5A655D] tabular-nums">
            {filteredOrders.length} pesanan ditampilkan
          </span>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="px-4 py-14 text-center">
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
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E6E1D6] text-xs uppercase text-[#5A655D]">
                <tr>
                  <th className="py-3 pr-4">Kode Pesanan</th>
                  <th className="py-3 pr-4">Pembeli</th>
                  <th className="py-3 pr-4">Pesanan</th>
                  <th className="py-3 pr-4">Total Bayar</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E1D6]/70">
                {filteredOrders.map((order) => {
                  const shippingInfo = parseOrderShipping(order.shippingAddress);
                  const isDelivery = order.deliveryMethod === 'DELIVERY' || shippingInfo.method === 'DELIVERY';
                  const destinationMapUrl = shippingInfo.mapsUrl || (shippingInfo.latitude && shippingInfo.longitude ? `https://www.google.com/maps?q=${shippingInfo.latitude},${shippingInfo.longitude}` : '');
                  const statusMeta =
                    STATUS_META[order.orderStatus] ||
                    STATUS_META[ORDER_STATUS.PERLU_DIPROSES];
                  const isPreOrder = isOrderPreOrder(order);
                  const isCompleted =
                    order.orderStatus === ORDER_STATUS.COMPLETED;

                  const farmerProfile = loadFarmerProfile(user);
                  const customerPhone = getCustomerPhone({
                    customerId: order.customerId,
                    order,
                  });
                  const waHref = buildWhatsAppUrl({
                    phone: customerPhone,
                    type: isDelivery ? WA_TEMPLATE_TYPES.FARMER_DELIVERY_UPDATE : WA_TEMPLATE_TYPES.FARMER_TO_CUSTOMER,
                    payload: {
                      buyerName: order.customerName || 'Pembeli',
                      farmerName: farmerProfile?.name || user?.name || 'Mitra Petani',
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
                    <tr key={order.id}>
                      <td className="py-3.5 pr-4 font-mono text-xs font-bold text-[#18221B] tabular-nums">
                        #{order.id}
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-[#18221B]">
                          {order.customerName}
                        </p>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#1E4D2B]">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {isDelivery ? 'Diantar ke Alamat' : 'Ambil di Kebun (Self-Pickup)'}
                        </p>
                        {isDelivery && shippingInfo.address && (
                          <div className="mt-1 max-w-xs text-[11px] text-[#5A655D]">
                            <p>{shippingInfo.address}</p>
                            {shippingInfo.landmark && <p>Patokan: {shippingInfo.landmark}</p>}
                            {destinationMapUrl && <a href={destinationMapUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex font-bold text-[#1E4D2B] underline">Buka Pin Alamat Pembeli (Maps)</a>}
                          </div>
                        )}
                        {isDelivery && order.paymentStatus === 'APPROVED' && <FarmerDeliveryControls orderId={order.id} onSaved={(message) => { syncOrders(); showToast(message); }} />}
                        {order.pickupSchedule && (
                          <p className="mt-1 inline-flex items-center gap-1 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-2 py-0.5 text-[11px] font-semibold text-[#18221B] tabular-nums">
                            <Calendar className="h-3 w-3 shrink-0 text-[#1E4D2B]" />
                            Tiba: {formatPickupSchedule(order.pickupSchedule)}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-medium text-[#18221B]">
                          {order.productSummary}
                        </p>
                        <span
                          className={`mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            isPreOrder
                              ? 'border border-[#1E4D2B]/20 bg-[#EBF2EC] text-[#1E4D2B]'
                              : 'border border-[#E6E1D6] bg-[#F7F4EE] text-[#5A655D]'
                          }`}
                        >
                          {isPreOrder ? (
                            <>
                              <Sprout className="h-3 w-3" />
                              Titip Tanam
                            </>
                          ) : (
                            <>
                              <PackageCheck className="h-3 w-3" />
                              Stok Tersedia
                            </>
                          )}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 font-bold text-[#1E4D2B] tabular-nums">
                        {formatRupiah(order.totalAmount)}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.waitingBuyer && (
                            <Clock className="h-3 w-3 shrink-0" />
                          )}
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {isCompleted ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1E4D2B]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Tuntas
                            </span>
                          ) : isPreOrder ? (
                            <Link
                              to={progressTargetUrl}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#1E4D2B]/25 bg-[#EBF2EC] px-3.5 py-1.5 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#1E4D2B] hover:text-white"
                            >
                              <span>Kelola di Progres Tanam</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          ) : statusMeta.nextLabel ? (
                            <button
                              type="button"
                              onClick={() => handleAdvanceStatus(order)}
                              className="rounded-full bg-[#1E4D2B] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#163A20]"
                            >
                              {statusMeta.nextLabel}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-3 py-1 text-[11px] font-semibold text-[#5A655D]">
                              <Clock className="h-3 w-3 text-[#1E4D2B]" />
                              Menunggu Konfirmasi Pembeli
                            </span>
                          )}
                          {waHref ? (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#EBF2EC] text-[#1E4D2B] transition-colors hover:bg-[#1E4D2B] hover:text-white"
                              aria-label={`Hubungi ${order.customerName} via WhatsApp`}
                              title={`Chat WhatsApp ${order.customerName}`}
                            >
                              <MessageCircle className="h-4 w-4" />
                            </a>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="inline-flex h-8 w-8 cursor-not-allowed items-center justify-center rounded-full border border-[#E6E1D6] bg-[#F7F4EE] text-[#5A655D]/50"
                              title="Nomor WhatsApp pembeli belum tersedia"
                              aria-label="Nomor WhatsApp pembeli belum tersedia"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
