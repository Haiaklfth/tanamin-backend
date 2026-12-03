import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, MessageSquare, PackageCheck, Sprout, X } from 'lucide-react';
import { formatRupiah, getProductTypeMeta } from '../utils/productHelpers';
import ProductCommentsSection from './ProductCommentsSection';

export default function ProductCommentsModal({
  product,
  onClose,
  forceProductOwner = false,
  showDetailLink = true,
}) {
  useEffect(() => {
    if (!product) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const typeMeta = getProductTypeMeta(product.type);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18221B]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-comments-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E6E1D6] bg-white shadow-lg">
        <div className="flex items-start justify-between gap-4 border-b border-[#E6E1D6] bg-[#F7F4EE]/70 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-bold text-[#1E4D2B]">
                <MessageSquare className="h-3 w-3" />
                Komentar Komoditas
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E6E1D6] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#5A655D]">
                {product.type === 'PRE_ORDER' ? (
                  <Sprout className="h-3 w-3 text-[#1E4D2B]" />
                ) : (
                  <PackageCheck className="h-3 w-3 text-[#1E4D2B]" />
                )}
                {typeMeta.shortLabel}
              </span>
            </div>
            <h2
              id="product-comments-modal-title"
              className="font-display mt-1.5 truncate text-lg font-extrabold tracking-tight text-[#18221B] sm:text-xl"
            >
              {product.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5A655D]">
              <span className="font-bold text-[#1E4D2B] tabular-nums">
                {formatRupiah(product.price)} / kg
              </span>
              {showDetailLink && (
                <Link
                  to={`/products/${product.id}`}
                  onClick={onClose}
                  className="inline-flex items-center gap-1 font-bold text-[#1E4D2B] hover:underline"
                >
                  Lihat Detail Produk
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-xl border border-[#E6E1D6] bg-white p-2 text-[#5A655D] transition-colors hover:bg-[#F7F4EE] hover:text-[#18221B]"
            aria-label="Tutup modal komentar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <ProductCommentsSection
            product={product}
            forceProductOwner={forceProductOwner}
            compact
          />
        </div>
      </div>
    </div>
  );
}
