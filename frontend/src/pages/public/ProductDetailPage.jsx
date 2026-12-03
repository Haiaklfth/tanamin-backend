import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  MapPin,
  MessageCircle,
  MessageSquare,
  Minus,
  PackageCheck,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sprout,
  Star,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import ProductCard from '../../components/ProductCard';
import ProductCommentsSection from '../../components/ProductCommentsSection';
import ProductCommentsModal from '../../components/ProductCommentsModal';
import FarmMapCard from '../../components/FarmMapCard';
import {
  CHECKOUT_STORAGE_KEY,
  REVIEWS_STORAGE_KEY,
  formatHarvestDate,
  formatRupiah,
  getCommodityImage,
  getProductTypeMeta,
} from '../../utils/productHelpers';
import {
  FARMER_CONTACTS_STORAGE_KEY,
  WA_TEMPLATE_TYPES,
  WHATSAPP_CONTACTS_UPDATED_EVENT,
  buildWhatsAppUrl,
  getFarmerPhone,
} from '../../utils/whatsappSync';
import {
  COMMENTS_UPDATED_EVENT,
  PRODUCT_COMMENTS_STORAGE_KEY,
  formatFullCommentDate,
  getCommentCountByProduct,
  getReviewsByProduct,
} from '../../utils/commentSync';
import {
  GLOBAL_PRODUCT_MEDIA_KEY,
  MEDIA_UPDATED_EVENT,
  getProductPhoto,
} from '../../utils/mediaSync';
import {
  GLOBAL_FARM_LOCATIONS_KEY,
  GLOBAL_PRODUCT_FARMERS_KEY,
  LOCATION_UPDATED_EVENT,
  getFarmLocation,
} from '../../utils/locationSync';

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();

  const [product, setProduct] = useState(null);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [quantity, setQuantity] = useState(1);
  const [orderError, setOrderError] = useState('');
  const [activeFeedbackTab, setActiveFeedbackTab] = useState('comments');
  const [commentCount, setCommentCount] = useState(0);
  const [reviewStats, setReviewStats] = useState({
    reviews: [],
    count: 0,
    averageRating: 0,
  });
  const [quickCommentProduct, setQuickCommentProduct] = useState(null);
  const [syncTick, setSyncTick] = useState(0);

  const fetchProductDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    setOrderError('');
    setQuantity(1);

    try {
      const [detailRes, listRes] = await Promise.all([
        api.get(`/products/${id}`),
        api.get('/products').catch(() => ({ data: { data: [] } })),
      ]);

      const fetchedProduct = detailRes.data?.data;
      setProduct(fetchedProduct || null);

      const allItems = Array.isArray(listRes.data?.data)
        ? listRes.data.data
        : [];
      setRelatedProducts(
        allItems.filter((item) => item.id !== id).slice(0, 3),
      );
    } catch (err) {
      setError(getApiErrorMessage(err, 'Detail produk tidak ditemukan.'));
      setProduct(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchProductDetail();
  }, [fetchProductDetail]);

  const syncFeedbackCounts = useCallback(() => {
    if (!product?.id) {
      setCommentCount(0);
      setReviewStats({ reviews: [], count: 0, averageRating: 0 });
      return;
    }
    setCommentCount(getCommentCountByProduct(product.id));
    setReviewStats(getReviewsByProduct(product));
  }, [product]);

  useEffect(() => {
    syncFeedbackCounts();
  }, [syncFeedbackCounts]);

  useEffect(() => {
    const handleSyncEvent = () => {
      syncFeedbackCounts();
      setSyncTick((t) => t + 1);
    };
    const handleStorage = (event) => {
      if (
        !event.key ||
        event.key === PRODUCT_COMMENTS_STORAGE_KEY ||
        event.key === REVIEWS_STORAGE_KEY ||
        event.key === GLOBAL_PRODUCT_MEDIA_KEY ||
        event.key === GLOBAL_FARM_LOCATIONS_KEY ||
        event.key === GLOBAL_PRODUCT_FARMERS_KEY ||
        event.key === FARMER_CONTACTS_STORAGE_KEY
      ) {
        handleSyncEvent();
      }
    };

    window.addEventListener(COMMENTS_UPDATED_EVENT, handleSyncEvent);
    window.addEventListener(MEDIA_UPDATED_EVENT, handleSyncEvent);
    window.addEventListener(LOCATION_UPDATED_EVENT, handleSyncEvent);
    window.addEventListener(WHATSAPP_CONTACTS_UPDATED_EVENT, handleSyncEvent);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(COMMENTS_UPDATED_EVENT, handleSyncEvent);
      window.removeEventListener(MEDIA_UPDATED_EVENT, handleSyncEvent);
      window.removeEventListener(LOCATION_UPDATED_EVENT, handleSyncEvent);
      window.removeEventListener(
        WHATSAPP_CONTACTS_UPDATED_EVENT,
        handleSyncEvent,
      );
      window.removeEventListener('storage', handleStorage);
    };
  }, [syncFeedbackCounts]);

  useEffect(() => {
    if (!loading && product && location.hash === '#diskusi-produk') {
      const target = document.getElementById('diskusi-produk');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [loading, product, location.hash]);

  const handleOrder = () => {
    if (!product) return;

    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } });
      return;
    }

    if (user?.role !== 'CUSTOMER') {
      setOrderError(
        'Pemesanan hanya dapat dilakukan menggunakan akun Pembeli (CUSTOMER).',
      );
      return;
    }

    setOrderError('');
    const resolvedFarm = getFarmLocation({
      farmerProfileId: product.farmerId || product.farmer?.id,
      productId: product.id,
      productName: product.name,
      farmName: product.farmer?.farmName,
      fallbackAddress: product.farmer?.location,
    });
    const checkoutPayload = {
      id: product.id,
      farmerId: product.farmerId || resolvedFarm?.farmerProfileId || null,
      name: product.name,
      type: product.type,
      price: Number(product.price),
      stock: Number(product.stock),
      estimatedHarvest: product.estimatedHarvest || null,
      description: product.description || '',
      imageUrl: product.imageUrl || null,
      farmer: {
        ...(product.farmer || {}),
        id: product.farmerId || resolvedFarm?.farmerProfileId || product.farmer?.id || null,
        farmName: resolvedFarm?.farmName || product.farmer?.farmName || '',
        farmerName: resolvedFarm?.farmerName || product.farmer?.user?.name || '',
        location: resolvedFarm?.address || product.farmer?.location || '',
        whatsapp: resolvedFarm?.whatsapp || product.farmer?.whatsapp || '',
      },
      quantity,
    };

    localStorage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify(checkoutPayload));
    navigate('/checkout');
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="aspect-[4/3] animate-pulse rounded-3xl bg-[#EBF2EC] lg:col-span-6" />
          <div className="space-y-4 rounded-3xl border border-[#E6E1D6] bg-white p-8 shadow-xs lg:col-span-6">
            <div className="h-6 w-32 animate-pulse rounded-full bg-[#EBF2EC]" />
            <div className="h-9 w-3/4 animate-pulse rounded bg-[#EAE5DC]" />
            <div className="h-7 w-44 animate-pulse rounded bg-[#EAE5DC]" />
            <div className="h-24 w-full animate-pulse rounded-xl bg-[#F7F4EE]" />
            <div className="h-12 w-full animate-pulse rounded-full bg-[#EBF2EC]" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-3xl border border-[#E6E1D6] bg-white p-10 shadow-xs">
          <AlertCircle className="mx-auto h-12 w-12 text-amber-600" />
          <h1 className="font-display mt-4 text-2xl font-extrabold tracking-tight text-[#18221B]">
            Produk Tidak Ditemukan
          </h1>
          <p className="mt-2 text-sm text-[#5A655D]">
            {error || 'Produk yang Anda cari mungkin sudah tidak tersedia.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/catalog"
              className="inline-flex items-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#163A20]"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Katalog
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const typeMeta = getProductTypeMeta(product.type);
  const syncedPhoto =
    syncTick >= 0
      ? getProductPhoto({
        productId: product.id,
        productName: product.name,
        imageUrl: product.imageUrl,
      })
      : null;
  const imageSrc =
    syncedPhoto || getCommodityImage(product.name, product.description);
  const farmLocation =
    syncTick >= 0
      ? getFarmLocation({
        farmerProfileId: product.farmerId || product.farmer?.id,
        productId: product.id,
        productName: product.name,
        farmName: product.farmer?.farmName,
        fallbackAddress: product.farmer?.location,
      })
      : null;
  const stockCount = Number(product.stock) || 0;
  const isOutOfStock = stockCount <= 0;
  const subtotal = Number(product.price) * quantity;
  const farmName =
    farmLocation?.farmName ||
    product.farmer?.farmName ||
    farmLocation?.farmerName ||
    'Kebun Mitra TANAMIN';
  const farmerDisplayName =
    farmLocation?.farmerName || product.farmer?.user?.name || '';
  const farmLocationText =
    farmLocation?.address || product.farmer?.location || 'Petani Lokal Indonesia';
  const farmerPhone =
    syncTick >= 0
      ? getFarmerPhone({
          farmerId: farmLocation?.farmerId || product.farmer?.userId || null,
          farmerProfileId: product.farmerId || product.farmer?.id || null,
          productId: product.id,
          productName: product.name,
          farmName,
          farmerName: farmerDisplayName,
          farmerEmail:
            farmLocation?.email || product.farmer?.user?.email || '',
          fallbackPhone:
            product.farmer?.whatsapp ||
            product.farmer?.phone ||
            farmLocation?.whatsapp ||
            '',
        })
      : '';
  const whatsappUrl = buildWhatsAppUrl({
    phone: farmerPhone,
    type: WA_TEMPLATE_TYPES.PRODUCT_INQUIRY,
    payload: {
      farmName,
      farmerName: farmerDisplayName,
      buyerName: user?.name || 'Pembeli',
      productName: product.name,
      productType: product.type,
    },
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <nav
        className="mb-6 flex flex-wrap items-center gap-2 text-xs font-medium text-[#5A655D] sm:text-sm"
        aria-label="Breadcrumb"
      >
        <Link to="/" className="hover:text-[#1E4D2B]">
          Beranda
        </Link>
        <span>/</span>
        <Link to="/catalog" className="hover:text-[#1E4D2B]">
          Katalog
        </Link>
        <span>/</span>
        <span className="truncate font-semibold text-[#1E4D2B]">
          {product.name}
        </span>
      </nav>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-6">
          <div className="relative overflow-hidden rounded-3xl border border-[#E6E1D6] bg-white shadow-xs">
            <img
              src={imageSrc}
              alt={product.name}
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = '/images/sayuran.jpg';
              }}
              className="aspect-[4/3] w-full object-cover"
            />
            <span
              className={`absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold shadow-xs ${typeMeta.badgeClass}`}
            >
              {product.type === 'PRE_ORDER' ? (
                <Sprout className="h-3.5 w-3.5" />
              ) : (
                <PackageCheck className="h-3.5 w-3.5" />
              )}
              {typeMeta.label}
            </span>
          </div>

          <div className="rounded-2xl border border-[#E6E1D6] bg-[#EBF2EC] p-5">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#1E4D2B]" />
              <div>
                <h2 className="font-display text-sm font-bold tracking-tight text-[#18221B]">
                  Transaksi Terlindungi Sistem Escrow TANAMIN
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#5A655D]">
                  {typeMeta.description} Pembayaran Anda diverifikasi secara
                  transparan oleh Admin sebelum dana diteruskan kepada petani
                  mitra.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <h2 className="font-display text-base font-extrabold tracking-tight text-[#18221B]">
              Lokasi Kebun &amp; Titik Pengambilan Panen
            </h2>
            <FarmMapCard
              mode="preview"
              compact
              location={farmLocation}
              title="Lokasi Kebun & Titik Pengambilan Panen"
            />
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${typeMeta.softBadgeClass}`}
              >
                {product.type === 'PRE_ORDER'
                  ? 'Contract Farming · Titip Tanam'
                  : 'Hasil Tani · Ready Stock'}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold tabular-nums ${isOutOfStock
                  ? 'bg-red-50 text-red-700'
                  : 'bg-[#EBF2EC] text-[#1E4D2B]'
                  }`}
              >
                {isOutOfStock ? 'Stok Habis' : `Tersedia ${stockCount} kg`}
              </span>
            </div>

            <h1 className="font-display mt-4 text-2xl font-extrabold tracking-tight text-[#18221B] sm:text-3xl">
              {product.name}
            </h1>

            <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => {
                  setActiveFeedbackTab('reviews');
                  document
                    .getElementById('diskusi-produk')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="inline-flex items-center gap-1 font-semibold text-[#5A655D] transition-colors hover:text-[#1E4D2B] tabular-nums"
              >
                <Star
                  className={`h-3.5 w-3.5 ${reviewStats.count > 0
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-[#5A655D]/45'
                    }`}
                />
                {reviewStats.count > 0
                  ? `${reviewStats.averageRating.toFixed(1)} (${reviewStats.count} Ulasan)`
                  : '0 Ulasan'}
              </button>
              <span className="text-[#E6E1D6]" aria-hidden="true">
                •
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveFeedbackTab('comments');
                  document
                    .getElementById('diskusi-produk')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="inline-flex items-center gap-1.5 font-bold text-[#1E4D2B] hover:underline tabular-nums"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                {commentCount} Komentar &amp; Diskusi
              </button>
            </div>

            <div className="mt-4 flex items-baseline gap-1.5">
              <span className="font-display text-3xl font-extrabold tracking-tight text-[#1E4D2B] tabular-nums">
                {formatRupiah(product.price)}
              </span>
              <span className="text-sm font-medium text-[#5A655D]">/ kg</span>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE] p-3.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1E4D2B]" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5A655D]">
                    Kebun Mitra
                  </p>
                  <p className="text-sm font-bold text-[#18221B]">{farmName}</p>
                  <p className="text-xs text-[#5A655D]">{farmLocationText}</p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE] p-3.5">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#1E4D2B]" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5A655D]">
                    {product.type === 'PRE_ORDER'
                      ? 'Estimasi Panen'
                      : 'Ketersediaan'}
                  </p>
                  <p className="text-sm font-bold text-[#18221B] tabular-nums">
                    {product.estimatedHarvest
                      ? formatHarvestDate(product.estimatedHarvest, 'long')
                      : 'Panen Segar · Siap Diambil di Kebun'}
                  </p>
                  <p className="text-xs text-[#5A655D]">
                    {product.type === 'PRE_ORDER'
                      ? 'Jadwal panen kontrak tanam di kebun'
                      : 'Ambil langsung di kebun dengan panduan Google Maps'}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-[#E6E1D6] pt-5">
              <h2 className="font-display text-sm font-bold tracking-tight text-[#18221B]">
                Deskripsi Komoditas
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#5A655D]">
                {product.description}
              </p>
            </div>

            <div className="mt-6 border-t border-[#E6E1D6] pt-5">
              {!isOutOfStock && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE] p-4">
                  <div>
                    <p className="text-xs font-semibold text-[#5A655D]">
                      Jumlah Pesanan (kg)
                    </p>
                    <div className="mt-2 inline-flex items-center rounded-xl border border-[#E6E1D6] bg-white">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        disabled={quantity <= 1}
                        className="p-2 text-[#18221B] hover:text-[#1E4D2B] disabled:opacity-40"
                        aria-label="Kurangi jumlah"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="min-w-[2.75rem] text-center text-sm font-bold text-[#18221B] tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setQuantity((q) => Math.min(stockCount, q + 1))
                        }
                        disabled={quantity >= stockCount}
                        className="p-2 text-[#18221B] hover:text-[#1E4D2B] disabled:opacity-40"
                        aria-label="Tambah jumlah"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-xs font-semibold text-[#5A655D]">
                      Total Estimasi
                    </p>
                    <p className="font-display mt-1 text-xl font-extrabold tracking-tight text-[#1E4D2B] tabular-nums">
                      {formatRupiah(subtotal)}
                    </p>
                  </div>
                </div>
              )}

              {orderError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{orderError}</span>
                </div>
              )}

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                {isAuthenticated && user?.role !== 'CUSTOMER' ? (
                  <button
                    type="button"
                    disabled
                    className="flex flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-full bg-[#EAE5DC] px-6 py-3 text-sm font-bold text-[#5A655D]"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    Khusus Akun Pembeli
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isOutOfStock}
                    onClick={handleOrder}
                    className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#163A20] disabled:cursor-not-allowed disabled:bg-[#EAE5DC] disabled:text-[#5A655D]"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    {isOutOfStock
                      ? 'Stok Habis'
                      : !isAuthenticated
                        ? 'Masuk untuk Memesan'
                        : typeMeta.ctaLabel}
                  </button>
                )}

                {whatsappUrl ? (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border-2 border-[#1E4D2B] bg-white px-6 py-3 text-sm font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Tanya Petani via WhatsApp
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-6 py-3 text-sm font-semibold text-[#5A655D]"
                  >
                    <MessageCircle className="h-4 w-4 opacity-60" />
                    Nomor WA Petani Belum Tersedia
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <section
        id="diskusi-produk"
        className="mt-12 scroll-mt-24 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs sm:p-8"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-[#E6E1D6] pb-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-xl font-extrabold tracking-tight text-[#18221B] sm:text-2xl">
              Komentar &amp; Diskusi Produk
            </h2>
            <p className="mt-1 text-sm text-[#5A655D]">
              Ajukan pertanyaan langsung kepada petani mitra atau lihat ulasan
              dari pembeli terverifikasi.
            </p>
          </div>

          <div
            className="inline-flex flex-wrap gap-2 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE] p-1.5"
            role="tablist"
            aria-label="Tab diskusi dan ulasan produk"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeFeedbackTab === 'comments'}
              onClick={() => setActiveFeedbackTab('comments')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${activeFeedbackTab === 'comments'
                ? 'bg-[#1E4D2B] text-white shadow-2xs'
                : 'text-[#5A655D] hover:bg-[#EBF2EC] hover:text-[#1E4D2B]'
                }`}
            >
              <MessageSquare className="h-4 w-4" />
              Komentar &amp; Diskusi
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${activeFeedbackTab === 'comments'
                  ? 'bg-white/20 text-white'
                  : 'bg-white text-[#18221B]'
                  }`}
              >
                {commentCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeFeedbackTab === 'reviews'}
              onClick={() => setActiveFeedbackTab('reviews')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${activeFeedbackTab === 'reviews'
                ? 'bg-[#1E4D2B] text-white shadow-2xs'
                : 'text-[#5A655D] hover:bg-[#EBF2EC] hover:text-[#1E4D2B]'
                }`}
            >
              <Star className="h-4 w-4" />
              Ulasan Pembeli Terverifikasi
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${activeFeedbackTab === 'reviews'
                  ? 'bg-white/20 text-white'
                  : 'bg-white text-[#18221B]'
                  }`}
              >
                {reviewStats.count}
              </span>
            </button>
          </div>
        </div>

        <div className="mt-6">
          {activeFeedbackTab === 'comments' ? (
            <ProductCommentsSection product={product} />
          ) : reviewStats.reviews.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/60 px-6 py-12 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
                <Star className="h-5 w-5" />
              </span>
              <h3 className="font-display mt-3 text-base font-bold tracking-tight text-[#18221B]">
                Belum Ada Ulasan Pembeli Terverifikasi
              </h3>
              <p className="mt-1 max-w-md text-sm text-[#5A655D]">
                Ulasan akan muncul setelah pembeli menyelesaikan pesanan untuk
                komoditas ini dan memberikan rating di halaman Pesanan Saya.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6E1D6] bg-[#EBF2EC]/70 p-4">
                <div className="flex items-center gap-3">
                  <span className="font-display text-3xl font-extrabold tracking-tight text-[#1E4D2B] tabular-nums">
                    {reviewStats.averageRating.toFixed(1)}
                  </span>
                  <div>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((starValue) => (
                        <Star
                          key={starValue}
                          className={`h-4 w-4 ${starValue <= Math.round(reviewStats.averageRating)
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-[#E6E1D6]'
                            }`}
                        />
                      ))}
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[#5A655D] tabular-nums">
                      Berdasarkan {reviewStats.count} ulasan pembeli
                      terverifikasi
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {reviewStats.reviews.map((review) => (
                  <article
                    key={review.orderId || review.createdAt}
                    className="rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/55 p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1E4D2B] text-xs font-bold text-white">
                          {(review.reviewerName || 'P')
                            .slice(0, 1)
                            .toUpperCase()}
                        </span>
                        <div>
                          <p className="text-sm font-bold text-[#18221B]">
                            {review.reviewerName || 'Pembeli Terverifikasi'}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((starValue) => (
                              <Star
                                key={starValue}
                                className={`h-3.5 w-3.5 ${starValue <= Number(review.rating || 0)
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-[#E6E1D6]'
                                  }`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs text-[#5A655D] tabular-nums">
                        {formatFullCommentDate(review.createdAt)}
                      </span>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-[#18221B]">
                      {review.comment || 'Pesanan diterima dengan baik.'}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {relatedProducts.length > 0 && (
        <section className="mt-16 border-t border-[#E6E1D6] pt-12">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-extrabold tracking-tight text-[#18221B] sm:text-2xl">
              Komoditas Pilihan Lainnya
            </h2>
            <Link
              to="/catalog"
              className="text-sm font-bold text-[#1E4D2B] hover:text-[#163A20]"
            >
              Lihat Semua →
            </Link>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {relatedProducts.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                onOpenComments={setQuickCommentProduct}
              />
            ))}
          </div>
        </section>
      )}

      <ProductCommentsModal
        product={quickCommentProduct}
        onClose={() => setQuickCommentProduct(null)}
      />
    </div>
  );
}
