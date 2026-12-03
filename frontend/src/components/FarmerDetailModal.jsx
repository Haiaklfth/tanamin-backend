import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Calendar,
  MapPin,
  MessageCircle,
  MessageSquare,
  PackageCheck,
  Sprout,
  Star,
  Store,
  X,
} from 'lucide-react';
import FarmMapCard from './FarmMapCard';
import {
  formatHarvestDate,
  formatRupiah,
  getCommodityImage,
  getInitials,
  getProductTypeMeta,
} from '../utils/productHelpers';
import { getProductPhoto } from '../utils/mediaSync';

function formatReviewDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export default function FarmerDetailModal({ farmer, onClose }) {
  useEffect(() => {
    if (!farmer) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [farmer, onClose]);

  if (!farmer) return null;

  const initials = getInitials(farmer.farmName, farmer.farmerName);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18221B]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="farmer-detail-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[#E6E1D6] bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E6E1D6] bg-[#F7F4EE]/70 px-6 py-5">
          <div className="flex min-w-0 items-center gap-3.5">
            {farmer.avatarDataUrl ? (
              <img
                src={farmer.avatarDataUrl}
                alt={farmer.farmName}
                className="h-14 w-14 shrink-0 rounded-full border border-[#E6E1D6] object-cover"
              />
            ) : (
              <div className="font-display flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[#1E4D2B]/15 bg-[#EBF2EC] text-lg font-extrabold tracking-tight text-[#1E4D2B]">
                {initials}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="farmer-detail-modal-title"
                  className="font-display truncate text-xl font-extrabold tracking-tight text-[#18221B]"
                >
                  {farmer.farmName}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#1E4D2B]/15 bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-bold text-[#1E4D2B]">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  Mitra Terverifikasi
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5A655D]">
                <span className="inline-flex items-center gap-1 font-semibold text-[#18221B]">
                  <Store className="h-3.5 w-3.5 text-[#1E4D2B]" />
                  {farmer.farmerName}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#1E4D2B]" />
                  {farmer.location}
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
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E6E1D6] bg-white p-2 text-[#5A655D] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
            aria-label="Tutup detail petani"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/55 p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-bold text-[#18221B] tabular-nums border border-[#E6E1D6]">
                Total: {farmer.totalProductsCount} Komoditas
              </span>
              {farmer.preOrderProducts.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-3 py-1 font-bold text-[#1E4D2B] tabular-nums">
                  <Sprout className="h-3.5 w-3.5" />
                  {farmer.preOrderProducts.length} Titip Tanam
                </span>
              )}
              {farmer.readyStockProducts.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-3 py-1 font-bold text-[#1E4D2B] tabular-nums">
                  <PackageCheck className="h-3.5 w-3.5" />
                  {farmer.readyStockProducts.length} Stok Tersedia
                </span>
              )}
            </div>

            {farmer.whatsappUrl ? (
              <a
                href={farmer.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#163A20]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Hubungi WhatsApp
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-white px-4 py-2 text-xs font-semibold text-[#5A655D]"
              >
                <MessageCircle className="h-3.5 w-3.5 opacity-60" />
                Nomor WA Petani Belum Tersedia
              </button>
            )}
          </div>

          {farmer.bio && (
            <section>
              <h3 className="font-display text-sm font-extrabold tracking-tight text-[#18221B]">
                Tentang Kebun &amp; Catatan Pengambilan
              </h3>
              <p className="mt-1.5 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/45 p-4 text-sm leading-relaxed text-[#5A655D]">
                {farmer.bio}
              </p>
            </section>
          )}

          <section>
            <h3 className="font-display mb-2.5 text-sm font-extrabold tracking-tight text-[#18221B]">
              Lokasi Kebun &amp; Titik Pengambilan
            </h3>
            <FarmMapCard
              mode="preview"
              compact
              location={farmer.farmLocation}
              title={`Lokasi ${farmer.farmName}`}
            />
          </section>

          <section>
            <h3 className="font-display text-sm font-extrabold tracking-tight text-[#18221B]">
              Semua Komoditas Dijual ({farmer.products.length})
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {farmer.products.map((product) => {
                const typeMeta = getProductTypeMeta(product.type);
                const photoUrl =
                  getProductPhoto({
                    productId: product.id,
                    productName: product.name,
                    imageUrl: product.imageUrl,
                  }) || getCommodityImage(product.name, product.description);

                return (
                  <Link
                    key={product.id}
                    to={`/products/${product.id}`}
                    onClick={onClose}
                    className="group flex items-center gap-3 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/40 p-3 transition-colors hover:border-[#1E4D2B]/40 hover:bg-white"
                  >
                    <img
                      src={photoUrl}
                      alt={product.name}
                      onError={(event) => {
                        event.currentTarget.onerror = null;
                        event.currentTarget.src = '/images/sayuran.jpg';
                      }}
                      className="h-16 w-16 shrink-0 rounded-xl border border-[#E6E1D6] bg-[#EAE5DC] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.shortLabel}
                      </span>
                      <p className="font-display mt-1 truncate text-sm font-bold text-[#18221B] group-hover:text-[#1E4D2B]">
                        {product.name}
                      </p>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-xs tabular-nums">
                        <span className="font-extrabold text-[#1E4D2B]">
                          {formatRupiah(product.price)}
                        </span>
                        <span className="text-[#5A655D]">
                          Stok: {product.stock}
                        </span>
                      </div>
                      {product.type === 'PRE_ORDER' &&
                        product.estimatedHarvest && (
                          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#5A655D]">
                            <Calendar className="h-3 w-3 text-[#1E4D2B]" />
                            Panen{' '}
                            {formatHarvestDate(
                              product.estimatedHarvest,
                              'monthYear',
                            )}
                          </p>
                        )}
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#5A655D] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1E4D2B]" />
                  </Link>
                );
              })}
            </div>
          </section>

          <section>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-extrabold tracking-tight text-[#18221B]">
                Ulasan Pembeli ({farmer.reviewCount})
              </h3>
            </div>

            {farmer.reviews.length === 0 ? (
              <div className="mt-2.5 rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/55 px-4 py-6 text-center">
                <MessageSquare className="mx-auto h-6 w-6 text-[#1E4D2B]/45" />
                <p className="mt-2 text-xs font-medium text-[#5A655D]">
                  Belum ada ulasan pembeli untuk mitra petani ini.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {farmer.reviews.slice(0, 6).map((review, idx) => {
                  const score = Number(review.farmerRating ?? review.rating ?? 0);
                  const reviewedItemNames = Array.isArray(review.items)
                    ? review.items
                        .map((i) => i?.name)
                        .filter(Boolean)
                        .join(', ')
                    : review.productName || '';

                  return (
                    <div
                      key={`${review.orderId || 'rev'}-${idx}`}
                      className="rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/45 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#18221B]">
                            {review.reviewerName || 'Pembeli TANAMIN'}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-bold text-[#18221B] tabular-nums border border-[#E6E1D6]">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {score.toFixed(1)}
                          </span>
                        </div>
                        <span className="text-[#5A655D] tabular-nums">
                          {formatReviewDate(review.createdAt)}
                        </span>
                      </div>
                      {reviewedItemNames && (
                        <p className="mt-1 text-[11px] font-semibold text-[#1E4D2B]">
                          Komoditas: {reviewedItemNames}
                        </p>
                      )}
                      {review.comment && (
                        <p className="mt-1.5 text-xs leading-relaxed text-[#18221B]">
                          {review.comment}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
