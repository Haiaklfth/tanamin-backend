import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  Sprout,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import PhotoPlaceholder from '../../components/PhotoPlaceholder';
import FarmerDeliveryControls, {
  DeliveryStatusPill,
} from '../../components/FarmerDeliveryControls';
import {
  formatHarvestDate,
  formatPickupSchedule,
} from '../../utils/productHelpers';
import {
  CROP_PROGRESS_STORAGE_KEY,
  CROP_PROGRESS_UPDATED_EVENT,
  loadCropProgressLogs,
  loadFarmerProfile,
  saveCropProgressLog,
} from '../../utils/farmerHelpers';
import {
  MEDIA_UPDATED_EVENT,
  compressImageToDataUrl,
  getProductPhoto,
  getProgressPhoto,
  saveProgressPhoto,
} from '../../utils/mediaSync';
import {
  LOCATION_UPDATED_EVENT,
  SYNCED_ORDERS_KEY,
} from '../../utils/locationSync';
import { isProductOwnedByUser } from '../../utils/ownershipSync';
import {
  DELIVERY_TRACKING_UPDATED_EVENT,
  ORDER_STATUS,
  ORDER_SYNC_UPDATED_EVENT,
  PAYMENT_STATUS,
  advanceFarmerOrderStatus,
  getFarmerVerifiedOrders,
  markPreOrderOrdersReadyByFarmer,
  matchVerifiedOrdersForProduct,
  parseOrderShipping,
} from '../../utils/orderSync';
import {
  WA_TEMPLATE_TYPES,
  buildWhatsAppUrl,
  getCustomerPhone,
} from '../../utils/whatsappSync';

const INITIAL_VISIBLE_BUYERS = 3;
const INITIAL_VISIBLE_LOGS = 4;

const PLANT_CONDITIONS = [
  {
    value: 'Tumbuh Baik & Subur',
    recommendedPercent: 35,
    hint: 'Fase vegetatif sehat, daun hijau segar',
  },
  {
    value: 'Mulai Berbunga',
    recommendedPercent: 60,
    hint: 'Bunga mulai muncul merata di petak lahan',
  },
  {
    value: 'Mulai Berbuah',
    recommendedPercent: 80,
    hint: 'Buah/umbi mulai membesar optimal',
  },
  {
    value: 'Siap Panen',
    recommendedPercent: 100,
    hint: 'Komoditas matang dan siap jadwal panen',
  },
];

function formatShortOrderCode(orderId) {
  const str = String(orderId || '').trim();
  if (!str) return '#-';
  return str.length > 6 ? `#...${str.slice(-6)}` : `#${str}`;
}

export default function FarmerProgress() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const focusedProductId = searchParams.get('productId') || '';
  const photoInputRef = useRef(null);
  const timelineTopRef = useRef(null);

  const [profile, setProfile] = useState(() => loadFarmerProfile(user));
  const [approvedOwnedPreOrders, setApprovedOwnedPreOrders] = useState([]);
  const [verifiedOrders, setVerifiedOrders] = useState(() =>
    getFarmerVerifiedOrders(user, loadFarmerProfile(user)),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [syncTick, setSyncTick] = useState(0);

  const [expandedBuyersByProject, setExpandedBuyersByProject] = useState({});
  const [visibleLogCount, setVisibleLogCount] = useState(INITIAL_VISIBLE_LOGS);

  const [editingProjectId, setEditingProjectId] = useState('');
  const [condition, setCondition] = useState(PLANT_CONDITIONS[0].value);
  const [percentage, setPercentage] = useState(35);
  const [note, setNote] = useState('');
  const [photoPreview, setPhotoPreview] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    setApprovedOwnedPreOrders([]);
    setEditingProjectId('');

    if (!user?.id) {
      setVerifiedOrders([]);
      setLoading(false);
      return;
    }

    const currentProfile = loadFarmerProfile(user);
    setProfile(currentProfile);
    setVerifiedOrders(getFarmerVerifiedOrders(user, currentProfile));

    try {
      const response = await api.get('/products');
      const apiProducts = Array.isArray(response.data?.data)
        ? response.data.data
        : [];

      const ownedApprovedPreOrders = apiProducts.filter(
        (product) =>
          product &&
          product.type === 'PRE_ORDER' &&
          (!product.status || product.status === 'APPROVED') &&
          isProductOwnedByUser(product, user, currentProfile),
      );

      setApprovedOwnedPreOrders(ownedApprovedPreOrders);
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'Gagal memuat proyek Titip Tanam dari server.'),
      );
      setApprovedOwnedPreOrders([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.email, user?.name]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    const refreshVerifiedOrders = () => {
      if (!user?.id) {
        setVerifiedOrders([]);
        return;
      }
      const currentProfile = loadFarmerProfile(user);
      setProfile(currentProfile);
      setVerifiedOrders(getFarmerVerifiedOrders(user, currentProfile));
      setSyncTick((t) => t + 1);
    };

    const onStorage = (event) => {
      if (
        !event.key ||
        event.key === SYNCED_ORDERS_KEY ||
        event.key === CROP_PROGRESS_STORAGE_KEY
      ) {
        refreshVerifiedOrders();
      }
    };

    window.addEventListener(ORDER_SYNC_UPDATED_EVENT, refreshVerifiedOrders);
    window.addEventListener(
      DELIVERY_TRACKING_UPDATED_EVENT,
      refreshVerifiedOrders,
    );
    window.addEventListener(LOCATION_UPDATED_EVENT, refreshVerifiedOrders);
    window.addEventListener(MEDIA_UPDATED_EVENT, refreshVerifiedOrders);
    window.addEventListener(CROP_PROGRESS_UPDATED_EVENT, refreshVerifiedOrders);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(
        ORDER_SYNC_UPDATED_EVENT,
        refreshVerifiedOrders,
      );
      window.removeEventListener(
        DELIVERY_TRACKING_UPDATED_EVENT,
        refreshVerifiedOrders,
      );
      window.removeEventListener(LOCATION_UPDATED_EVENT, refreshVerifiedOrders);
      window.removeEventListener(MEDIA_UPDATED_EVENT, refreshVerifiedOrders);
      window.removeEventListener(
        CROP_PROGRESS_UPDATED_EVENT,
        refreshVerifiedOrders,
      );
      window.removeEventListener('storage', onStorage);
    };
  }, [user?.id, user?.email]);

  const activeProjects = useMemo(() => {
    const activeVerifiedOnly = verifiedOrders.filter(
      (order) =>
        order.paymentStatus === PAYMENT_STATUS.APPROVED &&
        order.orderStatus !== ORDER_STATUS.COMPLETED &&
        order.status !== ORDER_STATUS.COMPLETED,
    );

    return approvedOwnedPreOrders
      .map((product) => {
        const match = matchVerifiedOrdersForProduct(activeVerifiedOnly, product);
        if (match.activeOrders.length === 0) return null;

        const readyOrders = match.activeOrders.filter(
          (order) => order.orderStatus === ORDER_STATUS.SIAP_DIAMBIL,
        );
        const waitingBuyerOrders = match.activeOrders.filter(
          (order) =>
            order.orderStatus === ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI,
        );
        const processingOrders = match.activeOrders.filter(
          (order) => order.orderStatus === ORDER_STATUS.PERLU_DIPROSES,
        );

        return {
          ...product,
          status: 'APPROVED',
          activeOrders: match.activeOrders,
          activeOrderCount: match.activeOrders.length,
          readyOrders,
          waitingBuyerOrders,
          processingOrders,
          allOrdersWaitingBuyer:
            waitingBuyerOrders.length === match.activeOrders.length,
          totalBookedSlots: match.totalBookedSlots,
        };
      })
      .filter(Boolean);
  }, [approvedOwnedPreOrders, verifiedOrders]);

  useEffect(() => {
    if (!loading && focusedProductId && activeProjects.length > 0) {
      const targetEl = document.getElementById(
        `farmer-progress-card-${focusedProductId}`,
      );
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [loading, focusedProductId, activeProjects]);

  const progressLogs = useMemo(() => {
    if (!user?.id || activeProjects.length === 0) return [];
    const activeIds = new Set(activeProjects.map((item) => String(item.id)));
    return loadCropProgressLogs(user.id, activeIds, { includeArchived: false });
  }, [user?.id, activeProjects, syncTick]);

  const displayedLogs = useMemo(
    () => progressLogs.slice(0, visibleLogCount),
    [progressLogs, visibleLogCount],
  );
  const remainingLogsCount = Math.max(0, progressLogs.length - visibleLogCount);

  const latestProgressByProject = useMemo(() => {
    const map = new Map();
    progressLogs.forEach((log) => {
      if (log.productId && !map.has(log.productId)) {
        map.set(log.productId, log);
      }
    });
    return map;
  }, [progressLogs]);

  const filteredProjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return activeProjects;
    return activeProjects.filter(
      (project) =>
        project.name?.toLowerCase().includes(query) ||
        project.activeOrders.some(
          (order) =>
            order.customerName?.toLowerCase().includes(query) ||
            String(order.id).toLowerCase().includes(query),
        ),
    );
  }, [activeProjects, searchQuery]);

  const activeEditingProject = useMemo(
    () => activeProjects.find((p) => p.id === editingProjectId) || null,
    [activeProjects, editingProjectId],
  );

  useEffect(() => {
    if (
      editingProjectId &&
      (!activeEditingProject || activeEditingProject.allOrdersWaitingBuyer)
    ) {
      setEditingProjectId('');
    }
  }, [editingProjectId, activeEditingProject]);

  const handleOpenUpdateForm = (project) => {
    if (project.allOrdersWaitingBuyer) return;
    const latest = latestProgressByProject.get(project.id);
    setEditingProjectId(project.id);
    setCondition(latest?.condition || PLANT_CONDITIONS[0].value);
    setPercentage(latest?.percentage ?? 35);
    setNote('');
    setPhotoPreview('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePhotoUpload = async (file) => {
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoPreview(compressed);
    } catch {
      showToast('Gagal memproses foto dokumentasi kebun.');
    }
  };

  const handleSaveProgress = async (event) => {
    event.preventDefault();
    if (!activeEditingProject) return;

    const effectivePercent =
      condition === 'Siap Panen' ? 100 : Number(percentage);
    const isNowHarvestReady =
      effectivePercent >= 100 || condition === 'Siap Panen';

    const progressId = `prog-${Date.now()}`;
    if (photoPreview) {
      saveProgressPhoto(progressId, photoPreview);
    }

    const activeOrderIds = activeEditingProject.activeOrders.map((o) =>
      String(o.id),
    );

    if (activeOrderIds.length > 0) {
      const report = {
        id: progressId,
        condition,
        percentage: effectivePercent,
        note: note.trim() || `Pembaruan kondisi lahan: ${condition}.`,
        createdAt: new Date().toISOString(),
      };
      try {
        const results = await Promise.allSettled(
          activeOrderIds.map((orderId) =>
            api.patch(`/orders/${encodeURIComponent(orderId)}/farmer-update`, { report }),
          ),
        );
        if (results.some((result) => result.status === 'rejected')) {
          showToast('Laporan belum tersimpan ke server. Periksa koneksi lalu coba lagi.');
          return;
        }
      } catch {
        showToast('Laporan belum tersimpan ke server. Periksa koneksi lalu coba lagi.');
        return;
      }
    }

    const newEntry = {
      id: progressId,
      farmerUserId: user?.id,
      productId: activeEditingProject.id,
      productName: activeEditingProject.name,
      orderId: activeOrderIds.length === 1 ? activeOrderIds[0] : null,
      activeOrderIds,
      condition,
      percentage: effectivePercent,
      note: note.trim() || `Pembaruan kondisi lahan: ${condition}.`,
      photoPreview: '',
      hasPhoto: Boolean(photoPreview),
      archived: false,
      createdAt: new Date().toISOString(),
    };

    saveCropProgressLog(newEntry);

    let promotedCount = 0;
    if (isNowHarvestReady) {
      const promotedIds = markPreOrderOrdersReadyByFarmer(
        activeEditingProject,
        user,
        profile,
      );
      promotedCount = promotedIds.length;
    }

    setVerifiedOrders(getFarmerVerifiedOrders(user, profile));
    setSyncTick((t) => t + 1);
    setNote('');
    setPhotoPreview('');

    if (isNowHarvestReady) {
      setEditingProjectId('');
      showToast(
        promotedCount > 0
          ? `Progres "${activeEditingProject.name}" mencapai 100% (Siap Panen)! ${promotedCount} pesanan pembeli kini siap diproses pengambilan atau pengantarannya.`
          : `Progres "${activeEditingProject.name}" mencapai 100% (Siap Panen). Anda kini dapat memproses pengambilan atau pengantaran pembeli.`,
      );
    } else {
      showToast(
        `Riwayat progres "${activeEditingProject.name}" (${effectivePercent}%) berhasil disimpan.`,
      );
    }
  };

  const handleConfirmPickedUpByBuyer = (order, projectName, isDelivery = false) => {
    if (order.orderStatus !== ORDER_STATUS.SIAP_DIAMBIL) return;
    const currentProfile = loadFarmerProfile(user);
    const updated = advanceFarmerOrderStatus(order.id, user, currentProfile);
    if (!updated) return;

    setVerifiedOrders(getFarmerVerifiedOrders(user, currentProfile));
    setSyncTick((t) => t + 1);
    showToast(
      isDelivery
        ? `Panen pesanan ${formatShortOrderCode(order.id)} (${projectName}) ditandai sudah dikirim / tiba. Menunggu konfirmasi penerimaan di akun Pembeli.`
        : `Panen pesanan ${formatShortOrderCode(order.id)} (${projectName}) ditandai sudah diambil pembeli. Menunggu konfirmasi penerimaan di akun Pembeli.`,
    );
  };

  const buildProgressWhatsAppUrl = () => {
    if (!activeEditingProject) return '';
    const farmLabel = profile.farmName || `Kebun ${user?.name || 'Mitra'}`;
    const firstOrder = activeEditingProject.activeOrders?.[0] || null;
    const customerPhone = getCustomerPhone({
      customerId: firstOrder?.customerId,
      order: firstOrder,
    });
    if (!customerPhone) return '';

    const message = [
      `Halo Kak ${firstOrder?.customerName || 'Pembeli'},`,
      `Berikut laporan progres terbaru untuk proyek *${activeEditingProject.name}* (${farmLabel}):`,
      `• Kondisi Tanaman: *${condition}*`,
      `• Persentase Pertumbuhan: *${percentage}%*`,
      activeEditingProject.estimatedHarvest
        ? `• Estimasi Panen: ${formatHarvestDate(activeEditingProject.estimatedHarvest, 'long')}`
        : null,
      note.trim() ? `• Catatan Kebun: ${note.trim()}` : null,
      '',
      'Terima kasih telah mendukung petani lokal melalui TANAMIN.',
    ]
      .filter(Boolean)
      .join('\n');

    return `https://wa.me/${customerPhone}?text=${encodeURIComponent(message)}`;
  };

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

      {activeEditingProject ? (
        <div>
          <button
            type="button"
            onClick={() => setEditingProjectId('')}
            className="inline-flex items-center gap-2 rounded-full border border-[#E6E1D6] bg-white px-4 py-2 text-xs font-bold text-[#18221B] transition-colors hover:border-[#1E4D2B] hover:text-[#1E4D2B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Daftar Progres
          </button>

          <div className="mt-5 border-b border-[#E6E1D6] pb-4">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#18221B] sm:text-3xl">
              Perbarui Progres Tanam
            </h1>
            <p className="mt-1 text-sm text-[#5A655D]">
              Kirim kabar perkembangan tanaman khusus untuk proyek Titip Tanam
              yang pembayarannya sudah terverifikasi Admin. Saat progres
              mencapai <strong>100% (Siap Panen)</strong>, pesanan pembeli siap
              diproses untuk pengambilan atau pengantaran.
            </p>
          </div>

          <form
            onSubmit={handleSaveProgress}
            className="mt-6 space-y-6 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs sm:p-8"
          >
            <div>
              <label
                htmlFor="progress-project-select"
                className="block text-sm font-semibold text-[#5A655D]"
              >
                Proyek Titip Tanam Aktif
              </label>
              <select
                id="progress-project-select"
                value={editingProjectId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const latest = latestProgressByProject.get(nextId);
                  setEditingProjectId(nextId);
                  setCondition(latest?.condition || PLANT_CONDITIONS[0].value);
                  setPercentage(latest?.percentage ?? 35);
                }}
                className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/60 px-4 py-2.5 text-sm font-semibold text-[#18221B] focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
              >
                {activeProjects
                  .filter((p) => !p.allOrdersWaitingBuyer)
                  .map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name} ({project.activeOrderCount} Pesanan Aktif ·{' '}
                      {project.totalBookedSlots} Slot Terpesan)
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <p className="font-display text-base font-bold tracking-tight text-[#18221B]">
                Kondisi Tanaman Saat Ini
              </p>
              <div
                className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
                role="radiogroup"
                aria-label="Kondisi tanaman saat ini"
              >
                {PLANT_CONDITIONS.map((item) => {
                  const selected = condition === item.value;
                  return (
                    <label
                      key={item.value}
                      className={`flex cursor-pointer flex-col rounded-2xl border p-4 transition-colors ${
                        selected
                          ? 'border-[#1E4D2B] bg-[#EBF2EC]'
                          : 'border-[#E6E1D6] bg-[#F7F4EE]/50 hover:border-[#1E4D2B]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#18221B]">
                          {item.value}
                        </span>
                        <input
                          type="radio"
                          name="plantCondition"
                          value={item.value}
                          checked={selected}
                          onChange={() => {
                            setCondition(item.value);
                            setPercentage(item.recommendedPercent);
                          }}
                          className="h-4 w-4 accent-[#1E4D2B]"
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-[#5A655D]">
                        {item.hint}
                      </p>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE] p-5">
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="progress-percent-slider"
                  className="font-display text-base font-bold tracking-tight text-[#18221B]"
                >
                  Persentase Pertumbuhan
                </label>
                <span className="font-display rounded-full bg-[#1E4D2B] px-3.5 py-1 text-sm font-extrabold text-white tabular-nums">
                  {percentage}%
                </span>
              </div>
              <input
                id="progress-percent-slider"
                type="range"
                min="0"
                max="100"
                step="5"
                value={percentage}
                onChange={(e) => {
                  const nextVal = Number(e.target.value);
                  setPercentage(nextVal);
                  if (nextVal === 100) {
                    setCondition('Siap Panen');
                  }
                }}
                className="mt-4 h-2.5 w-full cursor-pointer accent-[#1E4D2B]"
              />
              <div className="mt-2 flex justify-between text-[11px] font-semibold text-[#5A655D] tabular-nums">
                <span>0% · Tanam</span>
                <span>25%</span>
                <span>50%</span>
                <span>75%</span>
                <span>100% · Siap Panen</span>
              </div>
              {percentage >= 100 && (
                <p className="mt-3 rounded-xl border border-[#1E4D2B]/20 bg-[#EBF2EC] px-3.5 py-2 text-xs font-semibold text-[#1E4D2B]">
                  Menyimpan progres 100% akan menandai tanaman siap panen agar
                  pengambilan di kebun atau pengantaran pembeli dapat segera
                  diproses.
                </p>
              )}
            </div>

            <div>
              <p className="font-display text-base font-bold tracking-tight text-[#18221B]">
                Ambil atau Unggah Foto Lahan Hari Ini
              </p>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  handlePhotoUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />

              <div className="mt-3 grid grid-cols-1 items-center gap-5 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/50 p-5 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  {photoPreview ? (
                    <div className="relative overflow-hidden rounded-xl border border-[#E6E1D6] bg-white">
                      <img
                        src={photoPreview}
                        alt="Pratinjau foto kondisi lahan"
                        className="aspect-[4/3] w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotoPreview('')}
                        className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-red-700 shadow-xs hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus Foto
                      </button>
                    </div>
                  ) : (
                    <PhotoPlaceholder
                      tone="green"
                      icon="camera"
                      label="Pratinjau foto kondisi lahan"
                      className="aspect-[4/3] w-full rounded-xl"
                      iconClassName="h-8 w-8"
                    />
                  )}
                </div>

                <div className="text-center sm:col-span-7 sm:text-left">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B] sm:mx-0">
                    <Camera className="h-6 w-6" />
                  </div>
                  <p className="mt-3 text-sm font-bold text-[#18221B]">
                    Dokumentasi Kondisi Tanaman Terbaru
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5A655D]">
                    Ambil foto langsung dari kamera HP atau pilih foto dari
                    galeri perangkat Anda (JPG, PNG, WebP).
                  </p>
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#EBF2EC] px-5 py-2 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#1E4D2B] hover:text-white"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {photoPreview ? 'Ganti Foto Lahan' : 'Ambil atau Unggah Foto'}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="progress-notes"
                className="font-display block text-base font-bold tracking-tight text-[#18221B]"
              >
                Catatan Perawatan / Perkembangan Kebun
              </label>
              <textarea
                id="progress-notes"
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Tulis catatan singkat di sini (contoh: pemupukan organik tahap kedua selesai, pengairan lancar, tanaman tumbuh subur)..."
                className="mt-2 w-full rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-3 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
              />
            </div>

            <div className="flex flex-col gap-3 border-t border-[#E6E1D6] pt-5 sm:flex-row">
              <button
                type="submit"
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#163A20]"
              >
                <CheckCircle2 className="h-4 w-4" />
                {percentage >= 100 || condition === 'Siap Panen'
                  ? 'Simpan 100% & Tandai Siap Panen'
                  : 'Simpan Riwayat Progres'}
              </button>
              {buildProgressWhatsAppUrl() ? (
                <a
                  href={buildProgressWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border-2 border-[#1E4D2B] bg-white px-6 py-3 text-sm font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                >
                  <MessageCircle className="h-4 w-4" />
                  Kirim Progres ke WhatsApp Pembeli
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-6 py-3 text-sm font-semibold text-[#5A655D]"
                >
                  <MessageCircle className="h-4 w-4 opacity-60" />
                  Nomor WA Pembeli Belum Tersedia
                </button>
              )}
            </div>
          </form>
        </div>
      ) : (
        <div>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#18221B] sm:text-3xl">
                  Update Progres Tanam
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-3 py-1 text-[11px] font-bold text-[#1E4D2B]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Pesanan Aktif Terverifikasi Admin
                </span>
              </div>
              <p className="mt-1 text-sm text-[#5A655D]">
                Perbarui perkembangan tanaman hingga <strong>100%</strong> dan
                proses pengambilan di kebun atau pengantaran hasil panen Titip
                Tanam langsung dari halaman ini.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A655D]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari proyek atau pembeli..."
                  className="w-full rounded-xl border border-[#E6E1D6] bg-white py-2.5 pr-8 pl-10 text-sm text-[#18221B] placeholder:text-[#5A655D]/70 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                />
              </div>
              <button
                type="button"
                onClick={loadProjects}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2.5 text-xs font-bold text-[#18221B] hover:border-[#1E4D2B] hover:text-[#1E4D2B]"
                aria-label="Segarkan daftar proyek"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-5 flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-6 space-y-6">
            {loading ? (
              [1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="rounded-3xl border border-[#E6E1D6] bg-white p-5 shadow-xs sm:p-6"
                >
                  <div className="flex flex-col gap-5 md:flex-row">
                    <div className="h-40 w-full animate-pulse rounded-2xl bg-[#EAE5DC] md:h-36 md:w-44" />
                    <div className="flex-1 space-y-3">
                      <div className="h-6 w-1/2 animate-pulse rounded bg-[#EAE5DC]" />
                      <div className="h-16 w-full animate-pulse rounded-xl bg-[#F7F4EE]" />
                      <div className="h-2.5 w-full animate-pulse rounded-full bg-[#EBF2EC]" />
                    </div>
                  </div>
                </div>
              ))
            ) : filteredProjects.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#E6E1D6] bg-white px-6 py-16 text-center shadow-xs">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
                  <Sprout className="h-6 w-6" />
                </div>
                <h2 className="font-display mt-4 text-lg font-extrabold tracking-tight text-[#18221B]">
                  {activeProjects.length === 0
                    ? 'Belum ada proyek Titip Tanam yang aktif saat ini.'
                    : 'Proyek Titip Tanam Tidak Ditemukan'}
                </h2>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#5A655D]">
                  {activeProjects.length === 0
                    ? 'Proyek akan otomatis muncul di sini setelah produk disetujui dan terdapat pesanan pembeli yang pembayarannya telah diverifikasi oleh Admin. Proyek yang sudah tuntas dapat dilihat pada tab Selesai di Pesanan Masuk.'
                    : 'Coba kata kunci pencarian yang berbeda.'}
                </p>
                {activeProjects.length === 0 && (
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <Link
                      to="/farmer/orders"
                      className="inline-flex items-center gap-2 rounded-full bg-[#1E4D2B] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#163A20]"
                    >
                      <ClipboardList className="h-4 w-4" />
                      Lihat Pesanan Masuk
                    </Link>
                    <Link
                      to="/farmer/products"
                      className="inline-flex items-center gap-2 rounded-full border border-[#1E4D2B] bg-white px-5 py-2.5 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                    >
                      <Package className="h-4 w-4" />
                      Kelola Produk Saya
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              filteredProjects.map((project) => {
                const latest = latestProgressByProject.get(project.id);
                const rawPercent = latest?.percentage ?? 0;
                const hasReadyOrder = project.readyOrders.length > 0;
                const currentPercent =
                  hasReadyOrder || project.allOrdersWaitingBuyer
                    ? Math.max(100, rawPercent)
                    : rawPercent;
                const isHarvestReady = currentPercent >= 100;
                const needsProgressUpdate =
                  !project.allOrdersWaitingBuyer &&
                  (currentPercent < 100 || project.processingOrders.length > 0);
                const isFocused =
                  focusedProductId &&
                  String(project.id) === String(focusedProductId);

                const showAllBuyers = Boolean(
                  expandedBuyersByProject[project.id],
                );
                const hasExtraBuyers =
                  project.activeOrders.length > INITIAL_VISIBLE_BUYERS;
                const visibleOrders = showAllBuyers
                  ? project.activeOrders
                  : project.activeOrders.slice(0, INITIAL_VISIBLE_BUYERS);

                const cardPhoto =
                  getProgressPhoto(latest?.id) ||
                  latest?.photoPreview ||
                  getProductPhoto({
                    productId: project.id,
                    productName: project.name,
                    imageUrl: project.imageUrl,
                  });

                return (
                  <article
                    key={project.id}
                    id={`farmer-progress-card-${project.id}`}
                    className={`overflow-hidden rounded-3xl border bg-white shadow-xs transition-all ${
                      isFocused
                        ? 'border-[#1E4D2B] ring-2 ring-[#1E4D2B]/20'
                        : 'border-[#E6E1D6] hover:border-[#1E4D2B]/30'
                    }`}
                  >
                    <div className="flex flex-col gap-5 p-5 sm:p-6 md:flex-row">
                      <div className="w-full shrink-0 md:w-44">
                        {cardPhoto ? (
                          <img
                            src={cardPhoto}
                            alt={project.name}
                            className="h-40 w-full rounded-2xl border border-[#E6E1D6] object-cover md:h-36 md:w-44"
                          />
                        ) : (
                          <PhotoPlaceholder
                            tone="green"
                            icon="sprout"
                            label={project.name}
                            className="h-40 w-full rounded-2xl md:h-36 md:w-44"
                            iconClassName="h-8 w-8"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h2 className="font-display text-xl font-bold tracking-tight text-[#1B2A1E] sm:text-2xl">
                                {project.name}
                              </h2>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                                  project.allOrdersWaitingBuyer
                                    ? 'border border-[#1E4D2B]/25 bg-[#F7F4EE] text-[#1E4D2B]'
                                    : isHarvestReady
                                      ? 'bg-[#1E4D2B] text-white'
                                      : 'border border-[#1E4D2B]/20 bg-[#EBF2EC] text-[#1E4D2B]'
                                }`}
                              >
                                <Sprout className="h-3.5 w-3.5 shrink-0" />
                                {project.allOrdersWaitingBuyer
                                  ? 'Menunggu Pembeli'
                                  : isHarvestReady
                                    ? 'Siap Panen'
                                    : 'Sedang Ditanam'}
                              </span>
                            </div>
                          </div>

                          <span className="font-display shrink-0 text-2xl font-bold text-[#1E4D2B] tabular-nums">
                            {currentPercent}%
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-3 rounded-xl bg-[#F7F4EE] p-3 sm:grid-cols-3">
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5A655D]">
                              Estimasi Panen
                            </p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-[#18221B] tabular-nums">
                              <Calendar className="h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" />
                              <span>
                                {formatHarvestDate(
                                  project.estimatedHarvest,
                                  'long',
                                )}
                              </span>
                            </p>
                          </div>

                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5A655D]">
                              Kondisi Lahan
                            </p>
                            <p className="mt-0.5 text-sm font-bold text-[#18221B]">
                              {latest?.condition ||
                                (isHarvestReady
                                  ? 'Siap Panen'
                                  : 'Belum ada pembaruan')}
                            </p>
                          </div>

                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5A655D]">
                              Slot Terpesan
                            </p>
                            <p className="mt-0.5 text-sm font-bold text-[#18221B] tabular-nums">
                              {project.activeOrderCount} Pesanan •{' '}
                              {project.totalBookedSlots} Slot
                            </p>
                            <p className="text-[11px] text-[#5A655D] tabular-nums">
                              Sisa slot: {project.stock}
                            </p>
                          </div>
                        </div>

                        {latest?.note && (
                          <p className="line-clamp-2 text-xs leading-relaxed text-[#5A655D]">
                            <strong className="text-[#18221B]">
                              Catatan Terakhir:
                            </strong>{' '}
                            &ldquo;{latest.note}&rdquo;
                          </p>
                        )}

                        <div className="space-y-2.5 pt-1">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#E6E1D6]">
                              <div
                                className="h-full rounded-full bg-[#1E4D2B] transition-all duration-300"
                                style={{ width: `${currentPercent}%` }}
                              />
                            </div>

                            {needsProgressUpdate && (
                              <button
                                type="button"
                                onClick={() => handleOpenUpdateForm(project)}
                                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1E4D2B] px-5 py-2.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20] sm:text-sm"
                              >
                                <Sprout className="h-4 w-4 shrink-0" />
                                <span>Perbarui Progres Tanam</span>
                              </button>
                            )}
                          </div>

                          {!needsProgressUpdate && (
                            <div className="flex items-start gap-2 rounded-xl border border-[#1E4D2B]/15 bg-[#EBF2EC] px-3.5 py-2.5 text-xs leading-relaxed text-[#1E4D2B]">
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                              <p className="font-medium">
                                {project.allOrdersWaitingBuyer
                                  ? 'Seluruh pesanan proyek ini sudah dikonfirmasi dan sedang menunggu konfirmasi penerimaan dari pembeli.'
                                  : 'Tanaman sudah siap panen (100%). Silakan proses pengambilan atau pengantaran pembeli di bawah ini.'}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 border-t border-[#ECE7DC] bg-[#FAF8F4] p-5 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-sm font-bold tracking-tight text-[#18221B] tabular-nums sm:text-base">
                          Daftar Pembeli yang Menunggu Panen (
                          {project.activeOrderCount})
                        </h3>

                        {hasExtraBuyers && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedBuyersByProject((prev) => ({
                                ...prev,
                                [project.id]: !prev[project.id],
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-[#1E4D2B]/25 bg-white px-3 py-1 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                          >
                            <span>
                              {showAllBuyers
                                ? 'Ringkas Pembeli'
                                : `Tampilkan Semua Pembeli (${project.activeOrders.length})`}
                            </span>
                            {showAllBuyers ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>

                      <div className="space-y-3">
                        {visibleOrders.map((order) => {
                          const shippingInfo = parseOrderShipping(
                            order.shippingAddress,
                          );
                          const isDelivery =
                            order.deliveryMethod === 'DELIVERY' ||
                            shippingInfo.method === 'DELIVERY';
                          const destinationMapUrl =
                            shippingInfo.mapsUrl ||
                            (shippingInfo.latitude && shippingInfo.longitude
                              ? `https://www.google.com/maps?q=${shippingInfo.latitude},${shippingInfo.longitude}`
                              : '');
                          const isCompleted =
                            order.orderStatus === ORDER_STATUS.COMPLETED ||
                            order.status === ORDER_STATUS.COMPLETED;
                          const isWaitingBuyer =
                            order.orderStatus ===
                            ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI;
                          const isOrderReady =
                            order.orderStatus === ORDER_STATUS.SIAP_DIAMBIL;
                          const shortOrderCode = formatShortOrderCode(order.id);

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
                                profile.name || user?.name || 'Mitra Petani',
                              farmName:
                                profile.farmName ||
                                `Kebun ${profile.name || user?.name || 'Mitra'}`,
                              orderId: order.id,
                              productName: project.name,
                              quantity: order.quantity || 1,
                              productType: 'PRE_ORDER',
                              unit: 'slot',
                            },
                          });

                          return (
                            <div
                              key={order.id}
                              className="space-y-3.5 rounded-2xl border border-[#E6E1D6] bg-white p-4 sm:p-5"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="font-display text-base font-semibold tracking-tight text-[#1B2A1E] sm:text-lg">
                                    {order.customerName}
                                  </h4>
                                  <span className="rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-xs font-bold text-[#1E4D2B] tabular-nums">
                                    {order.quantity} Slot
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-bold ${
                                      isDelivery
                                        ? 'border border-[#1E4D2B]/25 bg-[#1E4D2B] text-white'
                                        : 'border border-[#1E4D2B]/25 bg-[#F7F4EE] text-[#1E4D2B]'
                                    }`}
                                  >
                                    {isDelivery ? (
                                      <>
                                        <Truck className="h-3 w-3 shrink-0" />
                                        Diantar ke Alamat
                                      </>
                                    ) : (
                                      <>
                                        <MapPin className="h-3 w-3 shrink-0" />
                                        Ambil di Kebun
                                      </>
                                    )}
                                  </span>
                                </div>

                                <span
                                  title={`ID Lengkap: #${order.id}`}
                                  className="rounded-lg border border-[#E6E1D6] bg-[#F7F4EE] px-2.5 py-1 font-mono text-xs font-bold text-[#18221B] tabular-nums"
                                >
                                  {shortOrderCode}
                                </span>
                              </div>

                              {isDelivery ? (
                                <div className="space-y-2 rounded-xl bg-[#F7F4EE] p-3.5">
                                  {order.paymentStatus ===
                                    PAYMENT_STATUS.APPROVED && (
                                    <div>
                                      <DeliveryStatusPill
                                        orderId={order.id}
                                        isCompleted={isCompleted}
                                      />
                                    </div>
                                  )}
                                  <p className="text-sm leading-relaxed text-[#2C3A2F]">
                                    <strong className="text-[#18221B]">
                                      Alamat:
                                    </strong>{' '}
                                    {shippingInfo.address || 'Tidak tersedia'}
                                  </p>
                                  {shippingInfo.landmark && (
                                    <p className="text-xs text-[#5A655D]">
                                      <strong className="text-[#18221B]">
                                        Patokan:
                                      </strong>{' '}
                                      {shippingInfo.landmark}
                                    </p>
                                  )}
                                  {destinationMapUrl && (
                                    <div className="pt-0.5">
                                      <a
                                        href={destinationMapUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E4D2B]/25 bg-white px-3 py-1.5 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                                      >
                                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                                        <span>Buka Peta Alamat</span>
                                        <ExternalLink className="h-3 w-3 shrink-0" />
                                      </a>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-1.5 rounded-xl bg-[#F7F4EE] px-3.5 py-2.5 text-sm text-[#3F4E42]">
                                  <p className="leading-relaxed">
                                    <strong className="text-[#18221B]">
                                      Status:
                                    </strong>{' '}
                                    {isWaitingBuyer
                                      ? 'Sudah dikonfirmasi petani — Menunggu konfirmasi penerimaan dari pembeli.'
                                      : isOrderReady || isHarvestReady
                                        ? 'Siap Diambil di Kebun — Pembeli akan datang langsung ke lokasi kebun.'
                                        : 'Menunggu panen selesai (100%) sebelum diambil di kebun.'}
                                  </p>
                                  {order.pickupSchedule && (
                                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18221B] tabular-nums">
                                      <Calendar className="h-3.5 w-3.5 text-[#1E4D2B]" />
                                      Estimasi Kedatangan:{' '}
                                      {formatPickupSchedule(
                                        order.pickupSchedule,
                                        { includeYear: false },
                                      )}
                                    </p>
                                  )}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#ECE7DC] pt-3.5">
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
                                    order.paymentStatus ===
                                      PAYMENT_STATUS.APPROVED &&
                                    !isCompleted && (
                                      <FarmerDeliveryControls
                                        orderId={order.id}
                                        orderCode={shortOrderCode}
                                        buyerName={order.customerName}
                                        address={shippingInfo.address}
                                        landmark={shippingInfo.landmark}
                                        mapsUrl={destinationMapUrl}
                                        isCompleted={isCompleted}
                                        triggerOnly
                                        buttonLabel="Update Pengantaran"
                                        buttonClassName="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#1E4D2B]/25 bg-[#EBF2EC] px-4 py-2 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#DDE9DF]"
                                        onSaved={showToast}
                                      />
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2.5">
                                  {isWaitingBuyer ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-4 py-2 text-xs font-semibold text-[#5A655D]">
                                      <Clock className="h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" />
                                      <span>Menunggu Konfirmasi Pembeli</span>
                                    </span>
                                  ) : isOrderReady ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleConfirmPickedUpByBuyer(
                                          order,
                                          project.name,
                                          isDelivery,
                                        )
                                      }
                                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2 text-center text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20]"
                                    >
                                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                                      <span>
                                        {isDelivery
                                          ? 'Konfirmasi Panen Sudah Dikirim / Tiba'
                                          : 'Konfirmasi Sudah Diambil Pembeli'}
                                      </span>
                                    </button>
                                  ) : (
                                    <span className="text-xs font-medium text-[#5A655D]">
                                      Perbarui progres hingga 100% dulu
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      <section
        ref={timelineTopRef}
        className="mt-8 scroll-mt-24 rounded-3xl border border-[#E6E1D6] bg-white p-5 shadow-xs sm:mt-10 sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E1D6] pb-4">
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
              Timeline Riwayat Progres Tanam
            </h2>
            <p className="mt-0.5 text-xs text-[#5A655D]">
              Catatan perkembangan kebun khusus untuk proyek Titip Tanam yang
              saat ini masih aktif berjalan.
            </p>
          </div>
          <span className="rounded-full bg-[#EBF2EC] px-3 py-1 text-xs font-bold text-[#1E4D2B] tabular-nums">
            {progressLogs.length} Catatan
          </span>
        </div>

        {progressLogs.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#5A655D]">
            {activeProjects.length === 0
              ? 'Belum ada catatan progres tanam aktif saat ini.'
              : 'Belum ada riwayat progres tanam yang disimpan. Pilih proyek Titip Tanam aktif di atas untuk mulai mencatat perkembangan lahan.'}
          </p>
        ) : (
          <>
            <ol className="mt-6 space-y-5">
              {displayedLogs.map((log, index) => {
                const isLast = index === displayedLogs.length - 1;
                const logPhoto = getProgressPhoto(log.id) || log.photoPreview;
                return (
                  <li key={log.id} className="relative flex gap-4">
                    {!isLast && (
                      <span
                        className="absolute top-8 left-3.5 h-[calc(100%-1rem)] w-0.5 bg-[#E6E1D6]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1E4D2B] text-white">
                      <Sprout className="h-3.5 w-3.5" />
                    </span>

                    <div className="min-w-0 flex-1 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-sm font-extrabold tracking-tight text-[#18221B]">
                            {log.productName}
                          </h3>
                          <span className="rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-bold text-[#1E4D2B]">
                            {log.condition}
                          </span>
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#1E4D2B] ring-1 ring-[#E6E1D6] tabular-nums">
                            {log.percentage}%
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs text-[#5A655D] tabular-nums">
                          <Clock className="h-3.5 w-3.5" />
                          {new Date(log.createdAt).toLocaleString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-[#5A655D] sm:text-sm">
                        {log.note}
                      </p>

                      {logPhoto && (
                        <img
                          src={logPhoto}
                          alt={`Dokumentasi ${log.productName}`}
                          className="mt-3 h-36 w-full max-w-xs rounded-xl border border-[#E6E1D6] object-cover"
                        />
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>

            {progressLogs.length > INITIAL_VISIBLE_LOGS && (
              <div className="mt-6 flex flex-col items-center gap-3 border-t border-[#E6E1D6] pt-5 text-center">
                <p className="text-xs font-semibold text-[#5A655D] tabular-nums">
                  Menampilkan {displayedLogs.length} dari {progressLogs.length}{' '}
                  catatan riwayat
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {remainingLogsCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleLogCount((prev) => prev + INITIAL_VISIBLE_LOGS)
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-5 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20] sm:text-sm"
                    >
                      <span>
                        Lihat Riwayat Lainnya ({remainingLogsCount} tersisa)
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0" />
                    </button>
                  )}

                  {visibleLogCount > INITIAL_VISIBLE_LOGS && (
                    <button
                      type="button"
                      onClick={() => {
                        setVisibleLogCount(INITIAL_VISIBLE_LOGS);
                        timelineTopRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-white px-4 py-2 text-xs font-bold text-[#5A655D] transition-colors hover:border-[#1E4D2B] hover:text-[#1E4D2B] sm:text-sm"
                    >
                      <span>Tampilkan Lebih Sedikit</span>
                      <ChevronUp className="h-4 w-4 shrink-0" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
