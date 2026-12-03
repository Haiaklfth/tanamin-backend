import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  MapPin,
  MessageSquare,
  PackageCheck,
  Sprout,
  Star,
} from 'lucide-react';
import {
  REVIEWS_STORAGE_KEY,
  formatHarvestDate,
  formatRupiah,
  getCommodityImage,
  getProductTypeMeta,
} from '../utils/productHelpers';
import {
  COMMENTS_UPDATED_EVENT,
  PRODUCT_COMMENTS_STORAGE_KEY,
  getCommentCountByProduct,
  getLatestCommentByProduct,
  getReviewsByProduct,
} from '../utils/commentSync';
import {
  GLOBAL_PRODUCT_MEDIA_KEY,
  MEDIA_UPDATED_EVENT,
  getProductPhoto,
} from '../utils/mediaSync';
import {
  GLOBAL_FARM_LOCATIONS_KEY,
  GLOBAL_PRODUCT_FARMERS_KEY,
  LOCATION_UPDATED_EVENT,
  getFarmLocation,
} from '../utils/locationSync';

export default function ProductCard({ product, onOpenComments }) {
  const [commentCount, setCommentCount] = useState(() =>
    getCommentCountByProduct(product?.id),
  );
  const [latestComment, setLatestComment] = useState(() =>
    getLatestCommentByProduct(product?.id),
  );
  const [reviewStats, setReviewStats] = useState(() =>
    getReviewsByProduct(product),
  );
  const [syncedPhoto, setSyncedPhoto] = useState(() =>
    getProductPhoto({
      productId: product?.id,
      productName: product?.name,
      imageUrl: product?.imageUrl,
    }),
  );
  const [farmInfo, setFarmInfo] = useState(() =>
    getFarmLocation({
      farmerProfileId: product?.farmerId || product?.farmer?.id,
      productId: product?.id,
      productName: product?.name,
      farmName: product?.farmer?.farmName,
      fallbackAddress: product?.farmer?.location,
    }),
  );

  const syncMeta = useCallback(() => {
    setCommentCount(getCommentCountByProduct(product?.id));
    setLatestComment(getLatestCommentByProduct(product?.id));
    setReviewStats(getReviewsByProduct(product));
    setSyncedPhoto(
      getProductPhoto({
        productId: product?.id,
        productName: product?.name,
        imageUrl: product?.imageUrl,
      }),
    );
    setFarmInfo(
      getFarmLocation({
        farmerProfileId: product?.farmerId || product?.farmer?.id,
        productId: product?.id,
        productName: product?.name,
        farmName: product?.farmer?.farmName,
        fallbackAddress: product?.farmer?.location,
      }),
    );
  }, [product]);

  useEffect(() => {
    syncMeta();
  }, [syncMeta]);

  useEffect(() => {
    const handleSyncEvent = () => syncMeta();
    const handleStorage = (event) => {
      if (
        !event.key ||
        event.key === PRODUCT_COMMENTS_STORAGE_KEY ||
        event.key === REVIEWS_STORAGE_KEY ||
        event.key === GLOBAL_PRODUCT_MEDIA_KEY ||
        event.key === GLOBAL_FARM_LOCATIONS_KEY ||
        event.key === GLOBAL_PRODUCT_FARMERS_KEY
      ) {
        syncMeta();
      }
    };

    window.addEventListener(COMMENTS_UPDATED_EVENT, handleSyncEvent);
    window.addEventListener(MEDIA_UPDATED_EVENT, handleSyncEvent);
    window.addEventListener(LOCATION_UPDATED_EVENT, handleSyncEvent);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(COMMENTS_UPDATED_EVENT, handleSyncEvent);
      window.removeEventListener(MEDIA_UPDATED_EVENT, handleSyncEvent);
      window.removeEventListener(LOCATION_UPDATED_EVENT, handleSyncEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, [syncMeta]);

  const typeMeta = getProductTypeMeta(product.type);
  const imageSrc =
    syncedPhoto || getCommodityImage(product.name, product.description);
  const isOutOfStock = Number(product.stock) <= 0;
  const farmLabel =
    farmInfo?.farmName ||
    product.farmer?.farmName ||
    farmInfo?.farmerName ||
    'Kebun Mitra TANAMIN';
  const locationLabel =
    farmInfo?.address || product.farmer?.location || 'Petani Lokal Indonesia';

  const handleOpenComments = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (onOpenComments) {
      onOpenComments(product);
    }
  };

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1E4D2B]/30">
      <Link
        to={`/products/${product.id}`}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-[#EBF2EC]"
      >
        <img
          src={imageSrc}
          alt={product.name}
          loading="lazy"
          onError={(event) => {
            event.currentTarget.onerror = null;
            event.currentTarget.src = '/images/sayuran.jpg';
          }}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <span
          className={`absolute top-3 right-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold shadow-xs ${typeMeta.badgeClass}`}
        >
          {product.type === 'PRE_ORDER' ? (
            <Sprout className="h-3.5 w-3.5" />
          ) : (
            <PackageCheck className="h-3.5 w-3.5" />
          )}
          {typeMeta.shortLabel}
        </span>
        {isOutOfStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#18221B]/45">
            <span className="rounded-full bg-white/95 px-3.5 py-1 text-xs font-bold text-[#18221B]">
              Stok Habis
            </span>
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <Link to={`/products/${product.id}`}>
          <h3 className="font-display line-clamp-1 text-lg font-bold tracking-tight text-[#18221B] transition-colors group-hover:text-[#1E4D2B]">
            {product.name}
          </h3>
        </Link>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-[#5A655D] tabular-nums">
            <Star
              className={`h-3.5 w-3.5 ${
                reviewStats.count > 0
                  ? 'fill-amber-400 text-amber-400'
                  : 'text-[#5A655D]/45'
              }`}
            />
            {reviewStats.count > 0 ? (
              <>
                <span className="text-[#18221B]">
                  {reviewStats.averageRating.toFixed(1)}
                </span>
                <span>({reviewStats.count})</span>
              </>
            ) : (
              <span>Belum ada ulasan</span>
            )}
          </span>

          {onOpenComments ? (
            <button
              type="button"
              onClick={handleOpenComments}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums transition-colors ${
                commentCount > 0
                  ? 'border-[#1E4D2B]/25 bg-[#EBF2EC] text-[#1E4D2B] hover:bg-[#1E4D2B] hover:text-white'
                  : 'border-[#E6E1D6] bg-[#F7F4EE] text-[#5A655D] hover:border-[#1E4D2B]/35 hover:bg-[#EBF2EC] hover:text-[#1E4D2B]'
              }`}
              aria-label={`Buka ${commentCount} komentar untuk ${product.name}`}
            >
              <MessageSquare className="h-3 w-3" />
              {commentCount} Komentar
            </button>
          ) : (
            <Link
              to={`/products/${product.id}#diskusi-produk`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums transition-colors ${
                commentCount > 0
                  ? 'border-[#1E4D2B]/25 bg-[#EBF2EC] text-[#1E4D2B] hover:bg-[#1E4D2B] hover:text-white'
                  : 'border-[#E6E1D6] bg-[#F7F4EE] text-[#5A655D] hover:border-[#1E4D2B]/35 hover:bg-[#EBF2EC] hover:text-[#1E4D2B]'
              }`}
            >
              <MessageSquare className="h-3 w-3" />
              {commentCount} Komentar
            </Link>
          )}
        </div>

        {product.description && (
          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#5A655D]">
            {product.description}
          </p>
        )}

        <dl className="mt-3.5 space-y-1.5 text-xs text-[#5A655D]">
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" />
            <dd className="truncate">
              <span className="font-medium text-[#18221B]">{farmLabel}</span>
              <span className="text-[#5A655D]/60"> · </span>
              <span>{locationLabel}</span>
            </dd>
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" />
            <dd className="truncate">
              {product.type === 'PRE_ORDER' ? (
                <>
                  Estimasi Panen:{' '}
                  <span className="font-semibold text-[#18221B] tabular-nums">
                    {formatHarvestDate(product.estimatedHarvest, 'monthYear')}
                  </span>
                </>
              ) : (
                <>
                  Status Panen:{' '}
                  <span className="font-semibold text-[#18221B] tabular-nums">
                    {product.estimatedHarvest
                      ? formatHarvestDate(product.estimatedHarvest, 'long')
                      : 'Panen Segar · Siap Diambil di Kebun'}
                  </span>
                </>
              )}
            </dd>
          </div>

          <div className="flex items-center justify-between pt-2">
            <div>
              <span className="block text-[11px] text-[#5A655D]">
                {product.type === 'PRE_ORDER' ? 'Harga / Slot' : 'Harga Satuan'}
              </span>
              <span className="text-base font-extrabold text-[#1E4D2B] tabular-nums">
                {formatRupiah(product.price)}
              </span>
              <span className="text-xs font-medium text-[#5A655D]"> / kg</span>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${
                isOutOfStock
                  ? 'bg-red-50 text-red-700'
                  : 'bg-[#EBF2EC] text-[#1E4D2B]'
              }`}
            >
              {isOutOfStock ? 'Habis' : `Stok: ${product.stock}`}
            </span>
          </div>
        </dl>

        {latestComment &&
          (onOpenComments ? (
            <button
              type="button"
              onClick={handleOpenComments}
              className="mt-3.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/80 px-3 py-2 text-left text-xs text-[#5A655D] transition-colors hover:border-[#1E4D2B]/30 hover:bg-[#EBF2EC]/60"
            >
              <p className="line-clamp-1">
                <span className="font-bold text-[#18221B]">
                  {latestComment.userName}:
                </span>{' '}
                “{latestComment.content}”
              </p>
            </button>
          ) : (
            <Link
              to={`/products/${product.id}#diskusi-produk`}
              className="mt-3.5 block w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/80 px-3 py-2 text-left text-xs text-[#5A655D] transition-colors hover:border-[#1E4D2B]/30 hover:bg-[#EBF2EC]/60"
            >
              <p className="line-clamp-1">
                <span className="font-bold text-[#18221B]">
                  {latestComment.userName}:
                </span>{' '}
                “{latestComment.content}”
              </p>
            </Link>
          ))}

        <div className="mt-auto pt-4">
          <Link
            to={`/products/${product.id}`}
            className={`block w-full rounded-full py-2.5 text-center text-sm font-semibold transition-colors ${
              isOutOfStock
                ? 'bg-[#EAE5DC] text-[#5A655D] hover:bg-[#E6E1D6]'
                : 'bg-[#1E4D2B] text-white hover:bg-[#163A20]'
            }`}
          >
            {isOutOfStock ? 'Lihat Detail' : typeMeta.ctaLabel}
          </Link>
        </div>
      </div>
    </article>
  );
}
