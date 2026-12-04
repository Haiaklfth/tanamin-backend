import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Filter,
  PackageCheck,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sprout,
  Users,
  X,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import ProductCard from '../../components/ProductCard';
import ProductCommentsModal from '../../components/ProductCommentsModal';
import FarmerCatalogCard from '../../components/FarmerCatalogCard';
import FarmerDetailModal from '../../components/FarmerDetailModal';
import { buildFarmersDirectory } from '../../utils/farmerDirectorySync';
import { MEDIA_UPDATED_EVENT } from '../../utils/mediaSync';
import { LOCATION_UPDATED_EVENT } from '../../utils/locationSync';
import { OWNERSHIP_UPDATED_EVENT } from '../../utils/ownershipSync';
import { COMMENTS_UPDATED_EVENT } from '../../utils/commentSync';
import { WHATSAPP_CONTACTS_UPDATED_EVENT } from '../../utils/whatsappSync';

const TYPE_FILTERS = [
  { key: 'ALL', label: 'Semua Produk' },
  { key: 'PRE_ORDER', label: 'Titip Tanam' },
  { key: 'READY_STOCK', label: 'Stok Tersedia' },
  { key: 'FARMERS', label: 'List Petani', isFarmersTab: true },
];

function resolveTabFromParams(searchParams) {
  const tabParam = (searchParams.get('tab') || '').trim().toLowerCase();
  if (tabParam === 'farmers') {
    return 'FARMERS';
  }
  if (tabParam === 'preorder' || tabParam === 'pre_order') {
    return 'PRE_ORDER';
  }
  if (tabParam === 'ready' || tabParam === 'ready_stock') {
    return 'READY_STOCK';
  }
  const paramType = searchParams.get('type');
  if (paramType === 'PRE_ORDER' || paramType === 'READY_STOCK') {
    return paramType;
  }
  return 'ALL';
}

export default function CatalogPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeType, setActiveType] = useState(() =>
    resolveTabFromParams(searchParams),
  );
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [sortBy, setSortBy] = useState('newest');
  const [farmerSortBy, setFarmerSortBy] = useState('rating_desc');
  const [commentModalProduct, setCommentModalProduct] = useState(null);
  const [selectedFarmerKey, setSelectedFarmerKey] = useState(null);
  const [expandedFarmers, setExpandedFarmers] = useState({});
  const autoExpandedKeysRef = useRef(new Set());
  const [syncTick, setSyncTick] = useState(0);

  const isFarmersTab = activeType === 'FARMERS';

  useEffect(() => {
    setActiveType(resolveTabFromParams(searchParams));
  }, [searchParams]);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/products');
      const items = Array.isArray(response.data?.data) ? response.data.data : [];
      setProducts(items);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Gagal mengambil daftar produk.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    const bump = () => setSyncTick((t) => t + 1);
    window.addEventListener(MEDIA_UPDATED_EVENT, bump);
    window.addEventListener(LOCATION_UPDATED_EVENT, bump);
    window.addEventListener(OWNERSHIP_UPDATED_EVENT, bump);
    window.addEventListener(COMMENTS_UPDATED_EVENT, bump);
    window.addEventListener(WHATSAPP_CONTACTS_UPDATED_EVENT, bump);
    window.addEventListener('tanamin-farmer-profile-updated', bump);
    window.addEventListener('tanamin_reviews_updated', bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(MEDIA_UPDATED_EVENT, bump);
      window.removeEventListener(LOCATION_UPDATED_EVENT, bump);
      window.removeEventListener(OWNERSHIP_UPDATED_EVENT, bump);
      window.removeEventListener(COMMENTS_UPDATED_EVENT, bump);
      window.removeEventListener(WHATSAPP_CONTACTS_UPDATED_EVENT, bump);
      window.removeEventListener('tanamin-farmer-profile-updated', bump);
      window.removeEventListener('tanamin_reviews_updated', bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  const handleTypeChange = (nextType) => {
    setActiveType(nextType);
    const nextParams = new URLSearchParams(searchParams);
    if (nextType === 'FARMERS') {
      nextParams.set('tab', 'farmers');
      nextParams.delete('type');
    } else if (nextType === 'ALL') {
      nextParams.delete('tab');
      nextParams.delete('type');
    } else {
      nextParams.delete('tab');
      nextParams.set('type', nextType);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleToggleFarmerExpanded = useCallback((farmerKey) => {
    autoExpandedKeysRef.current.delete(farmerKey);
    setExpandedFarmers((prev) => ({
      ...prev,
      [farmerKey]: !prev[farmerKey],
    }));
  }, []);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSortBy('newest');
    setFarmerSortBy('rating_desc');
    autoExpandedKeysRef.current.clear();
    setExpandedFarmers({});
    handleTypeChange('ALL');
  };

  const farmersList = useMemo(
    () =>
      buildFarmersDirectory(products, {
        buyerName: user?.name || 'Pembeli',
      }),
    [products, user?.name, syncTick],
  );

  const selectedFarmerDetail = useMemo(
    () =>
      selectedFarmerKey
        ? farmersList.find((farmer) => farmer.key === selectedFarmerKey) || null
        : null,
    [farmersList, selectedFarmerKey],
  );

  const counts = useMemo(() => {
    const preOrder = products.filter((p) => p.type === 'PRE_ORDER').length;
    const readyStock = products.filter((p) => p.type === 'READY_STOCK').length;
    return {
      ALL: products.length,
      PRE_ORDER: preOrder,
      READY_STOCK: readyStock,
      FARMERS: farmersList.length,
    };
  }, [products, farmersList.length]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matched = products.filter((product) => {
      const matchesType =
        activeType === 'ALL' ||
        activeType === 'FARMERS' ||
        product.type === activeType;
      const matchesSearch =
        !query ||
        product.name?.toLowerCase().includes(query) ||
        product.description?.toLowerCase().includes(query);

      return matchesType && matchesSearch;
    });

    const sorted = [...matched];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => Number(a.price) - Number(b.price));
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => Number(b.price) - Number(a.price));
    } else if (sortBy === 'stock_desc') {
      sorted.sort((a, b) => Number(b.stock) - Number(a.stock));
    } else {
      sorted.sort(
        (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
      );
    }

    return sorted;
  }, [products, activeType, searchQuery, sortBy]);

  const filteredFarmers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matched = farmersList.filter((farmer) => {
      if (!query) return true;
      const matchesFarmerInfo =
        farmer.farmerName?.toLowerCase().includes(query) ||
        farmer.farmName?.toLowerCase().includes(query) ||
        farmer.location?.toLowerCase().includes(query) ||
        farmer.farmLocation?.address?.toLowerCase().includes(query) ||
        farmer.bio?.toLowerCase().includes(query);

      if (matchesFarmerInfo) return true;

      return farmer.products.some(
        (product) =>
          product.name?.toLowerCase().includes(query) ||
          product.description?.toLowerCase().includes(query),
      );
    });

    const sorted = [...matched];
    if (farmerSortBy === 'products_desc') {
      sorted.sort(
        (a, b) =>
          b.totalProductsCount - a.totalProductsCount ||
          b.averageRating - a.averageRating ||
          a.farmName.localeCompare(b.farmName, 'id-ID'),
      );
    } else if (farmerSortBy === 'name_asc') {
      sorted.sort((a, b) => a.farmName.localeCompare(b.farmName, 'id-ID'));
    } else {
      sorted.sort(
        (a, b) =>
          b.averageRating - a.averageRating ||
          b.reviewCount - a.reviewCount ||
          b.totalProductsCount - a.totalProductsCount ||
          a.farmName.localeCompare(b.farmName, 'id-ID'),
      );
    }

    return sorted;
  }, [farmersList, searchQuery, farmerSortBy]);

  useEffect(() => {
    if (!isFarmersTab) return;

    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      if (autoExpandedKeysRef.current.size > 0) {
        const keysToCollapse = new Set(autoExpandedKeysRef.current);
        autoExpandedKeysRef.current.clear();
        setExpandedFarmers((prev) => {
          const next = { ...prev };
          let changed = false;
          keysToCollapse.forEach((key) => {
            if (next[key]) {
              next[key] = false;
              changed = true;
            }
          });
          return changed ? next : prev;
        });
      }
      return;
    }

    const autoMatchKeys = new Set();
    farmersList.forEach((farmer) => {
      const matchesFarmerInfo =
        farmer.farmerName?.toLowerCase().includes(query) ||
        farmer.farmName?.toLowerCase().includes(query) ||
        farmer.location?.toLowerCase().includes(query) ||
        farmer.farmLocation?.address?.toLowerCase().includes(query) ||
        farmer.bio?.toLowerCase().includes(query);

      const matchesProductName = farmer.products.some((product) =>
        product.name?.toLowerCase().includes(query),
      );
      const matchesOnlyProductDescription =
        !matchesFarmerInfo &&
        farmer.products.some((product) =>
          product.description?.toLowerCase().includes(query),
        );

      if (matchesProductName || matchesOnlyProductDescription) {
        autoMatchKeys.add(farmer.key);
      }
    });

    setExpandedFarmers((prev) => {
      const next = { ...prev };
      let changed = false;

      autoExpandedKeysRef.current.forEach((prevKey) => {
        if (!autoMatchKeys.has(prevKey)) {
          if (next[prevKey]) {
            next[prevKey] = false;
            changed = true;
          }
          autoExpandedKeysRef.current.delete(prevKey);
        }
      });

      autoMatchKeys.forEach((key) => {
        if (!next[key]) {
          next[key] = true;
          autoExpandedKeysRef.current.add(key);
          changed = true;
        }
      });

      return changed ? next : prev;
    });
  }, [searchQuery, isFarmersTab, farmersList]);

  const pageHeading = isFarmersTab
    ? 'Daftar Mitra Petani Aktif TANAMIN'
    : activeType === 'PRE_ORDER'
      ? 'Proyek Titip Tanam (Pre-Order)'
      : activeType === 'READY_STOCK'
        ? 'Hasil Tani Siap Beli (Stok Tersedia)'
        : 'Katalog Hasil Tani & Titip Tanam';

  const pageSubtitle = isFarmersTab
    ? 'Kenali langsung mitra petani terverifikasi, cek lokasi kebun di Google Maps, dan jelajahi seluruh komoditas Stok Tersedia maupun Titip Tanam dari setiap kebun.'
    : 'Temukan hasil panen segar siap diambil langsung di kebun petani dengan panduan rute Google Maps, atau dukung musim tanam berikutnya melalui sistem Titip Tanam yang terlindungi escrow.';

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="relative isolate overflow-hidden rounded-3xl border border-[#1E4D2B] bg-[#1E4D2B] px-6 py-9 text-white shadow-xs sm:px-10">
        <img
          src="/images/hero-farmer.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-[82%_center] sm:object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#163A20]/95 via-[#1E4D2B]/82 to-[#1E4D2B]/60" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#EBF2EC]">
            {isFarmersTab ? (
              <Users className="h-3.5 w-3.5" />
            ) : activeType === 'PRE_ORDER' ? (
              <Sprout className="h-3.5 w-3.5" />
            ) : (
              <PackageCheck className="h-3.5 w-3.5" />
            )}
            {isFarmersTab
              ? 'Mitra Petani Aktif & Terverifikasi TANAMIN'
              : 'Komoditas Terverifikasi Admin TANAMIN'}
          </span>
          <h1 className="font-display mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
            {pageHeading}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#EBF2EC]/90 sm:text-base">
            {pageSubtitle}
          </p>
        </div>
      </div>

      <div className="mt-7 rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div
            className="flex flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Filter tipe produk dan daftar petani"
          >
            {TYPE_FILTERS.map((tab) => {
              const active = activeType === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleTypeChange(tab.key)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
                    active
                      ? 'bg-[#1E4D2B] text-white shadow-xs'
                      : 'bg-[#EBF2EC] text-[#1E4D2B] hover:bg-[#1E4D2B]/15'
                  }`}
                >
                  {tab.isFarmersTab && <Users className="h-3.5 w-3.5" />}
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-[#1E4D2B]'
                    }`}
                  >
                    {counts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div
              className={`relative flex-1 ${
                isFarmersTab ? 'sm:w-80 lg:w-96' : 'sm:w-72'
              }`}
            >
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A655D]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isFarmersTab
                    ? 'Cari nama petani, nama kebun, lokasi, atau komoditas yang dijual...'
                    : 'Cari cabai, beras, jagung...'
                }
                aria-label={
                  isFarmersTab
                    ? 'Cari mitra petani, nama kebun, lokasi, atau komoditas'
                    : 'Cari produk berdasarkan nama'
                }
                className="w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/60 py-2.5 pr-9 pl-10 text-sm text-[#18221B] placeholder:text-[#5A655D]/70 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-[#5A655D] hover:bg-[#F7F4EE] hover:text-[#18221B]"
                  aria-label="Hapus pencarian"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <SlidersHorizontal className="hidden h-4 w-4 shrink-0 text-[#5A655D] sm:block" />
              {isFarmersTab ? (
                <select
                  value={farmerSortBy}
                  onChange={(e) => setFarmerSortBy(e.target.value)}
                  aria-label="Urutkan mitra petani"
                  className="w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/60 px-3.5 py-2.5 text-sm font-medium text-[#18221B] focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20 sm:w-auto"
                >
                  <option value="rating_desc">Rating Tertinggi</option>
                  <option value="products_desc">Produk Terbanyak</option>
                  <option value="name_asc">Nama Kebun (A-Z)</option>
                </select>
              ) : (
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Urutkan produk"
                  className="w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/60 px-3.5 py-2.5 text-sm font-medium text-[#18221B] focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20 sm:w-auto"
                >
                  <option value="newest">Terbaru</option>
                  <option value="price_asc">Harga Terendah</option>
                  <option value="price_desc">Harga Tertinggi</option>
                  <option value="stock_desc">Stok Terbanyak</option>
                </select>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E1D6] pt-3 text-xs text-[#5A655D]">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Filter className="h-3.5 w-3.5 text-[#1E4D2B]" />
            {isFarmersTab ? (
              <>
                Menampilkan{' '}
                <strong className="text-[#18221B]">
                  {filteredFarmers.length}
                </strong>{' '}
                dari{' '}
                <strong className="text-[#18221B]">{farmersList.length}</strong>{' '}
                mitra petani
              </>
            ) : (
              <>
                Menampilkan{' '}
                <strong className="text-[#18221B]">
                  {filteredProducts.length}
                </strong>{' '}
                dari{' '}
                <strong className="text-[#18221B]">{products.length}</strong>{' '}
                komoditas
              </>
            )}
          </span>
          {(activeType !== 'ALL' || searchQuery.trim()) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="font-semibold text-[#1E4D2B] hover:underline"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-red-200 bg-red-50 p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <p className="text-sm font-bold text-red-900">
                Gagal memuat katalog produk
              </p>
              <p className="mt-0.5 text-xs text-red-700">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchProducts}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E4D2B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163A20]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
        </div>
      )}

      <div className="mt-8">
        {loading ? (
          isFarmersTab ? (
            <div className="space-y-4">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="overflow-hidden rounded-3xl border border-[#E6E1D6] bg-white p-5 shadow-xs sm:p-6"
                >
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="flex items-start gap-3.5">
                      <div className="h-12 w-12 shrink-0 animate-pulse rounded-full bg-[#EBF2EC]" />
                      <div className="space-y-2">
                        <div className="h-5 w-52 animate-pulse rounded bg-[#EAE5DC]" />
                        <div className="h-3.5 w-64 animate-pulse rounded bg-[#F7F4EE]" />
                        <div className="flex gap-2 pt-1">
                          <div className="h-6 w-24 animate-pulse rounded-full bg-[#EBF2EC]" />
                          <div className="h-6 w-28 animate-pulse rounded-full bg-[#F7F4EE]" />
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <div className="h-9 w-36 animate-pulse rounded-full bg-[#EBF2EC]" />
                      <div className="h-9 w-36 animate-pulse rounded-full bg-[#EAE5DC]" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((item) => (
                <div
                  key={item}
                  className="overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-xs"
                >
                  <div className="aspect-[4/3] w-full animate-pulse rounded-xl bg-[#EBF2EC]" />
                  <div className="mt-4 h-5 w-3/4 animate-pulse rounded bg-[#EAE5DC]" />
                  <div className="mt-2 h-3.5 w-full animate-pulse rounded bg-[#F7F4EE]" />
                  <div className="mt-4 h-4 w-1/2 animate-pulse rounded bg-[#F7F4EE]" />
                  <div className="mt-5 h-10 w-full animate-pulse rounded-full bg-[#EBF2EC]" />
                </div>
              ))}
            </div>
          )
        ) : isFarmersTab ? (
          filteredFarmers.length > 0 ? (
            <div className="space-y-4">
              {filteredFarmers.map((farmer) => (
                <FarmerCatalogCard
                  key={farmer.key}
                  farmer={farmer}
                  isExpanded={Boolean(expandedFarmers[farmer.key])}
                  searchQuery={searchQuery}
                  onToggleExpand={() => handleToggleFarmerExpanded(farmer.key)}
                  onOpenDetail={(target) => setSelectedFarmerKey(target.key)}
                  onOpenComments={setCommentModalProduct}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-[#E6E1D6] bg-white px-6 py-16 text-center shadow-xs">
              <Users className="mx-auto h-12 w-12 text-[#1E4D2B]/50" />
              <h2 className="font-display mt-4 text-lg font-extrabold tracking-tight text-[#18221B]">
                {farmersList.length === 0
                  ? 'Belum Ada Mitra Petani Aktif'
                  : 'Mitra Petani Tidak Ditemukan'}
              </h2>
              <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-[#5A655D]">
                {farmersList.length === 0
                  ? 'Belum ada mitra petani dengan produk berstatus disetujui saat ini. Daftar petani akan tampil otomatis setelah komoditas diverifikasi Admin.'
                  : `Tidak ada petani, kebun, lokasi, atau komoditas yang cocok dengan pencarian "${searchQuery}".`}
              </p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#1E4D2B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163A20]"
                >
                  Hapus Kata Kunci Pencarian
                </button>
              )}
            </div>
          )
        ) : filteredProducts.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onOpenComments={setCommentModalProduct}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-[#E6E1D6] bg-white px-6 py-16 text-center shadow-xs">
            <Sprout className="mx-auto h-12 w-12 text-[#1E4D2B]/50" />
            <h2 className="font-display mt-4 text-lg font-extrabold tracking-tight text-[#18221B]">
              {products.length === 0
                ? 'Belum Ada Produk Tersedia'
                : 'Komoditas Tidak Ditemukan'}
            </h2>
            <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-[#5A655D]">
              {products.length === 0
                ? 'Belum ada produk atau stok yang tersedia dari petani saat ini. Produk akan muncul setelah mitra petani menambahkan komoditas dan disetujui Admin.'
                : searchQuery
                  ? `Tidak ada produk yang cocok dengan pencarian "${searchQuery}".`
                  : 'Belum ada produk terverifikasi pada filter yang dipilih.'}
            </p>
            {products.length > 0 && (activeType !== 'ALL' || searchQuery) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#1E4D2B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163A20]"
              >
                Tampilkan Semua Produk
              </button>
            )}
          </div>
        )}
      </div>

      <FarmerDetailModal
        farmer={selectedFarmerDetail}
        onClose={() => setSelectedFarmerKey(null)}
      />

      <ProductCommentsModal
        product={commentModalProduct}
        onClose={() => setCommentModalProduct(null)}
      />
    </div>
  );
}
