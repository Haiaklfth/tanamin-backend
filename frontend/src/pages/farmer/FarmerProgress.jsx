import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  MessageCircle,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  Sprout,
  Trash2,
  User,
  X,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import PhotoPlaceholder from '../../components/PhotoPlaceholder';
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
import FarmerDeliveryControls from '../../components/FarmerDeliveryControls';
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

const ORDER_ROW_BADGE = {
  [ORDER_STATUS.PERLU_DIPROSES]: {
    label: 'Masa Tanam / Diproses',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  [ORDER_STATUS.SIAP_DIAMBIL]: {
    label: 'Siap Diambil di Kebun',
    className: 'bg-[#EBF2EC] text-[#1E4D2B] border border-[#1E4D2B]/25',
  },
  [ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI]: {
    label: 'Menunggu Konfirmasi Penerimaan Pembeli',
    className: 'bg-[#F7F4EE] text-[#1E4D2B] border border-[#1E4D2B]/30',
  },
};

export default function FarmerProgress() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const focusedProductId = searchParams.get('productId') || '';
  const photoInputRef = useRef(null);

  const [profile, setProfile] = useState(() => loadFarmerProfile(user));
  const [approvedOwnedPreOrders, setApprovedOwnedPreOrders] = useState([]);
  const [verifiedOrders, setVerifiedOrders] = useState(() =>
    getFarmerVerifiedOrders(user, loadFarmerProfile(user)),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [syncTick, setSyncTick] = useState(0);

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
    window.addEventListener(LOCATION_UPDATED_EVENT, refreshVerifiedOrders);
    window.addEventListener(MEDIA_UPDATED_EVENT, refreshVerifiedOrders);
    window.addEventListener(CROP_PROGRESS_UPDATED_EVENT, refreshVerifiedOrders);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(
        ORDER_SYNC_UPDATED_EVENT,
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

  const handleSaveProgress = (event) => {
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
          ? `Progres "${activeEditingProject.name}" mencapai 100% (Siap Panen)! ${promotedCount} pesanan pembeli kini berstatus "Siap Diambil di Kebun".`
          : `Progres "${activeEditingProject.name}" mencapai 100% (Siap Panen). Anda kini dapat mengonfirmasi saat panen diambil pembeli.`,
      );
    } else {
      showToast(
        `Riwayat progres "${activeEditingProject.name}" (${effectivePercent}%) berhasil disimpan.`,
      );
    }
  };

  const handleConfirmPickedUpByBuyer = (order, projectName) => {
    if (order.orderStatus !== ORDER_STATUS.SIAP_DIAMBIL) return;
    const currentProfile = loadFarmerProfile(user);
    const updated = advanceFarmerOrderStatus(order.id, user, currentProfile);
    if (!updated) return;

    setVerifiedOrders(getFarmerVerifiedOrders(user, currentProfile));
    setSyncTick((t) => t + 1);
    showToast(
      `Panen pesanan #${order.id} (${projectName}) ditandai sudah diambil pembeli. Menunggu konfirmasi penerimaan di akun Pembeli.`,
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
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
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
              mencapai <strong>100% (Siap Panen)</strong>, status pesanan
              pembeli otomatis menjadi <strong>Siap Diambil di Kebun</strong>.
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
                  Menyimpan progres 100% akan otomatis mengubah status pesanan
                  pembeli menjadi &ldquo;Siap Diambil di Kebun&rdquo;.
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
                  ? 'Simpan 100% & Tandai Siap Diambil'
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
                konfirmasi pengambilan hasil panen Titip Tanam di kebun langsung
                dari halaman ini.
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
                  className="w-full rounded-xl border border-[#E6E1D6] bg-white py-2 pr-8 pl-10 text-sm text-[#18221B] placeholder:text-[#5A655D]/70 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                />
              </div>
              <button
                type="button"
                onClick={loadProjects}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2 text-xs font-bold text-[#18221B] hover:border-[#1E4D2B] hover:text-[#1E4D2B]"
                aria-label="Segarkan daftar proyek"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-5 flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-6 space-y-5">
            {loading ? (
              [1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-xs"
                >
                  <div className="flex gap-5">
                    <div className="h-28 w-40 animate-pulse rounded-xl bg-[#EAE5DC]" />
                    <div className="flex-1 space-y-2.5">
                      <div className="h-5 w-1/2 animate-pulse rounded bg-[#EAE5DC]" />
                      <div className="h-3.5 w-1/3 animate-pulse rounded bg-[#F7F4EE]" />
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
                const isFocused =
                  focusedProductId &&
                  String(project.id) === String(focusedProductId);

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
                    <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
                      <div className="w-full shrink-0 sm:w-48">
                        {(() => {
                          const cardPhoto =
                            getProgressPhoto(latest?.id) ||
                            latest?.photoPreview ||
                            getProductPhoto({
                              productId: project.id,
                              productName: project.name,
                              imageUrl: project.imageUrl,
                            });
                          return cardPhoto ? (
                            <img
                              src={cardPhoto}
                              alt={project.name}
                              className="h-32 w-full rounded-xl border border-[#E6E1D6] object-cover"
                            />
                          ) : (
                            <PhotoPlaceholder
                              tone="green"
                              icon="sprout"
                              label={project.name}
                              className="h-32 w-full rounded-xl"
                              iconClassName="h-7 w-7"
                            />
                          );
                        })()}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-bold text-[#1E4D2B]">
                                {project.allOrdersWaitingBuyer
                                  ? 'Menunggu Konfirmasi Pembeli'
                                  : hasReadyOrder || currentPercent >= 100
                                    ? 'Siap Panen / Diambil'
                                    : 'Sedang Berjalan'}
                              </span>
                              <span className="rounded-full border border-[#1E4D2B]/20 bg-[#F7F4EE] px-2.5 py-0.5 text-[11px] font-bold text-[#18221B] tabular-nums">
                                {project.activeOrderCount} Pesanan Aktif •{' '}
                                {project.totalBookedSlots} Slot Terpesan
                              </span>
                              <span className="text-xs text-[#5A655D] tabular-nums">
                                Sisa slot: {project.stock}
                              </span>
                            </div>
                            <h2 className="font-display mt-1.5 text-lg font-extrabold tracking-tight text-[#18221B]">
                              {project.name}
                            </h2>
                          </div>

                          <span className="font-display text-lg font-extrabold text-[#1E4D2B] tabular-nums">
                            {currentPercent}%
                          </span>
                        </div>

                        <div className="mt-2 space-y-1 text-xs text-[#5A655D]">
                          <p className="flex items-center gap-1.5 tabular-nums">
                            <Calendar className="h-3.5 w-3.5 text-[#1E4D2B]" />
                            Estimasi Panen:{' '}
                            <strong className="text-[#18221B]">
                              {formatHarvestDate(
                                project.estimatedHarvest,
                                'long',
                              )}
                            </strong>
                          </p>
                          <p>
                            Kondisi Terakhir:{' '}
                            <strong className="text-[#18221B]">
                              {latest?.condition || 'Belum ada pembaruan'}
                            </strong>
                          </p>
                          {latest?.note && (
                            <p className="line-clamp-1">
                              Catatan Terakhir: &ldquo;{latest.note}&rdquo;
                            </p>
                          )}
                        </div>

                        <div className="mt-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#EBF2EC]">
                            <div
                              className="h-full rounded-full bg-[#1E4D2B] transition-all duration-300"
                              style={{ width: `${currentPercent}%` }}
                            />
                          </div>

                          {project.allOrdersWaitingBuyer ? (
                            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#1E4D2B]/25 bg-[#F7F4EE] px-4 py-2 text-xs font-bold text-[#1E4D2B]">
                              <Clock className="h-3.5 w-3.5" />
                              Menunggu Konfirmasi Penerimaan Pembeli
                            </span>
                          ) : currentPercent >= 100 &&
                            project.readyOrders.length === 1 &&
                            project.processingOrders.length === 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleConfirmPickedUpByBuyer(
                                  project.readyOrders[0],
                                  project.name,
                                )
                              }
                              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1E4D2B] px-5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#163A20]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Konfirmasi Panen Sudah Diambil Pembeli
                            </button>
                          ) : currentPercent < 100 ||
                            project.processingOrders.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => handleOpenUpdateForm(project)}
                              className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#1E4D2B] px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#163A20]"
                            >
                              Perbarui Progres
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-[#E6E1D6] bg-[#F7F4EE]/55 px-5 py-4 sm:px-6">
                      <p className="text-xs font-bold uppercase tracking-wide text-[#5A655D]">
                        Pesanan Pembeli Aktif ({project.activeOrderCount})
                      </p>
                      <div className="mt-2.5 space-y-2.5">
                        {project.activeOrders.map((order) => {
                          const shippingInfo = parseOrderShipping(order.shippingAddress);
                          const isDelivery = order.deliveryMethod === 'DELIVERY' || shippingInfo.method === 'DELIVERY';
                          const destinationMapUrl = shippingInfo.mapsUrl || (shippingInfo.latitude && shippingInfo.longitude ? `https://www.google.com/maps?q=${shippingInfo.latitude},${shippingInfo.longitude}` : '');
                          const rowBadge =
                            ORDER_ROW_BADGE[order.orderStatus] ||
                            ORDER_ROW_BADGE[ORDER_STATUS.PERLU_DIPROSES];
                          const customerPhone = getCustomerPhone({
                            customerId: order.customerId,
                            order,
                          });
                          const waHref = buildWhatsAppUrl({
                            phone: customerPhone,
                            type: isDelivery ? WA_TEMPLATE_TYPES.FARMER_DELIVERY_UPDATE : WA_TEMPLATE_TYPES.FARMER_TO_CUSTOMER,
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
                              className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E6E1D6] bg-white px-4 py-3 sm:flex-row sm:items-center"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-mono font-bold text-[#18221B] tabular-nums">
                                    #{order.id}
                                  </span>
                                  <span className="inline-flex items-center gap-1 font-bold text-[#18221B]">
                                    <User className="h-3.5 w-3.5 text-[#1E4D2B]" />
                                    {order.customerName}
                                  </span>
                                  <span className="rounded-full bg-[#EBF2EC] px-2 py-0.5 font-bold text-[#1E4D2B] tabular-nums">
                                    {order.quantity} Slot
                                  </span>
                                  <span className="rounded-full border border-[#1E4D2B]/20 bg-white px-2 py-0.5 font-bold text-[#1E4D2B]">{isDelivery ? 'Diantar ke Alamat' : 'Ambil di Kebun'}</span>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${rowBadge.className}`}
                                  >
                                    {rowBadge.label}
                                  </span>
                                </div>
                                {isDelivery && (
                                  <div className="text-[11px] text-[#5A655D]">
                                    <p><strong className="text-[#18221B]">Alamat:</strong> {shippingInfo.address || 'Tidak tersedia'}</p>
                                    {shippingInfo.landmark && <p>Patokan: {shippingInfo.landmark}</p>}
                                    {destinationMapUrl && <a href={destinationMapUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-[#1E4D2B] underline">Buka Pin Alamat Pembeli (Maps)</a>}
                                  </div>
                                )}
                                {order.pickupSchedule && (
                                  <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5A655D] tabular-nums">
                                    <Calendar className="h-3 w-3 text-[#1E4D2B]" />
                                    Estimasi Kedatangan:{' '}
                                    <strong className="text-[#18221B]">
                                      {formatPickupSchedule(
                                        order.pickupSchedule,
                                        { includeYear: false },
                                      )}
                                    </strong>
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                                {isDelivery && order.paymentStatus === PAYMENT_STATUS.APPROVED && <FarmerDeliveryControls orderId={order.id} onSaved={showToast} />}
                                {order.orderStatus ===
                                ORDER_STATUS.SIAP_DIAMBIL ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleConfirmPickedUpByBuyer(
                                        order,
                                        project.name,
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#163A20]"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Konfirmasi Panen Sudah Diambil Pembeli
                                  </button>
                                ) : order.orderStatus ===
                                  ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-3 py-1 text-[11px] font-semibold text-[#5A655D]">
                                    <Clock className="h-3 w-3 text-[#1E4D2B]" />
                                    Menunggu Konfirmasi Penerimaan Pembeli
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-medium text-[#5A655D]">
                                    Perbarui progres hingga 100% saat siap panen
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

      <section className="mt-12 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs sm:p-7">
        <div className="flex items-center justify-between gap-3 border-b border-[#E6E1D6] pb-4">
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
          <ol className="mt-6 space-y-5">
            {progressLogs.map((log, index) => {
              const isLast = index === progressLogs.length - 1;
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

                  <div className="flex-1 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/60 p-4">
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

                    {(() => {
                      const logPhoto =
                        getProgressPhoto(log.id) || log.photoPreview;
                      return logPhoto ? (
                        <img
                          src={logPhoto}
                          alt={`Dokumentasi ${log.productName}`}
                          className="mt-3 h-36 w-56 rounded-xl border border-[#E6E1D6] object-cover"
                        />
                      ) : null;
                    })()}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
