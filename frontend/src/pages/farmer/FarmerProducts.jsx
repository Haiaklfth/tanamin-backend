import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  Minus,
  Package,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  Sprout,
  Trash2,
  X,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import PhotoPlaceholder from '../../components/PhotoPlaceholder';
import ProductCommentsModal from '../../components/ProductCommentsModal';
import {
  formatHarvestDate,
  formatRupiah,
  getProductTypeMeta,
} from '../../utils/productHelpers';
import {
  addPendingFarmerProduct,
  loadFarmerProfile,
  mergeFarmerProducts,
} from '../../utils/farmerHelpers';
import {
  COMMENTS_UPDATED_EVENT,
  PRODUCT_COMMENTS_STORAGE_KEY,
  getCommentCountByProduct,
} from '../../utils/commentSync';
import {
  GLOBAL_PRODUCT_MEDIA_KEY,
  MEDIA_UPDATED_EVENT,
  compressImageToDataUrl,
  getProductPhoto,
  saveProductPhoto,
} from '../../utils/mediaSync';
import {
  linkProductToFarmer,
  saveFarmLocation,
} from '../../utils/locationSync';
import { registerProductOwner } from '../../utils/ownershipSync';

const TYPE_TABS = [
  { key: 'ALL', label: 'Semua Produk' },
  { key: 'PRE_ORDER', label: 'Titip Tanam / Pre-Order' },
  { key: 'READY_STOCK', label: 'Ready Stock' },
];

const CATEGORY_OPTIONS = ['Sayuran', 'Buah', 'Beras & Palawija'];

const INITIAL_FORM = {
  name: '',
  category: 'Sayuran',
  type: 'READY_STOCK',
  price: '',
  stock: '',
  estimatedHarvest: '',
  description: '',
};

export default function FarmerProducts() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const photoInputRef = useRef(null);
  const replacePhotoInputRef = useRef(null);
  const replacePhotoTargetRef = useRef(null);

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeType, setActiveType] = useState('ALL');
  const [activeCategory, setActiveCategory] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  const [stockDrafts, setStockDrafts] = useState({});
  const [savingStockId, setSavingStockId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [photoPreview, setPhotoPreview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [toast, setToast] = useState(null);

  const [commentTargetProduct, setCommentTargetProduct] = useState(null);
  const [commentTick, setCommentTick] = useState(0);
  const [mediaTick, setMediaTick] = useState(0);
  const [compressingPhoto, setCompressingPhoto] = useState(false);

  useEffect(() => {
    const refreshComments = () => setCommentTick((tick) => tick + 1);
    const refreshMedia = () => setMediaTick((tick) => tick + 1);
    const handleStorage = (event) => {
      if (!event.key || event.key === PRODUCT_COMMENTS_STORAGE_KEY) {
        refreshComments();
      }
      if (!event.key || event.key === GLOBAL_PRODUCT_MEDIA_KEY) {
        refreshMedia();
      }
    };

    window.addEventListener(COMMENTS_UPDATED_EVENT, refreshComments);
    window.addEventListener(MEDIA_UPDATED_EVENT, refreshMedia);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(COMMENTS_UPDATED_EVENT, refreshComments);
      window.removeEventListener(MEDIA_UPDATED_EVENT, refreshMedia);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      const requestedType = searchParams.get('type');
      setForm((prev) => ({
        ...INITIAL_FORM,
        type:
          requestedType === 'PRE_ORDER' || requestedType === 'READY_STOCK'
            ? requestedType
            : prev.type,
      }));
      setPhotoPreview('');
      setFormError('');
      setModalOpen(true);

      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('action');
      nextParams.delete('type');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    setProducts([]);
    setStockDrafts({});

    if (!user?.id) {
      setLoading(false);
      return;
    }

    const currentProfile = loadFarmerProfile(user);

    try {
      const response = await api.get('/products');
      const apiProducts = Array.isArray(response.data?.data)
        ? response.data.data
        : [];
      const merged = mergeFarmerProducts(apiProducts, user, currentProfile);
      setProducts(merged.products);

      if (currentProfile?.farmName || user?.name) {
        merged.products.forEach((prod) => {
          linkProductToFarmer({
            productId: prod.id,
            productName: prod.name,
            farmerId: user.id,
            farmerProfileId:
              prod.farmerId || merged.knownFarmerId || currentProfile.farmerId,
            email: currentProfile.email || user.email,
            farmerName: currentProfile.name || user.name,
            farmName: currentProfile.farmName,
            address: currentProfile.location,
            whatsapp: currentProfile.whatsapp,
          });
        });
      }

      const drafts = {};
      merged.products.forEach((p) => {
        drafts[p.id] = String(p.stock ?? 0);
      });
      setStockDrafts(drafts);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Gagal mengambil daftar produk.'));
      const localOnly = mergeFarmerProducts([], user, currentProfile);
      setProducts(localOnly.products);
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.email, user?.name]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const counts = useMemo(() => {
    const preOrder = products.filter((p) => p.type === 'PRE_ORDER').length;
    const readyStock = products.filter((p) => p.type === 'READY_STOCK').length;
    return {
      ALL: products.length,
      PRE_ORDER: preOrder,
      READY_STOCK: readyStock,
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      const matchesType = activeType === 'ALL' || product.type === activeType;
      const matchesCat =
        activeCategory === 'Semua' || product.category === activeCategory;
      const matchesSearch =
        !query ||
        product.name?.toLowerCase().includes(query) ||
        product.description?.toLowerCase().includes(query);
      return matchesType && matchesCat && matchesSearch;
    });
  }, [products, activeType, activeCategory, searchQuery]);

  const handleOpenModal = () => {
    setForm(INITIAL_FORM);
    setPhotoPreview('');
    setFormError('');
    setModalOpen(true);
  };

  const handlePhotoChange = async (file) => {
    if (!file) return;
    setCompressingPhoto(true);
    setFormError('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoPreview(compressed);
    } catch {
      setFormError('Gagal memproses foto komoditas. Pastikan file berupa gambar JPG, PNG, atau WebP.');
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleTriggerReplacePhoto = (product) => {
    replacePhotoTargetRef.current = product;
    replacePhotoInputRef.current?.click();
  };

  const handleReplaceProductPhoto = async (file) => {
    const targetProduct = replacePhotoTargetRef.current;
    if (!file || !targetProduct) return;

    try {
      const compressed = await compressImageToDataUrl(file);
      saveProductPhoto({
        productId: targetProduct.id,
        productName: targetProduct.name,
        farmerId: user?.id,
        dataUrl: compressed,
      });
      setMediaTick((tick) => tick + 1);
      showToast(
        `Foto "${targetProduct.name}" berhasil diperbarui dan tersinkron ke Katalog, Admin, & Pembeli.`,
      );
    } catch {
      showToast('Gagal mengompres dan menyimpan foto produk.', 'error');
    } finally {
      replacePhotoTargetRef.current = null;
    }
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (formError) setFormError('');
  };

  const handleCreateProduct = async (event) => {
    event.preventDefault();
    setFormError('');

    if (!form.name.trim()) {
      setFormError('Nama komoditas wajib diisi.');
      return;
    }
    if (!form.price || Number(form.price) <= 0) {
      setFormError('Harga per satuan harus lebih dari Rp 0.');
      return;
    }
    if (
      form.stock === '' ||
      !Number.isInteger(Number(form.stock)) ||
      Number(form.stock) < 0
    ) {
      setFormError('Jumlah stok / slot harus berupa bilangan bulat minimal 0.');
      return;
    }
    if (form.type === 'PRE_ORDER' && !form.estimatedHarvest) {
      setFormError(
        'Estimasi tanggal panen wajib diisi untuk proyek Titip Tanam (Pre-Order).',
      );
      return;
    }
    if (!form.description.trim()) {
      setFormError('Deskripsi & informasi kualitas panen wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        price: Number(form.price),
        stock: Number(form.stock),
        type: form.type,
        estimatedHarvest: form.estimatedHarvest || null,
      };

      const response = await api.post('/products', payload);
      const created = response.data?.data;
      const createdId = created?.id || response.data?.id;
      const currentProfile = loadFarmerProfile(user);

      if (photoPreview) {
        saveProductPhoto({
          productId: createdId,
          productName: form.name.trim(),
          farmerId: user?.id,
          dataUrl: photoPreview,
        });
      }

      if (created) {
        registerProductOwner(createdId, user, {
          farmerProfileId: created.farmerId || currentProfile.farmerId,
          farmName: currentProfile.farmName,
        });
        addPendingFarmerProduct(user?.id, created, {
          category: form.category,
          localPhotoPreview: photoPreview,
        });
        linkProductToFarmer({
          productId: createdId,
          productName: form.name.trim(),
          farmerId: user?.id,
          farmerProfileId: created.farmerId || currentProfile.farmerId,
          email: currentProfile.email || user?.email,
          farmerName: currentProfile.name || user?.name,
          farmName: currentProfile.farmName,
          address: currentProfile.location,
          whatsapp: currentProfile.whatsapp,
        });
        saveFarmLocation({
          farmerId: user?.id,
          farmerProfileId: created.farmerId || currentProfile.farmerId,
          email: currentProfile.email || user?.email,
          farmerName: currentProfile.name || user?.name,
          farmName: currentProfile.farmName,
          address: currentProfile.location,
          whatsapp: currentProfile.whatsapp,
        });
      }

      setModalOpen(false);
      setForm(INITIAL_FORM);
      setPhotoPreview('');
      showToast(
        response.data?.message ||
          'Produk berhasil ditambahkan dan menunggu persetujuan Admin.',
      );
      await fetchProducts();
    } catch (err) {
      setFormError(
        getApiErrorMessage(err, 'Gagal menambahkan produk ke server.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStockInputChange = (productId, value) => {
    setStockDrafts((prev) => ({ ...prev, [productId]: value }));
  };

  const handleStepStock = (productId, delta) => {
    setStockDrafts((prev) => {
      const current = Number.parseInt(prev[productId] ?? '0', 10);
      const safeCurrent = Number.isNaN(current) ? 0 : current;
      const next = Math.max(0, safeCurrent + delta);
      return { ...prev, [productId]: String(next) };
    });
  };

  const handleSaveStock = async (product) => {
    const rawDraft = stockDrafts[product.id];
    const numericStock = Number(rawDraft);

    if (!Number.isInteger(numericStock) || numericStock < 0) {
      showToast('Stok harus berupa bilangan bulat minimal 0.', 'error');
      return;
    }

    setSavingStockId(product.id);
    try {
      const response = await api.patch(`/farmer/products/${product.id}/stock`, {
        stock: numericStock,
      });
      const updated = response.data?.data;

      setProducts((prev) =>
        prev.map((item) =>
          item.id === product.id
            ? { ...item, stock: updated?.stock ?? numericStock }
            : item,
        ),
      );
      showToast(
        response.data?.message ||
          `Stok "${product.name}" berhasil diperbarui menjadi ${numericStock} kg.`,
      );
    } catch (err) {
      showToast(
        getApiErrorMessage(err, 'Gagal memperbarui stok produk.'),
        'error',
      );
    } finally {
      setSavingStockId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {toast && (
        <div
          role="status"
          className={`fixed right-5 bottom-5 z-50 flex max-w-md items-start gap-3 rounded-2xl border px-5 py-4 text-sm shadow-md ${
            toast.type === 'error'
              ? 'border-red-200 bg-red-600 text-white'
              : 'border-[#1E4D2B] bg-[#1E4D2B] text-white'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#EBF2EC]" />
          )}
          <p className="font-medium leading-relaxed">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 rounded-lg p-0.5 text-white/80 hover:bg-white/15 hover:text-white"
            aria-label="Tutup notifikasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#18221B] sm:text-3xl">
            Produk Saya
          </h1>
          <p className="mt-1 text-sm text-[#5A655D]">
            Kelola hasil tani siap jual, proyek Titip Tanam, dan pembaruan stok
            secara langsung.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={fetchProducts}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-white px-4 py-2.5 text-xs font-bold text-[#18221B] hover:border-[#1E4D2B] hover:text-[#1E4D2B]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </button>
          <button
            type="button"
            onClick={handleOpenModal}
            className="inline-flex items-center gap-2 rounded-full bg-[#1E4D2B] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#163A20]"
          >
            <Plus className="h-4 w-4" />
            Tambah Produk Baru
          </button>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="flex flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Filter tipe produk petani"
          >
            {TYPE_TABS.map((tab) => {
              const active = activeType === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveType(tab.key)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
                    active
                      ? 'bg-[#1E4D2B] text-white shadow-xs'
                      : 'bg-[#EBF2EC] text-[#1E4D2B] hover:bg-[#1E4D2B]/15'
                  }`}
                >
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

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A655D]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari komoditas..."
              className="w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/60 py-2 pr-9 pl-10 text-sm text-[#18221B] placeholder:text-[#5A655D]/70 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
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

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E6E1D6] pt-3.5">
          {['Semua', ...CATEGORY_OPTIONS].map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#1E4D2B] text-white'
                    : 'border border-[#E6E1D6] bg-[#F7F4EE] text-[#5A655D] hover:border-[#1E4D2B]/40 hover:text-[#1E4D2B]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchProducts}
            className="rounded-full bg-[#1E4D2B] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#163A20]"
          >
            Coba Lagi
          </button>
        </div>
      )}

      <div className="mt-7">
        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-xs"
              >
                <div className="h-44 animate-pulse rounded-xl bg-[#EAE5DC]" />
                <div className="mt-4 h-5 w-2/3 animate-pulse rounded bg-[#EAE5DC]" />
                <div className="mt-2 h-3.5 w-full animate-pulse rounded bg-[#F7F4EE]" />
                <div className="mt-4 h-10 w-full animate-pulse rounded-xl bg-[#EBF2EC]" />
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#E6E1D6] bg-white px-6 py-16 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
              <Package className="h-6 w-6" />
            </div>
            <h2 className="font-display mt-4 text-lg font-extrabold tracking-tight text-[#18221B]">
              {products.length === 0
                ? 'Belum Ada Produk di Lahan Anda'
                : 'Tidak Ada Produk yang Cocok'}
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[#5A655D]">
              {products.length === 0
                ? 'Anda belum menambahkan produk apapun. Mulai tambahkan hasil tani atau proyek Titip Tanam pertama Anda.'
                : 'Coba ubah filter tipe, kategori, atau kata kunci pencarian Anda.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {products.length === 0 ? (
                <button
                  type="button"
                  onClick={handleOpenModal}
                  className="inline-flex items-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#163A20]"
                >
                  <Plus className="h-4 w-4" />
                  Tambah Produk Baru
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActiveType('ALL');
                    setActiveCategory('Semua');
                    setSearchQuery('');
                  }}
                  className="rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#163A20]"
                >
                  Reset Filter
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => {
              const typeMeta = getProductTypeMeta(product.type);
              const isApproved = product.status === 'APPROVED';
              const draftStock = stockDrafts[product.id] ?? String(product.stock ?? 0);
              const isDirty = Number(draftStock) !== Number(product.stock);
              const isSaving = savingStockId === product.id;
              const productCommentCount =
                commentTick >= 0 ? getCommentCountByProduct(product.id) : 0;
              const syncedPhoto =
                mediaTick >= 0
                  ? getProductPhoto({
                      productId: product.id,
                      productName: product.name,
                      imageUrl: product.imageUrl || product.localPhotoPreview,
                    })
                  : null;

              return (
                <article
                  key={product.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white shadow-xs transition-colors hover:border-[#1E4D2B]/30"
                >
                  <div className="relative p-3 pb-0">
                    {syncedPhoto ? (
                      <img
                        src={syncedPhoto}
                        alt={product.name}
                        className="h-44 w-full rounded-xl border border-[#E6E1D6] object-cover"
                      />
                    ) : (
                      <PhotoPlaceholder
                        tone={product.type === 'PRE_ORDER' ? 'green' : 'warm'}
                        icon={product.type === 'PRE_ORDER' ? 'sprout' : 'wheat'}
                        label={product.name}
                        className="h-44 w-full rounded-xl"
                        iconClassName="h-8 w-8"
                      />
                    )}
                    <span
                      className={`absolute top-5 right-5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        isApproved
                          ? 'bg-[#1E4D2B] text-white'
                          : 'border border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {isApproved ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <Clock className="h-3 w-3" />
                      )}
                      {isApproved
                        ? 'Aktif (Disetujui)'
                        : 'Menunggu Persetujuan Admin'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleTriggerReplacePhoto(product)}
                      className="absolute right-5 bottom-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-white/95 px-3 py-1 text-[11px] font-bold text-[#1E4D2B] shadow-xs backdrop-blur-xs transition-colors hover:bg-[#1E4D2B] hover:text-white"
                    >
                      <Camera className="h-3 w-3" />
                      {syncedPhoto ? 'Ganti Foto' : 'Unggah Foto'}
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-bold text-[#1E4D2B]">
                        {product.type === 'PRE_ORDER' ? (
                          <Sprout className="h-3 w-3" />
                        ) : (
                          <PackageCheck className="h-3 w-3" />
                        )}
                        {typeMeta.shortLabel}
                      </span>
                      <span className="text-[11px] font-semibold text-[#5A655D]">
                        {product.category || 'Sayuran'}
                      </span>
                    </div>

                    <h2 className="font-display mt-2.5 line-clamp-1 text-lg font-extrabold tracking-tight text-[#18221B]">
                      {product.name}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#5A655D]">
                      {product.description}
                    </p>

                    <div className="mt-3.5 space-y-1.5 text-xs text-[#5A655D]">
                      <p className="flex items-center gap-1.5 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-[#1E4D2B]" />
                        {product.type === 'PRE_ORDER'
                          ? `Estimasi Panen: ${formatHarvestDate(product.estimatedHarvest, 'long')}`
                          : product.estimatedHarvest
                            ? `Panen: ${formatHarvestDate(product.estimatedHarvest, 'long')}`
                            : 'Siap Panen & Kirim'}
                      </p>
                      <div className="flex items-baseline justify-between pt-1">
                        <span className="font-display text-lg font-extrabold text-[#1E4D2B] tabular-nums">
                          {formatRupiah(product.price)}
                          <span className="font-sans text-xs font-medium text-[#5A655D]">
                            {' '}
                            / kg
                          </span>
                        </span>
                        <span className="rounded-full bg-[#F7F4EE] px-2.5 py-0.5 text-xs font-bold text-[#18221B] tabular-nums">
                          Stok: {product.stock} kg
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-[#E6E1D6] pt-4">
                      {isApproved ? (
                        <div>
                          <p className="text-[11px] font-semibold text-[#5A655D]">
                            Update Stok Cepat (kg / slot)
                          </p>
                          <div className="mt-2 flex items-center gap-2">
                            <div className="inline-flex items-center rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]">
                              <button
                                type="button"
                                onClick={() => handleStepStock(product.id, -1)}
                                disabled={isSaving || Number(draftStock) <= 0}
                                className="p-2 text-[#18221B] hover:text-[#1E4D2B] disabled:opacity-40"
                                aria-label="Kurangi stok"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <input
                                type="number"
                                min="0"
                                value={draftStock}
                                onChange={(e) =>
                                  handleStockInputChange(
                                    product.id,
                                    e.target.value,
                                  )
                                }
                                aria-label={`Stok ${product.name}`}
                                className="w-16 bg-transparent text-center text-xs font-extrabold text-[#18221B] tabular-nums focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleStepStock(product.id, 1)}
                                disabled={isSaving}
                                className="p-2 text-[#18221B] hover:text-[#1E4D2B] disabled:opacity-40"
                                aria-label="Tambah stok"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <button
                              type="button"
                              disabled={isSaving || !isDirty}
                              onClick={() => handleSaveStock(product)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#163A20] disabled:cursor-not-allowed disabled:bg-[#EAE5DC] disabled:text-[#5A655D]"
                            >
                              {isSaving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              {isSaving ? 'Menyimpan...' : 'Simpan Stok'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                          Menunggu kurasi Admin. Kontrol ubah stok akan aktif
                          otomatis setelah produk disetujui.
                        </div>
                      )}

                      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#E6E1D6] pt-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                            productCommentCount > 0
                              ? 'border border-[#1E4D2B]/20 bg-[#EBF2EC] text-[#1E4D2B]'
                              : 'border border-[#E6E1D6] bg-[#F7F4EE] text-[#5A655D]'
                          }`}
                        >
                          <MessageSquare className="h-3 w-3" />
                          {productCommentCount} Komentar
                        </span>
                        <button
                          type="button"
                          onClick={() => setCommentTargetProduct(product)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#1E4D2B] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          Lihat &amp; Balas Komentar
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18221B]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-product-modal-title"
          onClick={() => !submitting && setModalOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-md sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E1D6] pb-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF2EC] px-3 py-1 text-xs font-bold text-[#1E4D2B]">
                  <Sprout className="h-3.5 w-3.5" />
                  Katalog Mitra Petani
                </span>
                <h2
                  id="add-product-modal-title"
                  className="font-display mt-2 text-xl font-extrabold tracking-tight text-[#18221B] sm:text-2xl"
                >
                  Tambah Produk Baru
                </h2>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-[#E6E1D6] p-1.5 text-[#5A655D] hover:bg-[#F7F4EE]"
                aria-label="Tutup modal tambah produk"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form
              onSubmit={handleCreateProduct}
              className="mt-5 space-y-4"
              noValidate
            >
              <div>
                <label className="block text-sm font-semibold text-[#5A655D]">
                  Tipe Penawaran
                </label>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  {[
                    {
                      value: 'READY_STOCK',
                      label: 'Ready Stock',
                      desc: 'Panen segar, siap diambil di kebun',
                    },
                    {
                      value: 'PRE_ORDER',
                      label: 'Titip Tanam (Pre-Order)',
                      desc: 'Kontrak tanam hingga panen',
                    },
                  ].map((option) => {
                    const selected = form.type === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, type: option.value }))
                        }
                        className={`rounded-2xl border p-3.5 text-left transition-colors ${
                          selected
                            ? 'border-[#1E4D2B] bg-[#EBF2EC]'
                            : 'border-[#E6E1D6] bg-[#F7F4EE]/50 hover:border-[#1E4D2B]/40'
                        }`}
                      >
                        <p className="text-sm font-bold text-[#18221B]">
                          {option.label}
                        </p>
                        <p className="mt-0.5 text-xs text-[#5A655D]">
                          {option.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="farmer-prod-name"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Nama Komoditas
                  </label>
                  <input
                    id="farmer-prod-name"
                    name="name"
                    type="text"
                    required
                    value={form.name}
                    onChange={handleFormChange}
                    placeholder="Contoh: Cabai Merah Keriting Organik"
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="farmer-prod-category"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Kategori
                  </label>
                  <select
                    id="farmer-prod-category"
                    name="category"
                    value={form.category}
                    onChange={handleFormChange}
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  >
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="farmer-prod-price"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Harga per Satuan (Rp)
                  </label>
                  <input
                    id="farmer-prod-price"
                    name="price"
                    type="number"
                    min="1"
                    required
                    value={form.price}
                    onChange={handleFormChange}
                    placeholder="25000"
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] tabular-nums placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="farmer-prod-stock"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Jumlah Stok / Slot
                  </label>
                  <input
                    id="farmer-prod-stock"
                    name="stock"
                    type="number"
                    min="0"
                    required
                    value={form.stock}
                    onChange={handleFormChange}
                    placeholder="20"
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] tabular-nums placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="farmer-prod-harvest"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Estimasi Panen{' '}
                    {form.type === 'PRE_ORDER' ? '(Wajib)' : '(Opsional)'}
                  </label>
                  <input
                    id="farmer-prod-harvest"
                    name="estimatedHarvest"
                    type="date"
                    required={form.type === 'PRE_ORDER'}
                    value={form.estimatedHarvest}
                    onChange={handleFormChange}
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] tabular-nums focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="farmer-prod-desc"
                  className="block text-sm font-semibold text-[#5A655D]"
                >
                  Deskripsi &amp; Info Kualitas Panen
                </label>
                <textarea
                  id="farmer-prod-desc"
                  name="description"
                  rows={3}
                  required
                  value={form.description}
                  onChange={handleFormChange}
                  placeholder="Jelaskan varietas, metode budidaya, perkiraan bobot per slot/kg, dan jadwal pengambilan di kebun..."
                  className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#5A655D]">
                  Preview Foto Komoditas (Opsional)
                </label>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    handlePhotoChange(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {compressingPhoto ? (
                  <div className="mt-2 flex items-center justify-center gap-2 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE] px-5 py-6 text-xs font-semibold text-[#1E4D2B]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Mengompres foto agar ringan &amp; tersinkron otomatis...
                  </div>
                ) : !photoPreview ? (
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="mt-2 flex w-full items-center justify-center gap-3 rounded-2xl border border-dashed border-[#E6E1D6] bg-[#EAE5DC]/60 px-5 py-5 text-left transition-colors hover:border-[#1E4D2B] hover:bg-[#E6EDE8]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#1E4D2B]">
                      <Camera className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#18221B]">
                        Pilih Foto Komoditas / Lahan
                      </p>
                      <p className="text-xs text-[#5A655D]">
                        Slot pratinjau lokal sementara (JPG, PNG, WebP)
                      </p>
                    </div>
                  </button>
                ) : (
                  <div className="mt-2 flex items-center gap-4 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE] p-3">
                    <img
                      src={photoPreview}
                      alt="Preview komoditas"
                      className="h-20 w-24 rounded-xl border border-[#E6E1D6] object-cover"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        className="rounded-lg border border-[#1E4D2B] bg-white px-3 py-1.5 text-xs font-semibold text-[#1E4D2B]"
                      >
                        Ganti Foto
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotoPreview('')}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse justify-end gap-3 border-t border-[#E6E1D6] pt-4 sm:flex-row">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="rounded-full border border-[#E6E1D6] px-6 py-2.5 text-sm font-bold text-[#18221B] hover:bg-[#F7F4EE]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1E4D2B] px-7 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#163A20] disabled:opacity-65"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'Mengirim Produk...' : 'Simpan & Ajukan Produk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <input
        ref={replacePhotoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          handleReplaceProductPhoto(e.target.files?.[0]);
          e.target.value = '';
        }}
        className="hidden"
      />

      <ProductCommentsModal
        product={commentTargetProduct}
        onClose={() => setCommentTargetProduct(null)}
        forceProductOwner
        showDetailLink={false}
      />
    </div>
  );
}
