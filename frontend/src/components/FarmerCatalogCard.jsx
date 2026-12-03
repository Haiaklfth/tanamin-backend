import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Calendar,
  ChevronDown,
  MapPin,
  MessageCircle,
  MessageSquare,
  Package,
  PackageCheck,
  Sprout,
  Star,
  Store,
} from 'lucide-react';
import {
  formatHarvestDate,
  formatRupiah,
  getCommodityImage,
  getInitials,
  getProductTypeMeta,
} from '../utils/productHelpers';
import { getProductPhoto } from '../utils/mediaSync';
import { getCommentCountByProduct } from '../utils/commentSync';

export default function FarmerCatalogCard({
  farmer,
  isExpanded = false,
  searchQuery = '',
  onToggleExpand,
  onOpenDetail,
  onOpenComments,
}) {
  const [productFilter, setProductFilter] = useState('ALL');
  const [showAllProducts, setShowAllProducts] = useState(false);
  const accordionPanelId = useId();
  const prevSearchRef = useRef(searchQuery);

  const totalProducts = farmer.totalProductsCount ?? farmer.products.length;
  const hasBothTypes =
    farmer.preOrderProducts.length > 0 && farmer.readyStockProducts.length > 0;

  const visibleProducts =
    productFilter === 'PRE_ORDER'
      ? farmer.preOrderProducts
      : productFilter === 'READY_STOCK'
        ? farmer.readyStockProducts
        : farmer.products;

  useEffect(() => {
    if (prevSearchRef.current === searchQuery) return;
    prevSearchRef.current = searchQuery;

    const q = searchQuery.trim().toLowerCase();
    if (!q || productFilter === 'ALL') return;
    const hasMatchInCurrent = visibleProducts.some(
      (product) =>
        product.name?.toLowerCase().includes(q) ||
        product.description?.toLowerCase().includes(q),
    );
    if (!hasMatchInCurrent) {
      setProductFilter('ALL');
    }
  }, [searchQuery, productFilter, visibleProducts]);

  const MAX_INITIAL_VISIBLE = 6;
  const displayedProducts = showAllProducts
    ? visibleProducts
    : visibleProducts.slice(0, MAX_INITIAL_VISIBLE);
  const remainingCount = visibleProducts.length - displayedProducts.length;

  const initials = getInitials(farmer.farmName, farmer.farmerName);

  const handleHeaderKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onToggleExpand?.();
    }
  };

  return (
    <article
      className={`overflow-hidden rounded-3xl border bg-white p-5 shadow-xs transition-all duration-300 sm:p-6 ${
        isExpanded
          ? 'border-[#1E4D2B]/35 shadow-sm'
          : 'border-[#E6E1D6] hover:border-[#1E4D2B]/30'
      }`}
    >
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isExpanded}
          aria-controls={accordionPanelId}
          onClick={() => onToggleExpand?.()}
          onKeyDown={handleHeaderKeyDown}
          title={
            isExpanded
              ? 'Klik untuk menutup daftar komoditas kebun ini'
              : 'Klik untuk melihat daftar komoditas kebun ini'
          }
          className="group flex min-w-0 flex-1 cursor-pointer items-start gap-3.5 rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-[#1E4D2B]/30 focus-visible:ring-offset-2"
        >
          {farmer.avatarDataUrl ? (
            <img
              src={farmer.avatarDataUrl}
              alt={farmer.farmName}
              className="h-12 w-12 shrink-0 rounded-full border border-[#E6E1D6] object-cover transition-transform duration-200 group-hover:scale-105"
            />
          ) : (
            <div className="font-display flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#1E4D2B]/15 bg-[#EBF2EC] text-sm font-extrabold tracking-tight text-[#1E4D2B] transition-transform duration-200 group-hover:scale-105">
              {initials}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display truncate text-lg font-extrabold tracking-tight text-[#18221B] transition-colors group-hover:text-[#1E4D2B] sm:text-xl">
                {farmer.farmName}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#1E4D2B]/15 bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-bold text-[#1E4D2B]">
                <BadgeCheck className="h-3.5 w-3.5 shrink-0" />
                Mitra Terverifikasi
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5A655D]">
              <span className="inline-flex items-center gap-1 font-semibold text-[#18221B]">
                <Store className="h-3.5 w-3.5 text-[#1E4D2B]" />
                {farmer.farmerName}
              </span>

              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" />
                <span className="line-clamp-1">{farmer.location}</span>
              </span>

              <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                <Star
                  className={`h-3.5 w-3.5 ${
                    farmer.reviewCount > 0
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-[#5A655D]/45'
                  }`}
                />
                {farmer.reviewCount > 0 ? (
                  <>
                    <span className="text-[#18221B]">
                      {farmer.averageRating.toFixed(1)}
                    </span>
                    <span>({farmer.reviewCount} ulasan)</span>
                  </>
                ) : (
                  <span>Belum ada ulasan</span>
                )}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {farmer.preOrderProducts.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-3 py-1 text-xs font-bold text-[#1E4D2B] tabular-nums">
                  <Sprout className="h-3.5 w-3.5" />
                  {farmer.preOrderProducts.length} Titip Tanam
                </span>
              )}
              {farmer.readyStockProducts.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-[#F7F4EE]/70 px-3 py-1 text-xs font-bold text-[#18221B] tabular-nums">
                  <PackageCheck className="h-3.5 w-3.5 text-[#1E4D2B]" />
                  {farmer.readyStockProducts.length} Stok Tersedia
                </span>
              )}
              {farmer.farmLocation?.hasCoordinates && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E6E1D6] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5A655D]">
                  <MapPin className="h-3 w-3 text-[#1E4D2B]" />
                  Titik Google Maps Tersedia
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:max-w-[380px] lg:justify-end xl:max-w-none xl:shrink-0">
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-controls={accordionPanelId}
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand?.();
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold tabular-nums transition-colors ${
              isExpanded
                ? 'border-[#1E4D2B]/25 bg-[#EBF2EC] text-[#1E4D2B] hover:bg-[#DCE8DE]'
                : 'border-[#1E4D2B]/15 bg-[#EBF2EC] text-[#1E4D2B] hover:bg-[#DCE8DE]'
            }`}
          >
            <Package className="h-3.5 w-3.5 shrink-0" />
            <span>
              {isExpanded
                ? 'Tutup Komoditas'
                : `Lihat Komoditas (${totalProducts})`}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-300 ${
                isExpanded ? 'rotate-180' : 'rotate-0'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail?.(farmer);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20]"
          >
            <MapPin className="h-3.5 w-3.5" />
            Detail Profil &amp; Lokasi
          </button>

          {farmer.whatsappUrl ? (
            <a
              href={farmer.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#1E4D2B] bg-white px-4 py-2 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Hubungi WhatsApp
            </a>
          ) : (
            <button
              type="button"
              disabled
              onClick={(e) => e.stopPropagation()}
              className="inline-flex cursor-not-allowed items-center justify-center gap-1.5 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-4 py-2 text-xs font-semibold text-[#5A655D]"
            >
              <MessageCircle className="h-3.5 w-3.5 opacity-60" />
              Nomor WA Belum Tersedia
            </button>
          )}
        </div>
      </div>

      <div
        id={accordionPanelId}
        aria-hidden={!isExpanded}
        inert={!isExpanded}
        className={`grid transition-all duration-300 ease-out ${
          isExpanded
            ? 'mt-5 grid-rows-[1fr] border-t border-[#E6E1D6] pt-5 opacity-100'
            : 'pointer-events-none mt-0 grid-rows-[0fr] border-t border-transparent pt-0 opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-sm font-extrabold tracking-tight text-[#18221B] tabular-nums">
              Komoditas dari Kebun Ini ({visibleProducts.length})
            </h3>

            {hasBothTypes && (
              <div
                className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] p-1"
                role="tablist"
                aria-label={`Filter produk ${farmer.farmName}`}
              >
                {[
                  { key: 'ALL', label: 'Semua', count: farmer.products.length },
                  {
                    key: 'PRE_ORDER',
                    label: 'Titip Tanam',
                    count: farmer.preOrderProducts.length,
                  },
                  {
                    key: 'READY_STOCK',
                    label: 'Stok Tersedia',
                    count: farmer.readyStockProducts.length,
                  },
                ].map((miniTab) => {
                  const isActive = productFilter === miniTab.key;
                  return (
                    <button
                      key={miniTab.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        setProductFilter(miniTab.key);
                        setShowAllProducts(false);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                        isActive
                          ? 'bg-[#1E4D2B] text-white shadow-2xs'
                          : 'text-[#5A655D] hover:text-[#1E4D2B]'
                      }`}
                    >
                      <span>{miniTab.label}</span>
                      <span className="tabular-nums opacity-85">
                        {miniTab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {displayedProducts.map((product, idx) => {
              const typeMeta = getProductTypeMeta(product.type);
              const photoUrl =
                getProductPhoto({
                  productId: product.id,
                  productName: product.name,
                  imageUrl: product.imageUrl,
                }) || getCommodityImage(product.name, product.description);
              const isOutOfStock = Number(product.stock) <= 0;
              const commentCount = getCommentCountByProduct(product.id);

              return (
                <div
                  key={product.id}
                  style={{
                    transitionDelay: isExpanded
                      ? `${Math.min(idx, 10) * 60}ms`
                      : '0ms',
                  }}
                  className={`group flex flex-col justify-between rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/35 p-3.5 transition-all duration-300 ease-out hover:border-[#1E4D2B]/35 hover:bg-white ${
                    isExpanded
                      ? 'translate-y-0 opacity-100'
                      : '-translate-y-2 opacity-0'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Link
                      to={`/products/${product.id}`}
                      className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E6E1D6] bg-[#EAE5DC]"
                    >
                      <img
                        src={photoUrl}
                        alt={product.name}
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.onerror = null;
                          event.currentTarget.src = '/images/sayuran.jpg';
                        }}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      {isOutOfStock && (
                        <div className="absolute inset-0 flex items-center justify-center bg-[#18221B]/50">
                          <span className="rounded-full bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-[#18221B]">
                            Habis
                          </span>
                        </div>
                      )}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${typeMeta.badgeClass}`}
                      >
                        {product.type === 'PRE_ORDER' ? (
                          <Sprout className="h-2.5 w-2.5" />
                        ) : (
                          <PackageCheck className="h-2.5 w-2.5" />
                        )}
                        {typeMeta.shortLabel}
                      </span>

                      <Link to={`/products/${product.id}`}>
                        <h4 className="font-display mt-1 line-clamp-1 text-sm font-extrabold tracking-tight text-[#18221B] transition-colors group-hover:text-[#1E4D2B]">
                          {product.name}
                        </h4>
                      </Link>

                      <p className="mt-1 text-sm font-extrabold text-[#1E4D2B] tabular-nums">
                        {formatRupiah(product.price)}
                        <span className="text-[11px] font-medium text-[#5A655D]">
                          {' '}
                          / {product.type === 'PRE_ORDER' ? 'slot' : 'kg'}
                        </span>
                      </p>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#5A655D] tabular-nums">
                        <span>
                          {product.type === 'PRE_ORDER' ? 'Slot' : 'Stok'}:{' '}
                          <strong className="text-[#18221B]">
                            {product.stock}
                          </strong>
                        </span>
                        {product.type === 'PRE_ORDER' &&
                          product.estimatedHarvest && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-[#1E4D2B]" />
                              {formatHarvestDate(
                                product.estimatedHarvest,
                                'monthYear',
                              )}
                            </span>
                          )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E6E1D6]/80 pt-2.5">
                    {onOpenComments ? (
                      <button
                        type="button"
                        onClick={() => onOpenComments(product)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5A655D] tabular-nums transition-colors hover:text-[#1E4D2B]"
                      >
                        <MessageSquare className="h-3 w-3" />
                        {commentCount} Komentar
                      </button>
                    ) : (
                      <span />
                    )}

                    <Link
                      to={`/products/${product.id}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#1E4D2B] transition-colors hover:text-[#163A20] hover:underline"
                    >
                      <span>
                        {product.type === 'PRE_ORDER'
                          ? 'Ikut Titip Tanam'
                          : 'Lihat Produk'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {remainingCount > 0 && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setShowAllProducts(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-4 py-1.5 text-xs font-bold text-[#1E4D2B] tabular-nums transition-colors hover:border-[#1E4D2B] hover:bg-[#EBF2EC]"
              >
                Tampilkan {remainingCount} komoditas lainnya
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
