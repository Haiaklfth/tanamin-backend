import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Loader2,
  Mail,
  MapPin,
  Package,
  RefreshCw,
  Search,
  Sprout,
  Store,
  UserCheck,
  X,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import PhotoPlaceholder from '../../components/PhotoPlaceholder';
import FarmMapCard from '../../components/FarmMapCard';
import {
  formatHarvestDate,
  formatRupiah,
  getProductTypeMeta,
} from '../../utils/productHelpers';
import {
  appendApprovalHistory,
  formatDateShortId,
  formatDateTimeId,
  loadApprovalHistory,
} from '../../utils/adminHelpers';
import {
  GLOBAL_PRODUCT_MEDIA_KEY,
  MEDIA_UPDATED_EVENT,
  getProductPhoto,
} from '../../utils/mediaSync';
import {
  getFarmLocation,
  linkProductToFarmer,
  saveFarmLocation,
} from '../../utils/locationSync';
import {
  registerFarmerProfileOwner,
  syncProductOwnersFromAdminStock,
} from '../../utils/ownershipSync';

export default function AdminApproval() {
  const [activeTab, setActiveTab] = useState('farmers');
  const [pendingFarmers, setPendingFarmers] = useState([]);
  const [pendingProducts, setPendingProducts] = useState([]);
  const [approvalHistory, setApprovalHistory] = useState(() =>
    loadApprovalHistory(),
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [expandedMapFarmerId, setExpandedMapFarmerId] = useState(null);
  const [mediaTick, setMediaTick] = useState(0);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const bump = () => setMediaTick((t) => t + 1);
    const onStorage = (event) => {
      if (!event.key || event.key === GLOBAL_PRODUCT_MEDIA_KEY) bump();
    };
    window.addEventListener(MEDIA_UPDATED_EVENT, bump);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(MEDIA_UPDATED_EVENT, bump);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const showToast = useCallback((message, tone = 'success') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadPendingQueues = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [farmersRes, productsRes] = await Promise.all([
        api.get('/admin/farmers/pending'),
        api.get('/admin/products/pending'),
      ]);
      const farmersList = Array.isArray(farmersRes.data?.data)
        ? farmersRes.data.data
        : [];
      const productsList = Array.isArray(productsRes.data?.data)
        ? productsRes.data.data
        : [];

      farmersList.forEach((farmer) => {
        saveFarmLocation({
          farmerId: farmer.user?.id || null,
          farmerProfileId: farmer.id,
          email: farmer.user?.email || '',
          farmerName: farmer.user?.name || '',
          farmName: farmer.farmName || '',
          address: farmer.location || '',
        });
        if (farmer.user) {
          registerFarmerProfileOwner(farmer.id, farmer.user, {
            farmName: farmer.farmName || '',
          });
        }
      });

      syncProductOwnersFromAdminStock(productsList);

      productsList.forEach((product) => {
        if (product.farmer) {
          saveFarmLocation({
            farmerProfileId: product.farmer.id || product.farmerId,
            farmName: product.farmer.farmName || '',
            address: product.farmer.location || '',
          });
          linkProductToFarmer({
            productId: product.id,
            productName: product.name,
            farmerProfileId: product.farmer.id || product.farmerId,
            farmName: product.farmer.farmName || '',
            address: product.farmer.location || '',
          });
        }
      });

      setPendingFarmers(farmersList);
      setPendingProducts(productsList);
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'Gagal memuat daftar persetujuan dari server.'),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPendingQueues();
  }, [loadPendingQueues]);

  const handleFarmerDecision = async (farmer, status) => {
    setProcessingId(farmer.id);
    setError('');
    try {
      const response = await api.patch(`/admin/farmers/${farmer.id}/status`, {
        status,
      });

      setPendingFarmers((prev) => prev.filter((item) => item.id !== farmer.id));

      const updatedHistory = appendApprovalHistory({
        entityType: 'FARMER',
        entityLabel: 'Akun Petani',
        targetName: `${farmer.farmName} (${farmer.user?.name || 'Petani'})`,
        decision: status,
        note:
          status === 'APPROVED'
            ? `Pendaftaran mitra dari ${farmer.location} disetujui.`
            : `Pendaftaran mitra dari ${farmer.location} ditolak.`,
      });
      setApprovalHistory(updatedHistory);

      showToast(
        response.data?.message ||
          (status === 'APPROVED'
            ? `Akun petani ${farmer.user?.name || farmer.farmName} berhasil disetujui.`
            : `Pendaftaran petani ${farmer.user?.name || farmer.farmName} telah ditolak.`),
        status === 'APPROVED' ? 'success' : 'neutral',
      );
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'Gagal memperbarui status persetujuan petani.'),
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleProductDecision = async (product, status) => {
    setProcessingId(product.id);
    setError('');
    try {
      const response = await api.patch(`/admin/products/${product.id}/status`, {
        status,
      });

      setPendingProducts((prev) =>
        prev.filter((item) => item.id !== product.id),
      );

      const typeLabel =
        product.type === 'PRE_ORDER' ? 'Titip Tanam' : 'Ready Stock';
      const updatedHistory = appendApprovalHistory({
        entityType: 'PRODUCT',
        entityLabel: 'Produk Tani',
        targetName: `${product.name} (${product.farmer?.farmName || 'Kebun Mitra'})`,
        decision: status,
        note:
          status === 'APPROVED'
            ? `Produk ${typeLabel} (${formatRupiah(product.price)}) tayang di katalog.`
            : `Pengajuan produk ${typeLabel} ditolak kurasi admin.`,
      });
      setApprovalHistory(updatedHistory);

      showToast(
        response.data?.message ||
          (status === 'APPROVED'
            ? `Produk "${product.name}" berhasil disetujui dan tayang di katalog.`
            : `Pengajuan produk "${product.name}" telah ditolak.`),
        status === 'APPROVED' ? 'success' : 'neutral',
      );
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'Gagal memperbarui status kurasi produk.'),
      );
    } finally {
      setProcessingId(null);
    }
  };

  const filteredFarmers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return pendingFarmers;
    return pendingFarmers.filter((farmer) => {
      const haystack = [
        farmer.user?.name,
        farmer.user?.email,
        farmer.farmName,
        farmer.location,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [pendingFarmers, searchQuery]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return pendingProducts;
    return pendingProducts.filter((product) => {
      const haystack = [
        product.name,
        product.description,
        product.type,
        product.farmer?.farmName,
        product.farmer?.location,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [pendingProducts, searchQuery]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {toast && (
        <div
          role="status"
          className={`fixed right-5 bottom-5 z-50 flex max-w-md items-start gap-3 rounded-2xl border px-5 py-4 text-sm shadow-md ${
            toast.tone === 'success'
              ? 'border-[#1E4D2B] bg-[#1E4D2B] text-white'
              : 'border-[#E6E1D6] bg-white text-[#18221B]'
          }`}
        >
          <CheckCircle2
            className={`mt-0.5 h-5 w-5 shrink-0 ${
              toast.tone === 'success' ? 'text-[#EBF2EC]' : 'text-[#1E4D2B]'
            }`}
          />
          <p className="font-medium leading-relaxed">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 rounded-lg p-0.5 opacity-80 hover:opacity-100"
            aria-label="Tutup notifikasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="relative isolate overflow-hidden rounded-3xl border border-[#1E4D2B] bg-[#1E4D2B] p-6 text-white shadow-xs sm:p-8">
        <img
          src="/images/hero-farmer.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-[82%_center] sm:object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#163A20]/95 via-[#1E4D2B]/82 to-[#1E4D2B]/60" />
        <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#EBF2EC]">
              <ClipboardCheck className="h-3.5 w-3.5" />
              Kurasi &amp; Verifikasi Mitra
            </span>
            <h1 className="font-display mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Persetujuan Akun Petani &amp; Produk Baru
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#EBF2EC]/90">
              Tinjau pendaftaran petani mitra baru serta kurasi komoditas Titip
              Tanam dan Ready Stock sebelum dipublikasikan ke pembeli.
            </p>
          </div>
          <button
            type="button"
            onClick={loadPendingQueues}
            disabled={loading}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC] disabled:opacity-70"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Segarkan Antrean
          </button>
        </div>
      </div>

      <div className="mt-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div
          className="inline-flex flex-wrap gap-2 rounded-2xl border border-[#E6E1D6] bg-white p-1.5 shadow-2xs"
          role="tablist"
          aria-label="Kategori persetujuan"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'farmers'}
            onClick={() => setActiveTab('farmers')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
              activeTab === 'farmers'
                ? 'bg-[#1E4D2B] text-white shadow-2xs'
                : 'text-[#5A655D] hover:bg-[#EBF2EC] hover:text-[#1E4D2B]'
            }`}
          >
            <UserCheck className="h-4 w-4" />
            Persetujuan Akun Petani
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                activeTab === 'farmers'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F7F4EE] text-[#18221B]'
              }`}
            >
              {pendingFarmers.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'products'}
            onClick={() => setActiveTab('products')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
              activeTab === 'products'
                ? 'bg-[#1E4D2B] text-white shadow-2xs'
                : 'text-[#5A655D] hover:bg-[#EBF2EC] hover:text-[#1E4D2B]'
            }`}
          >
            <Package className="h-4 w-4" />
            Persetujuan Produk Baru
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                activeTab === 'products'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F7F4EE] text-[#18221B]'
              }`}
            >
              {pendingProducts.length}
            </span>
          </button>
        </div>

        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A655D]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'farmers'
                ? 'Cari nama petani, kebun, atau lokasi...'
                : 'Cari nama produk, kebun, atau tipe...'
            }
            className="w-full rounded-xl border border-[#E6E1D6] bg-white py-2.5 pr-4 pl-10 text-sm text-[#18221B] placeholder:text-[#5A655D]/70 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <section className="mt-6 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14">
            <Loader2 className="h-7 w-7 animate-spin text-[#1E4D2B]" />
            <p className="text-sm font-medium text-[#5A655D]">
              Memuat daftar pengajuan pending...
            </p>
          </div>
        ) : activeTab === 'farmers' ? (
          filteredFarmers.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/60 px-6 py-14 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
                <UserCheck className="h-6 w-6" />
              </span>
              <h2 className="font-display mt-3 text-lg font-bold tracking-tight text-[#18221B]">
                {searchQuery.trim()
                  ? 'Tidak Ada Pengajuan Petani yang Cocok'
                  : 'Tidak Ada Akun Petani Menunggu Persetujuan'}
              </h2>
              <p className="mt-1 max-w-md text-sm text-[#5A655D]">
                {searchQuery.trim()
                  ? 'Coba ubah kata kunci pencarian Anda.'
                  : 'Semua pendaftaran mitra petani saat ini sudah diproses. Pendaftar baru akan tampil otomatis di sini.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredFarmers.map((farmer) => {
                const isBusy = processingId === farmer.id;
                const initial = (farmer.user?.name || farmer.farmName || 'P')
                  .slice(0, 1)
                  .toUpperCase();
                const isMapOpen = expandedMapFarmerId === farmer.id;
                const farmLocation = getFarmLocation({
                  farmerId: farmer.user?.id,
                  farmerProfileId: farmer.id,
                  email: farmer.user?.email,
                  farmName: farmer.farmName,
                  fallbackAddress: farmer.location,
                  fallbackFarmerName: farmer.user?.name,
                });

                return (
                  <article
                    key={farmer.id}
                    className="rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/50 p-5 transition-colors hover:border-[#1E4D2B]/35"
                  >
                    <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
                      <div className="flex items-start gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#E6E1D6] bg-[#E6EDE8] font-display text-lg font-extrabold text-[#1E4D2B]">
                          {initial}
                        </div>
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-lg font-bold tracking-tight text-[#18221B]">
                              {farmer.user?.name || 'Calon Mitra Petani'}
                            </h3>
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                              <Clock className="h-3 w-3" />
                              Menunggu Verifikasi
                            </span>
                            {farmLocation?.hasCoordinates && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E4D2B]">
                                <MapPin className="h-3 w-3" />
                                Pin Maps Tersedia
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5A655D]">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[#18221B]">
                              <Store className="h-3.5 w-3.5 text-[#1E4D2B]" />
                              {farmer.farmName}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 text-[#1E4D2B]" />
                              {farmer.location}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Mail className="h-3.5 w-3.5 text-[#1E4D2B]" />
                              {farmer.user?.email || '-'}
                            </span>
                            <span className="inline-flex items-center gap-1.5 tabular-nums">
                              <Calendar className="h-3.5 w-3.5 text-[#1E4D2B]" />
                              Daftar: {formatDateShortId(farmer.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMapFarmerId(isMapOpen ? null : farmer.id)
                          }
                          className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#1E4D2B] bg-white px-4 py-2 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          {isMapOpen
                            ? 'Tutup Peta Kebun'
                            : 'Lihat Peta Lokasi Kebun'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleFarmerDecision(farmer, 'APPROVED')}
                          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1E4D2B] px-5 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          Setujui
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleFarmerDecision(farmer, 'REJECTED')}
                          className="inline-flex items-center justify-center gap-1.5 rounded-full border border-red-200 bg-white px-5 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <X className="h-3.5 w-3.5" />
                          Tolak
                        </button>
                      </div>
                    </div>

                    {isMapOpen && (
                      <div className="mt-4 border-t border-[#E6E1D6] pt-4">
                        <FarmMapCard
                          mode="preview"
                          compact
                          location={farmLocation}
                          title={`Lokasi Kebun ${farmer.farmName}`}
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )
        ) : filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/60 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
              <Package className="h-6 w-6" />
            </span>
            <h2 className="font-display mt-3 text-lg font-bold tracking-tight text-[#18221B]">
              {searchQuery.trim()
                ? 'Tidak Ada Produk Pending yang Cocok'
                : 'Tidak Ada Produk Baru Menunggu Kurasi'}
            </h2>
            <p className="mt-1 max-w-md text-sm text-[#5A655D]">
              {searchQuery.trim()
                ? 'Coba ubah kata kunci pencarian Anda.'
                : 'Ketika petani menambahkan komoditas baru (Ready Stock atau Titip Tanam), daftar kurasi akan muncul di sini.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filteredProducts.map((product) => {
              const isBusy = processingId === product.id;
              const typeMeta = getProductTypeMeta(product.type);
              const isPreOrder = product.type === 'PRE_ORDER';
              const productPhoto =
                mediaTick >= 0
                  ? getProductPhoto({
                      productId: product.id,
                      productName: product.name,
                      imageUrl: product.imageUrl,
                    })
                  : null;

              return (
                <article
                  key={product.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/45 p-5 transition-colors hover:border-[#1E4D2B]/35"
                >
                  <div>
                    <div className="flex items-start gap-4">
                      {productPhoto ? (
                        <img
                          src={productPhoto}
                          alt={product.name}
                          className="h-24 w-24 shrink-0 rounded-2xl border border-[#E6E1D6] object-cover"
                        />
                      ) : (
                        <PhotoPlaceholder
                          tone={isPreOrder ? 'green' : 'sand'}
                          icon={isPreOrder ? 'sprout' : 'package'}
                          label={isPreOrder ? 'Titip Tanam' : 'Ready Stock'}
                          className="h-24 w-24 shrink-0 rounded-2xl"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              isPreOrder
                                ? 'bg-[#1E4D2B] text-white'
                                : 'border border-[#1E4D2B]/20 bg-[#EBF2EC] text-[#1E4D2B]'
                            }`}
                          >
                            {isPreOrder ? (
                              <Sprout className="h-3 w-3" />
                            ) : (
                              <Package className="h-3 w-3" />
                            )}
                            {isPreOrder
                              ? 'Titip Tanam / PRE_ORDER'
                              : 'Ready Stock / READY_STOCK'}
                          </span>
                        </div>
                        <h3 className="font-display mt-2 text-lg font-bold tracking-tight text-[#18221B]">
                          {product.name}
                        </h3>
                        <p className="mt-0.5 text-xs font-medium text-[#5A655D]">
                          {product.farmer?.farmName || 'Kebun Mitra'} ·{' '}
                          {product.farmer?.location || 'Indonesia'}
                        </p>
                      </div>
                    </div>

                    <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-[#5A655D]">
                      {product.description || 'Tidak ada deskripsi tambahan.'}
                    </p>

                    <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-2xl border border-[#E6E1D6] bg-white p-3.5 text-xs">
                      <div>
                        <p className="text-[11px] font-medium text-[#5A655D]">
                          Harga
                        </p>
                        <p className="mt-0.5 font-bold text-[#1E4D2B] tabular-nums">
                          {formatRupiah(product.price)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-[#5A655D]">
                          {isPreOrder ? 'Kuota Slot' : 'Stok'}
                        </p>
                        <p className="mt-0.5 font-bold text-[#18221B] tabular-nums">
                          {product.stock} {isPreOrder ? 'slot' : 'kg'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-[#5A655D]">
                          Est. Panen
                        </p>
                        <p className="mt-0.5 font-bold text-[#18221B] tabular-nums">
                          {product.estimatedHarvest
                            ? formatHarvestDate(product.estimatedHarvest)
                            : typeMeta.shortLabel}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#E6E1D6] pt-4">
                    <span className="text-[11px] text-[#5A655D] tabular-nums">
                      Diajukan {formatDateShortId(product.createdAt)}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleProductDecision(product, 'APPROVED')}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#163A20] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        Setujui
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleProductDecision(product, 'REJECTED')}
                        className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-4 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <X className="h-3.5 w-3.5" />
                        Tolak
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section
        className="mt-8 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs"
        aria-labelledby="approval-history-heading"
      >
        <div className="border-b border-[#E6E1D6] pb-4">
          <h2
            id="approval-history-heading"
            className="font-display text-xl font-extrabold tracking-tight text-[#18221B]"
          >
            Riwayat Persetujuan Terbaru
          </h2>
          <p className="mt-0.5 text-sm text-[#5A655D]">
            Log keputusan persetujuan petani &amp; kurasi produk yang diproses
            pada perangkat ini.
          </p>
        </div>

        {approvalHistory.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/60 px-6 py-10 text-center">
            <p className="text-sm font-semibold text-[#18221B]">
              Belum ada riwayat keputusan persetujuan.
            </p>
            <p className="mt-1 text-xs text-[#5A655D]">
              Setiap aksi Setujui atau Tolak pada akun petani dan produk akan
              otomatis tercatat di tabel ini.
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6E1D6] text-[11px] font-bold uppercase tracking-wider text-[#5A655D]">
                  <th className="py-3 pr-4">Tanggal &amp; Waktu</th>
                  <th className="py-3 pr-4">Jenis</th>
                  <th className="py-3 pr-4">Nama Petani / Produk</th>
                  <th className="py-3 pr-4">Keputusan</th>
                  <th className="py-3">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E1D6]/70">
                {approvalHistory.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F7F4EE]/50">
                    <td className="py-3 pr-4 text-xs text-[#5A655D] tabular-nums">
                      {formatDateTimeId(item.timestamp)}
                    </td>
                    <td className="py-3 pr-4 text-xs font-semibold text-[#18221B]">
                      {item.entityLabel}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-[#18221B]">
                      {item.targetName}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-bold ${
                          item.decision === 'APPROVED'
                            ? 'border border-[#1E4D2B]/20 bg-[#EBF2EC] text-[#1E4D2B]'
                            : 'border border-red-200 bg-red-50 text-red-700'
                        }`}
                      >
                        {item.decision === 'APPROVED' ? 'Disetujui' : 'Ditolak'}
                      </span>
                    </td>
                    <td className="py-3 text-xs text-[#5A655D]">
                      {item.note || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
