import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  FileImage,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  Sprout,
  Trash2,
  Upload,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import PhotoPlaceholder from '../../components/PhotoPlaceholder';
import FarmMapCard from '../../components/FarmMapCard';
import LocationPickerMap from '../../components/LocationPickerMap';
import {
  CHECKOUT_STORAGE_KEY,
  FALLBACK_WHATSAPP_NUMBER,
  formatHarvestDate,
  formatRupiah,
  getProductTypeMeta,
} from '../../utils/productHelpers';
import { getProductPhoto } from '../../utils/mediaSync';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsEmbedUrl,
  getFarmLocation,
  parseGoogleMapsLink,
} from '../../utils/locationSync';
import {
  buildSelfPickupAddress,
  formatOrderShipping,
  registerCheckoutOrder,
} from '../../utils/orderSync';
import { calculateOrderBreakdown } from '../../utils/feeCalculator';
import { getCustomerProfile, saveCustomerProfile } from '../../utils/customerProfileSync';

const ESCROW_BANKS = [
  {
    id: 'BCA',
    name: 'Transfer BCA',
    accountNumber: '1234567890',
    formattedNumber: '1234 5678 90',
    accountHolder: 'PT Tanamin Pangan Nusantara',
    note: 'Dikonfirmasi admin maksimal 1x24 jam',
  },
  {
    id: 'MANDIRI',
    name: 'Transfer Mandiri',
    accountNumber: '0987654321',
    formattedNumber: '0987 6543 21',
    accountHolder: 'PT Tanamin Pangan Nusantara',
    note: 'Dikonfirmasi admin maksimal 1x24 jam',
  },
];

const ALLOWED_PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

function readStoredCheckoutItem() {
  try {
    const raw = localStorage.getItem(CHECKOUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.id && parsed.name && Number(parsed.price) > 0) {
      return {
        ...parsed,
        price: Number(parsed.price),
        stock: Number.isFinite(Number(parsed.stock)) ? Number(parsed.stock) : 99,
        quantity: Math.max(1, Number(parsed.quantity) || 1),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function getProfileDeliveryAddress(profile) {
  const address = String(profile?.mapLocation?.address || profile?.address || '').trim();
  const city = String(profile?.city || '').trim();
  if (address && city && !address.toLowerCase().includes(city.toLowerCase())) {
    return `${address}, ${city}`;
  }
  return address || city;
}

function CheckoutStepper({ currentStep }) {
  const steps = [
    { num: 1, label: 'Pilih produk' },
    { num: 2, label: 'Data dan pembayaran' },
    { num: 3, label: 'Verifikasi admin' },
    { num: 4, label: 'Selesai' },
  ];

  return (
    <ol className="mt-4 flex flex-wrap items-center gap-3 text-xs sm:gap-5 sm:text-sm">
      {steps.map((step, index) => {
        const isDone = step.num < currentStep;
        const isActive = step.num === currentStep;

        return (
          <li key={step.num} className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums ${isDone
                ? 'bg-[#1E4D2B] text-white'
                : isActive
                  ? 'bg-[#1E4D2B] text-white ring-4 ring-[#EBF2EC]'
                  : 'border border-[#E6E1D6] bg-[#EBF2EC] text-[#1E4D2B]'
                }`}
            >
              {isDone ? <Check className="h-3.5 w-3.5" /> : step.num}
            </span>
            <span
              className={
                isActive
                  ? 'font-bold text-[#18221B]'
                  : isDone
                    ? 'font-semibold text-[#1E4D2B]'
                    : 'font-medium text-[#5A655D]/70'
              }
            >
              {step.label}
            </span>
            {index < steps.length - 1 && (
              <span
                className="hidden h-px w-8 bg-[#E6E1D6] sm:inline-block"
                aria-hidden="true"
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default function CheckoutPage() {
  const { user } = useAuth();
  const fileInputRef = useRef(null);

  const [item, setItem] = useState(() => readStoredCheckoutItem());
  const [loadingDefaultItem, setLoadingDefaultItem] = useState(
    () => !readStoredCheckoutItem(),
  );
  const [quantity, setQuantity] = useState(
    () => readStoredCheckoutItem()?.quantity || 1,
  );

  const [form, setForm] = useState(() => {
    const profile = getCustomerProfile(user);
    return {
      recipientName: profile.fullName || user?.name || '',
      whatsapp: profile.phone || '',
      deliveryMethod: 'SELF_PICKUP',
      deliveryAddress: getProfileDeliveryAddress(profile),
      deliveryLandmark: profile.mapLocation?.landmark || '',
      deliveryLatitude: profile.mapLocation?.latitude || '',
      deliveryLongitude: profile.mapLocation?.longitude || '',
      deliveryMapsUrl: profile.mapLocation?.mapsUrl || '',
      deliveryNote: profile.defaultNotes || profile.mapLocation?.pickupNotes || '',
      pickupSchedule: '',
      notes: profile.defaultNotes || '',
      agreed: true,
    };
  });

  const [selectedBankId, setSelectedBankId] = useState('BCA');
  const [copiedAccount, setCopiedAccount] = useState(false);

  const [proofFile, setProofFile] = useState(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitPhase, setSubmitPhase] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [createdOrderId, setCreatedOrderId] = useState(null);
  const [completedOrder, setCompletedOrder] = useState(null);
  const [isEditingDelivery, setIsEditingDelivery] = useState(false);

  useEffect(() => {
    const profile = getCustomerProfile(user);

    setForm((prev) => ({
      ...prev,
      recipientName: profile.fullName || user?.name || '',
      whatsapp: profile.phone || '',
      deliveryAddress: getProfileDeliveryAddress(profile),
      deliveryLandmark: profile.mapLocation?.landmark || '',
      deliveryLatitude: profile.mapLocation?.latitude || '',
      deliveryLongitude: profile.mapLocation?.longitude || '',
      deliveryMapsUrl: profile.mapLocation?.mapsUrl || '',
      deliveryNote: profile.defaultNotes || profile.mapLocation?.pickupNotes || '',
      notes: profile.defaultNotes || '',
    }));
  }, [user?.id, user?.name, user?.email]);

  useEffect(() => {
    if (item) {
      setLoadingDefaultItem(false);
      return;
    }

    let active = true;
    async function loadFallbackProduct() {
      try {
        const res = await api.get('/products');
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        const available = list.find((p) => Number(p.stock) > 0) || list[0];

        if (!active) return;

        if (available) {
          setItem({
            id: available.id,
            farmerId: available.farmerId || null,
            name: available.name,
            type: available.type,
            price: Number(available.price),
            stock: Number(available.stock),
            estimatedHarvest: available.estimatedHarvest,
            imageUrl: available.imageUrl || null,
            farmer: available.farmer || null,
            quantity: 1,
          });
          setQuantity(1);
        } else {
          setItem(null);
        }
      } catch {
        if (!active) return;
        setItem(null);
      } finally {
        if (active) setLoadingDefaultItem(false);
      }
    }

    loadFallbackProduct();
    return () => {
      active = false;
    };
  }, [item]);

  useEffect(() => {
    if (!proofFile) {
      setProofPreviewUrl('');
      return undefined;
    }

    const objectUrl = URL.createObjectURL(proofFile);
    setProofPreviewUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [proofFile]);

  const selectedBank = useMemo(
    () => ESCROW_BANKS.find((bank) => bank.id === selectedBankId) || ESCROW_BANKS[0],
    [selectedBankId],
  );

  const itemPhoto = useMemo(
    () =>
      item
        ? getProductPhoto({
          productId: item.id,
          productName: item.name,
          imageUrl: item.imageUrl,
        })
        : null,
    [item],
  );

  const farmLocation = useMemo(
    () =>
      item
        ? getFarmLocation({
          farmerProfileId: item.farmerId || item.farmer?.id,
          productId: item.id,
          productName: item.name,
          farmName: item.farmer?.farmName,
          fallbackAddress: item.farmer?.location,
          fallbackFarmerName: item.farmer?.farmerName,
        })
        : null,
    [item],
  );
  const deliveryLocation = {
    address: form.deliveryAddress,
    latitude: form.deliveryLatitude,
    longitude: form.deliveryLongitude,
    farmName: '',
  };
  const deliveryEmbedUrl = buildGoogleMapsEmbedUrl(deliveryLocation);
  const hasDeliveryCoordinates = Boolean(form.deliveryLatitude && form.deliveryLongitude);
  const deliveryDirectionsUrl = form.deliveryMapsUrl || buildGoogleMapsDirectionsUrl(deliveryLocation);

  const unitPrice = Number(item?.price || 0);
  const maxStock = Math.max(1, Number(item?.stock || 99));
  const subtotal = unitPrice * quantity;
  const feeBreakdown = useMemo(
    () =>
      calculateOrderBreakdown({
        subtotal,
        method: form.deliveryMethod === 'DELIVERY' ? 'DELIVERY' : 'PICKUP',
        farmCoords: farmLocation,
        buyerCoords: {
          latitude: form.deliveryLatitude,
          longitude: form.deliveryLongitude,
        },
      }),
    [
      subtotal,
      form.deliveryMethod,
      farmLocation,
      form.deliveryLatitude,
      form.deliveryLongitude,
    ],
  );
  const serviceFee = feeBreakdown.serviceFee;
  const shippingFee = feeBreakdown.shippingFee;
  const totalAmount = feeBreakdown.grandTotal;

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(selectedBank.accountNumber);
    } catch {
      const tempInput = document.createElement('input');
      tempInput.value = selectedBank.accountNumber;
      document.body.appendChild(tempInput);
      tempInput.select();
      document.execCommand('copy');
      document.body.removeChild(tempInput);
    }
    setCopiedAccount(true);
    setTimeout(() => setCopiedAccount(false), 2200);
  };

  const handleSelectProofFile = (file) => {
    setFileError('');
    if (!file) return;

    if (!ALLOWED_PROOF_TYPES.includes(file.type)) {
      setFileError(
        'Format file tidak didukung. Gunakan gambar JPG, JPEG, PNG, atau WebP.',
      );
      return;
    }

    if (file.size > MAX_PROOF_BYTES) {
      setFileError('Ukuran file melebihi batas maksimal 5 MB.');
      return;
    }

    setProofFile(file);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    const droppedFile = event.dataTransfer?.files?.[0];
    if (droppedFile) {
      handleSelectProofFile(droppedFile);
    }
  };

  const handleFormChange = (event) => {
    const { name, value, type, checked } = event.target;
    if (name === 'deliveryMapsUrl') {
      const coords = parseGoogleMapsLink(value);
      setForm((prev) => ({
        ...prev,
        deliveryMapsUrl: value,
        ...(coords ? { deliveryLatitude: String(coords.latitude), deliveryLongitude: String(coords.longitude) } : {}),
      }));
      if (submitError) setSubmitError('');
      return;
    }
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    if (submitError) setSubmitError('');
  };

  const updateDeliveryMap = (mapLocation) => {
    setForm((prev) => ({
      ...prev,
      deliveryLatitude: mapLocation.latitude || '',
      deliveryLongitude: mapLocation.longitude || '',
      deliveryMapsUrl: mapLocation.mapsUrl || '',
      deliveryNote: mapLocation.pickupNotes || prev.deliveryNote,
    }));
    if (submitError) setSubmitError('');
  };

  const handleSaveDeliveryToProfile = () => {
    const profile = getCustomerProfile(user);
    saveCustomerProfile(user?.id, {
      fullName: profile.fullName || user?.name || '',
      phone: profile.phone || '',
      city: profile.city || '',
      defaultNotes: form.deliveryNote,
      mapLocation: {
        ...profile.mapLocation,
        address: form.deliveryAddress.trim(),
        latitude: form.deliveryLatitude,
        longitude: form.deliveryLongitude,
        mapsUrl: form.deliveryMapsUrl,
        landmark: form.deliveryLandmark.trim(),
        pickupNotes: form.deliveryNote.trim(),
      },
    });
    setIsEditingDelivery(false);
  };

  const handleSubmitOrder = async (event) => {
    event.preventDefault();
    setSubmitError('');

    if (!item) {
      setSubmitError('Tidak ada produk yang dipilih untuk checkout.');
      return;
    }
    if (!form.recipientName.trim()) {
      setSubmitError(form.deliveryMethod === 'DELIVERY' ? 'Nama penerima / pembeli wajib diisi.' : 'Nama pengambil / pembeli wajib diisi.');
      return;
    }
    if (!form.whatsapp.trim()) {
      setSubmitError('Nomor WhatsApp aktif wajib diisi untuk koordinasi ambil panen.');
      return;
    }
    if (form.deliveryMethod === 'DELIVERY' && !form.deliveryAddress.trim()) {
      setSubmitError('Alamat pengantaran wajib diisi.');
      return;
    }
    if (!form.agreed) {
      setSubmitError(
        'Harap setujui Syarat & Ketentuan serta kebijakan transaksi Escrow TANAMIN.',
      );
      return;
    }

    const internalPickupAddress = buildSelfPickupAddress(farmLocation, {
      farmName: item.farmer?.farmName,
      location: item.farmer?.location,
    });
    const feeMeta = {
      serviceFee: feeBreakdown.serviceFee,
      shippingFee: feeBreakdown.shippingFee,
      distanceKm: feeBreakdown.distanceKm,
      platformCommission: feeBreakdown.platformCommission,
    };
    const shippingAddress = formatOrderShipping(form.deliveryMethod === 'DELIVERY'
      ? {
          method: 'DELIVERY',
          address: form.deliveryAddress.trim(),
          landmark: form.deliveryLandmark.trim(),
          mapsUrl: form.deliveryMapsUrl.trim(),
          latitude: form.deliveryLatitude,
          longitude: form.deliveryLongitude,
          note: form.deliveryNote.trim(),
          feeMeta,
        }
      : {
          method: 'PICKUP',
          farmLocationText: internalPickupAddress,
          note: form.notes.trim(),
          feeMeta,
        });

    setSubmitting(true);
    let activeOrderId = createdOrderId;
    let finalOrderPayload = null;

    try {
      if (!activeOrderId) {
        setSubmitPhase('Membuat pesanan...');
        const orderRes = await api.post('/orders', {
          items: [{ productId: item.id, quantity }],
          fulfillmentMethod: form.deliveryMethod,
          shippingAddress,
          pickupSchedule: form.pickupSchedule.trim(),
          serviceFee: feeBreakdown.serviceFee,
          shippingFee: feeBreakdown.shippingFee,
        });

        finalOrderPayload = orderRes.data?.data;
        activeOrderId = finalOrderPayload?.id;

        if (!activeOrderId) {
          throw new Error('Server tidak mengembalikan ID pesanan.');
        }

        setCreatedOrderId(activeOrderId);
      }

      let uploadedProof = false;
      if (proofFile) {
        setSubmitPhase('Mengunggah bukti transfer...');
        const formData = new FormData();
        formData.append('proof', proofFile);

        await api.post(`/orders/${activeOrderId}/payment`, formData);
        uploadedProof = true;
      }

      localStorage.removeItem(CHECKOUT_STORAGE_KEY);

      const resolvedGrandTotal = Number(
        finalOrderPayload?.totalAmount ?? totalAmount,
      );

      registerCheckoutOrder(activeOrderId, {
        customerId: user?.id || null,
        customerEmail: user?.email?.trim().toLowerCase() || '',
        productId: item.id,
        productName: item.name,
        itemType: item.type,
        quantity,
        subtotal: feeBreakdown.subtotal,
        serviceFee: feeBreakdown.serviceFee,
        shippingFee: feeBreakdown.shippingFee,
        distanceKm: feeBreakdown.distanceKm,
        isEstimatedFlat: feeBreakdown.isEstimatedFlat,
        platformCommission: feeBreakdown.platformCommission,
        grandTotal: resolvedGrandTotal,
        totalAmount: resolvedGrandTotal,
        farmerId: farmLocation?.farmerId || null,
        farmerEmail: farmLocation?.email || '',
        farmerProfileId:
          item.farmerId || farmLocation?.farmerProfileId || item.farmer?.id || null,
        farmerName: farmLocation?.farmerName || item.farmer?.farmerName || '',
        farmName: farmLocation?.farmName || item.farmer?.farmName || '',
        deliveryMethod: form.deliveryMethod === 'DELIVERY' ? 'DELIVERY' : 'PICKUP',
        shippingAddress,
        recipientName: form.recipientName.trim(),
        whatsapp: form.whatsapp.trim(),
        pickupSchedule: form.pickupSchedule.trim(),
        notes: form.notes.trim(),
        pickupLocation: farmLocation || null,
      });

      setCompletedOrder({
        id: activeOrderId,
        itemName: item.name,
        itemType: item.type,
        quantity,
        subtotal: feeBreakdown.subtotal,
        serviceFee: feeBreakdown.serviceFee,
        shippingFee: feeBreakdown.shippingFee,
        distanceKm: feeBreakdown.distanceKm,
        isEstimatedFlat: feeBreakdown.isEstimatedFlat,
        totalAmount: resolvedGrandTotal,
        bankName: selectedBank.name,
        deliveryMethod: form.deliveryMethod === 'DELIVERY' ? 'DELIVERY' : 'PICKUP',
        deliveryAddressDisplay: form.deliveryAddress.trim(),
        deliveryLandmark: form.deliveryLandmark.trim(),
        shippingAddress,
        pickupSchedule: form.pickupSchedule.trim(),
        pickupLocation: farmLocation || null,
        recipientName: form.recipientName.trim(),
        estimatedHarvest: item.estimatedHarvest,
        uploadedProof,
        createdAt: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    } catch (error) {
      const msg = getApiErrorMessage(
        error,
        'Gagal memproses pesanan. Pastikan produk tersedia dan backend aktif.',
      );
      if (activeOrderId) {
        setSubmitError(
          `Pesanan #${activeOrderId} sudah dibuat, namun unggah bukti transfer gagal: ${msg}. Anda dapat memilih ulang gambar lalu klik tombol lagi, atau unggah lewat halaman Riwayat Pesanan.`,
        );
      } else {
        setSubmitError(msg);
      }
    } finally {
      setSubmitting(false);
      setSubmitPhase('');
    }
  };

  const adminWhatsAppUrl = `https://wa.me/${FALLBACK_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Halo Admin TANAMIN, saya butuh bantuan terkait verifikasi pesanan ${completedOrder ? `#${completedOrder.id}` : 'checkout saya'
    }.`,
  )}`;

  if (completedOrder) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#18221B] sm:text-3xl">
            Checkout
          </h1>
          <CheckoutStepper currentStep={3} />
        </div>

        <div className="mx-auto mt-8 max-w-2xl rounded-3xl border border-[#E6E1D6] bg-white p-6 text-center shadow-xs sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EBF2EC] text-[#1E4D2B]">
            <CheckCircle2 className="h-9 w-9" />
          </div>

          <h2 className="font-display mt-5 text-2xl font-extrabold tracking-tight text-[#18221B] sm:text-3xl">
            Pesanan Berhasil Dibuat!
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#5A655D]">
            {completedOrder.uploadedProof
              ? 'Admin sedang memverifikasi bukti transfermu. Prosesnya maksimal 1x24 jam.'
              : 'Pesanan Anda telah dicatat. Segera unggah bukti transfer di halaman Riwayat Pesanan agar dapat diverifikasi admin.'}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <span className="rounded-full bg-[#EBF2EC] px-4 py-1.5 text-xs font-bold text-[#1E4D2B] tabular-nums">
              Nomor Pesanan #{completedOrder.id}
            </span>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-800">
              Menunggu Verifikasi Admin
            </span>
          </div>

          <div className="mt-7 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE] p-5 text-left">
            <ol className="space-y-4">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1E4D2B] text-xs font-bold text-white">
                  <Check className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#18221B]">
                    {completedOrder.uploadedProof
                      ? 'Bukti transfer diunggah'
                      : 'Pesanan berhasil dibuat'}
                  </p>
                  <p className="text-xs text-[#5A655D] tabular-nums">
                    Hari ini, {completedOrder.createdAt} WIB
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1E4D2B] text-xs font-bold text-white ring-4 ring-[#EBF2EC] tabular-nums">
                  2
                </span>
                <div>
                  <p className="text-sm font-bold text-[#1E4D2B]">
                    Verifikasi admin
                  </p>
                  <p className="text-xs text-[#5A655D]">
                    Menunggu verifikasi admin (maks. 1x24 jam)
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EBF2EC] text-xs font-bold text-[#1E4D2B] tabular-nums">
                  3
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#18221B]">
                    Dana ditahan di rekening Escrow
                  </p>
                  <p className="text-xs text-[#5A655D]">Setelah verifikasi</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EBF2EC] text-xs font-bold text-[#1E4D2B] tabular-nums">
                  4
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#18221B]">
                    {completedOrder.itemType === 'PRE_ORDER'
                      ? 'Titip Tanam berlangsung'
                      : 'Persiapan hasil panen di kebun'}
                  </p>
                  <p className="text-xs text-[#5A655D] tabular-nums">
                    {completedOrder.estimatedHarvest
                      ? `Estimasi ${formatHarvestDate(
                        completedOrder.estimatedHarvest,
                        'long',
                      )}`
                      : 'Diproses langsung oleh petani mitra'}
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EBF2EC] text-xs font-bold text-[#1E4D2B] tabular-nums">
                  5
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#18221B]">
                    Dana diteruskan ke petani
                  </p>
                  <p className="text-xs text-[#5A655D]">
                    Setelah pesanan diterima dan dikonfirmasi
                  </p>
                </div>
              </li>
            </ol>
          </div>

          <dl className="mt-6 space-y-2.5 border-t border-[#E6E1D6] pt-5 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-[#5A655D]">Produk</dt>
              <dd className="font-bold text-[#18221B] tabular-nums">
                {completedOrder.itemName} × {completedOrder.quantity}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#5A655D]">Metode Pembayaran</dt>
              <dd className="font-semibold text-[#18221B]">
                {completedOrder.bankName}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#5A655D]">Metode Pengambilan</dt>
              <dd className="font-semibold text-[#1E4D2B]">
                {completedOrder.deliveryMethod === 'DELIVERY' ? 'Antar ke Alamat' : 'Ambil di Kebun (Self-Pickup)'}
              </dd>
            </div>
            {completedOrder.deliveryMethod === 'DELIVERY' && completedOrder.deliveryAddressDisplay && (
              <div className="text-left">
                <dt className="text-[#5A655D]">Alamat Pengantaran</dt>
                <dd className="mt-1 font-semibold text-[#18221B]">
                  {completedOrder.deliveryAddressDisplay}
                  {completedOrder.deliveryLandmark ? ` (${completedOrder.deliveryLandmark})` : ''}
                </dd>
              </div>
            )}
            {completedOrder.pickupSchedule && (
              <div className="flex items-center justify-between">
                <dt className="text-[#5A655D]">Estimasi Kedatangan</dt>
                <dd className="font-semibold text-[#18221B] tabular-nums">
                  {new Date(completedOrder.pickupSchedule).toLocaleString(
                    'id-ID',
                    {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    },
                  )}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between">
              <dt className="text-[#5A655D]">Status</dt>
              <dd className="font-semibold text-[#1E4D2B]">
                Menunggu Verifikasi Admin
              </dd>
            </div>
            <div className="space-y-2 border-t border-[#E6E1D6] pt-3">
              <div className="flex items-center justify-between text-xs text-[#5A655D]">
                <dt>Subtotal Komoditas</dt>
                <dd className="font-semibold text-[#18221B] tabular-nums">
                  {formatRupiah(completedOrder.subtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between text-xs text-[#5A655D]">
                <dt>
                  Biaya Ongkir
                  {completedOrder.deliveryMethod === 'DELIVERY'
                    ? completedOrder.distanceKm !== null &&
                      !completedOrder.isEstimatedFlat
                      ? ` (${completedOrder.distanceKm} km)`
                      : ' (Estimasi Flat)'
                    : ' (Ambil di Kebun)'}
                </dt>
                <dd
                  className={`font-semibold tabular-nums ${
                    completedOrder.deliveryMethod === 'DELIVERY'
                      ? 'text-[#18221B]'
                      : 'text-[#1E4D2B]'
                  }`}
                >
                  {completedOrder.deliveryMethod === 'DELIVERY'
                    ? formatRupiah(completedOrder.shippingFee)
                    : 'Gratis'}
                </dd>
              </div>
              <div className="flex items-center justify-between text-xs text-[#5A655D]">
                <dt>Biaya Layanan (2%)</dt>
                <dd className="font-semibold text-[#18221B] tabular-nums">
                  {formatRupiah(completedOrder.serviceFee)}
                </dd>
              </div>
              <div className="flex items-center justify-between border-t border-[#E6E1D6] pt-2.5">
                <dt className="font-bold text-[#18221B]">Total Dibayar</dt>
                <dd className="font-display text-lg font-extrabold tracking-tight text-[#1E4D2B] tabular-nums">
                  {formatRupiah(completedOrder.totalAmount)}
                </dd>
              </div>
            </div>
          </dl>

          {completedOrder.pickupLocation && (
            <div className="mt-6 text-left">
              <FarmMapCard
                mode="preview"
                compact
                location={completedOrder.pickupLocation}
                title="Titik Pengambilan di Kebun Petani"
              />
            </div>
          )}

          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              to="/orders"
              className="rounded-full bg-[#1E4D2B] px-7 py-3 text-sm font-bold text-white transition-colors hover:bg-[#163A20]"
            >
              Lihat Riwayat Pesanan
            </Link>
            <Link
              to="/catalog"
              className="rounded-full border border-[#1E4D2B] bg-white px-7 py-3 text-sm font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
            >
              Kembali ke Katalog
            </Link>
          </div>

          <p className="mt-5 text-xs text-[#5A655D]">
            Butuh bantuan?{' '}
            <a
              href={adminWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#1E4D2B] hover:underline"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Hubungi admin via WhatsApp
            </a>
          </p>
        </div>
      </div>
    );
  }

  const typeMeta = getProductTypeMeta(item?.type);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#18221B] sm:text-3xl">
          Checkout
        </h1>
        <CheckoutStepper currentStep={2} />
      </div>

      {loadingDefaultItem ? (
        <div className="mt-10 flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-[#1E4D2B]" />
        </div>
      ) : !item ? (
        <div className="mt-8 rounded-3xl border border-dashed border-[#E6E1D6] bg-white px-6 py-16 text-center shadow-xs">
          <Sprout className="mx-auto h-11 w-11 text-[#1E4D2B]/45" />
          <h2 className="font-display mt-4 text-lg font-extrabold tracking-tight text-[#18221B]">
            Belum Ada Komoditas Dipilih untuk Checkout
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#5A655D]">
            Pilih komoditas hasil tani atau proyek Titip Tanam terlebih dahulu
            di katalog TANAMIN untuk melanjutkan pemesanan.
          </p>
          <Link
            to="/catalog"
            className="mt-5 inline-flex items-center justify-center rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#163A20]"
          >
            Buka Katalog TANAMIN
          </Link>
        </div>
      ) : (
        <form
          onSubmit={handleSubmitOrder}
          className="mt-8 grid grid-cols-1 items-start gap-7 lg:grid-cols-12"
          noValidate
        >
          <div className="space-y-6 lg:col-span-7 xl:col-span-8">

              <div className="rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
                    Metode Pengiriman
                  </h2>
                  <p className="mt-1 text-xs text-[#5A655D]">
                    Pilih ambil langsung di kebun atau antar ke alamat Anda.
                  </p>
                </div>
                <Link
                  to="/profile"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EBF2EC] px-3 py-1.5 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#1E4D2B] hover:text-white"
                >
                  Ubah data default di Profil Saya →
                </Link>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Metode pengiriman">
                {[
                  {
                    value: 'SELF_PICKUP',
                    title: 'Ambil di Kebun (Self-Pickup)',
                    detail: 'Gratis ongkir · Ambil pesanan langsung di kebun petani.',
                  },
                  {
                    value: 'DELIVERY',
                    title: 'Antar ke Alamat',
                    detail: 'Ongkir otomatis berbasis jarak peta & masuk Escrow.',
                  },
                ].map((method) => (
                  <label key={method.value} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${form.deliveryMethod === method.value ? 'border-[#1E4D2B] bg-[#EBF2EC]' : 'border-[#E6E1D6] bg-[#F7F4EE]/50 hover:border-[#1E4D2B]/50'}`}>
                    <input type="radio" name="deliveryMethod" value={method.value} checked={form.deliveryMethod === method.value} onChange={handleFormChange} className="mt-1 accent-[#1E4D2B]" />
                    <span><span className="block text-sm font-bold text-[#18221B]">{method.title}</span><span className="mt-1 block text-xs text-[#5A655D]">{method.detail}</span></span>
                  </label>
                ))}
              </div>

              {form.deliveryMethod === 'SELF_PICKUP' ? (
              <>
              <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#1E4D2B]/20 bg-[#EBF2EC] p-3.5 text-xs text-[#1E4D2B]">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-bold">
                    Metode Pengambilan: Ambil Langsung di Kebun Petani
                    (Self-Pickup)
                  </p>
                  <p className="mt-0.5 text-[#18221B]/80">
                    Hasil panen dipetik segar dan dapat diambil langsung di
                    lokasi kebun setelah pembayaran terverifikasi Admin dan
                    petani menandai panen siap diambil.
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <FarmMapCard
                  mode="preview"
                  compact
                  location={farmLocation}
                  title="Titik Pengambilan di Kebun Petani"
                />
              </div>
              </>
              ) : (
                <div className="mt-4 rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 p-4 sm:p-5">
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#18221B]">Alamat Pengantaran</p>
                      <p className="mt-1 text-xs text-[#5A655D]">Diisi dari Profil Saya. Perubahan saat checkout berlaku untuk pesanan ini.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link to="/profile" className="inline-flex items-center rounded-full border border-[#1E4D2B]/25 bg-white px-3 py-1.5 text-xs font-bold text-[#1E4D2B] hover:bg-[#EBF2EC]">Ubah default di Profil</Link>
                      <button type="button" onClick={() => setIsEditingDelivery((value) => !value)} className="inline-flex items-center rounded-full bg-[#1E4D2B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#163A20]">{isEditingDelivery ? 'Tutup Edit' : 'Edit Alamat & Maps'}</button>
                    </div>
                  </div>

                  {isEditingDelivery ? (
                    <div className="space-y-4">
                      <div>
                        <label htmlFor="checkout-delivery-address" className="block text-xs font-semibold text-[#5A655D]">Alamat Lengkap Pengantaran</label>
                        <textarea id="checkout-delivery-address" name="deliveryAddress" value={form.deliveryAddress} onChange={handleFormChange} rows={2} required placeholder="Contoh: Perum Cimanggu Hejo Blok C/6, Kota Bogor" className="mt-1.5 w-full resize-y rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20" />
                      </div>
                      <div>
                        <label htmlFor="checkout-delivery-landmark" className="block text-xs font-semibold text-[#5A655D]">Patokan Lokasi</label>
                        <input id="checkout-delivery-landmark" name="deliveryLandmark" value={form.deliveryLandmark} onChange={handleFormChange} placeholder="Contoh: pager ijo, dekat masjid" className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20" />
                      </div>
                      <LocationPickerMap
                        locationType="address"
                        title="Titik Pengantaran di Peta"
                        description="Cari nama tempat, geser pin ke titik tujuan, atau tekan tombol GPS."
                        value={{
                          address: form.deliveryAddress,
                          latitude: form.deliveryLatitude,
                          longitude: form.deliveryLongitude,
                          mapsUrl: form.deliveryMapsUrl,
                          landmark: form.deliveryLandmark,
                          pickupNotes: form.deliveryNote,
                        }}
                        onChange={updateDeliveryMap}
                        onApplyAddress={({ fullAddress }) => {
                          if (!fullAddress) return;
                          setForm((prev) => ({
                            ...prev,
                            deliveryAddress: fullAddress,
                          }));
                          if (submitError) setSubmitError('');
                        }}
                      />
                      <div>
                        <label htmlFor="checkout-delivery-note" className="block text-xs font-semibold text-[#5A655D]">Catatan untuk Petani / Kurir</label>
                        <input id="checkout-delivery-note" name="deliveryNote" value={form.deliveryNote} onChange={handleFormChange} placeholder="Contoh: hubungi saya saat sudah dekat" className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20" />
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <button type="button" onClick={() => setIsEditingDelivery(false)} className="inline-flex flex-1 items-center justify-center rounded-full bg-[#1E4D2B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#163A20]">Simpan untuk Pesanan Ini</button>
                        <button type="button" onClick={handleSaveDeliveryToProfile} className="inline-flex flex-1 items-center justify-center rounded-full border border-[#1E4D2B] bg-white px-4 py-2.5 text-xs font-bold text-[#1E4D2B] hover:bg-[#EBF2EC]">Simpan juga ke Profil Saya</button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-[#E6E1D6] bg-white p-3.5 text-sm text-[#18221B]">
                        <p className="font-bold">{form.deliveryAddress || 'Alamat belum diatur'}</p>
                        {form.deliveryLandmark && <p className="mt-1 text-xs text-[#5A655D]">Patokan: {form.deliveryLandmark}</p>}
                      </div>
                      {deliveryEmbedUrl && hasDeliveryCoordinates ? (
                        <div className="overflow-hidden rounded-xl border border-[#E6E1D6] bg-white">
                          <iframe title="Pratinjau titik alamat pengantaran" src={deliveryEmbedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-48 w-full border-0 sm:h-56" />
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E1D6] px-3.5 py-2.5 text-[11px] text-[#5A655D]">
                            <span className="tabular-nums">Titik Peta: {form.deliveryLatitude && form.deliveryLongitude ? `${Number(form.deliveryLatitude).toFixed(6)}, ${Number(form.deliveryLongitude).toFixed(6)}` : form.deliveryAddress}</span>
                            {deliveryDirectionsUrl && <a href={deliveryDirectionsUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-[#1E4D2B] hover:underline">Buka di Google Maps</a>}
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-[#E6E1D6] bg-white px-4 py-5 text-center text-xs text-[#5A655D]">
                          <p>Titik koordinat belum tersedia. Tandai lokasi atau tempel link Google Maps melalui tombol Edit Alamat &amp; Maps.</p>
                          {form.deliveryMapsUrl && <a href={form.deliveryMapsUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex font-bold text-[#1E4D2B] underline">Buka di Google Maps</a>}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-3 rounded-xl border border-[#1E4D2B]/15 bg-[#EBF2EC] p-3.5 text-xs leading-relaxed text-[#1E4D2B]">
                    {!feeBreakdown.isEstimatedFlat && feeBreakdown.distanceKm !== null ? (
                      <span>
                        Ongkos kirim sebesar{' '}
                        <strong className="tabular-nums">
                          {formatRupiah(shippingFee)}
                        </strong>{' '}
                        (jarak estimasi{' '}
                        <strong className="tabular-nums">
                          {feeBreakdown.distanceKm} km
                        </strong>{' '}
                        dari kebun petani) sudah dihitung otomatis dan termasuk
                        dalam Total Pembayaran Escrow. Tidak perlu membayar
                        ongkir tambahan di tempat.
                      </span>
                    ) : (
                      <span>
                        Estimasi ongkos kirim flat{' '}
                        <strong className="tabular-nums">
                          {formatRupiah(shippingFee)}
                        </strong>{' '}
                        sudah termasuk dalam Total Pembayaran Escrow. Tandai
                        titik peta tujuan untuk menghitung ongkir presisi sesuai
                        jarak dari kebun.
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="checkout-recipient"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    {form.deliveryMethod === 'DELIVERY' ? 'Nama Penerima / Pembeli' : 'Nama Pengambil / Pembeli'}
                  </label>
                  <input
                    id="checkout-recipient"
                    name="recipientName"
                    type="text"
                    required
                    value={form.recipientName}
                    onChange={handleFormChange}
                    placeholder="Masukkan nama lengkap pengambil"
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-whatsapp"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Nomor WhatsApp Aktif
                  </label>
                  <input
                    id="checkout-whatsapp"
                    name="whatsapp"
                    type="tel"
                    required
                    value={form.whatsapp}
                    onChange={handleFormChange}
                    placeholder="08xxxxxxxxxx"
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] tabular-nums placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                  <p className="mt-1 text-[11px] text-[#5A655D]">
                    {form.deliveryMethod === 'DELIVERY' ? 'Digunakan petani/kurir untuk koordinasi pengantaran ke alamat Anda.' : 'Digunakan untuk koordinasi jadwal ambil panen dengan petani.'}
                  </p>
                </div>
              </div>

              {form.deliveryMethod === 'SELF_PICKUP' && <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="checkout-pickup-schedule"
                    className="flex items-center gap-1.5 text-sm font-semibold text-[#5A655D]"
                  >
                    <Calendar className="h-3.5 w-3.5 text-[#1E4D2B]" />
                    Estimasi Tanggal / Jam Kedatangan{' '}
                    <span className="font-normal text-[#5A655D]/75">
                      (Opsional)
                    </span>
                  </label>
                  <input
                    id="checkout-pickup-schedule"
                    name="pickupSchedule"
                    type="datetime-local"
                    value={form.pickupSchedule}
                    onChange={handleFormChange}
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] tabular-nums focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-notes"
                    className="block text-sm font-semibold text-[#5A655D]"
                  >
                    Catatan untuk Petani{' '}
                    <span className="font-normal text-[#5A655D]/75">
                      (Opsional)
                    </span>
                  </label>
                  <input
                    id="checkout-notes"
                    name="notes"
                    type="text"
                    value={form.notes}
                    onChange={handleFormChange}
                    placeholder="Contoh: Mohon dipetik segar pagi sebelum diambil"
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-4 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/20"
                  />
                </div>
              </div>}
            </div>

            <div className="rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
                    Pembayaran Transfer Bank (Escrow)
                  </h2>
                  <p className="mt-0.5 text-xs text-[#5A655D]">
                    Dana ditampung aman di rekening Escrow TANAMIN hingga
                    pesanan Anda terkonfirmasi.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-3 py-1 text-xs font-bold text-[#1E4D2B]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Escrow Aman
                </span>
              </div>

              <div className="mt-5 space-y-3" role="radiogroup">
                {ESCROW_BANKS.map((bank) => {
                  const isSelected = selectedBankId === bank.id;
                  return (
                    <label
                      key={bank.id}
                      className={`flex cursor-pointer items-center justify-between rounded-xl border p-4 transition-all ${isSelected
                        ? 'border-[#1E4D2B] bg-[#EBF2EC]'
                        : 'border-[#E6E1D6] bg-[#F7F4EE]/50 hover:border-[#1E4D2B]/40'
                        }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="bankMethod"
                          value={bank.id}
                          checked={isSelected}
                          onChange={() => setSelectedBankId(bank.id)}
                          className="h-4 w-4 accent-[#1E4D2B]"
                        />
                        <div>
                          <p className="text-sm font-bold text-[#18221B]">
                            {bank.name}
                          </p>
                          <p className="text-xs text-[#5A655D]">{bank.note}</p>
                        </div>
                      </div>
                      <span className="hidden rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-1 text-xs font-bold text-[#1E4D2B] sm:inline-block">
                        {bank.id}
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-col justify-between gap-4 rounded-xl border border-[#E6E1D6] bg-[#F7F4EE] p-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xs font-medium text-[#5A655D]">
                    Transfer ke rekening Escrow {selectedBank.name}
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold tracking-wide text-[#18221B] tabular-nums">
                    {selectedBank.formattedNumber}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#5A655D]">
                    a.n. {selectedBank.accountHolder}
                  </p>
                  <p className="mt-1.5 text-xs font-bold text-[#1E4D2B] tabular-nums">
                    Nominal Transfer: {formatRupiah(totalAmount)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyAccount}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#1E4D2B] bg-white px-4 py-2 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
                >
                  {copiedAccount ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Tersalin!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Salin No. Rekening
                    </>
                  )}
                </button>
              </div>

              <div className="mt-5">
                <label className="block text-sm font-semibold text-[#5A655D]">
                  Unggah Bukti Transfer
                </label>
                <p className="mt-0.5 text-xs text-[#5A655D]">
                  Lampirkan foto atau tangkapan layar bukti transfer (JPG, JPEG,
                  PNG, atau WebP, maks. 5 MB).
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    handleSelectProofFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {!proofFile ? (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-9 text-center transition-colors ${isDragging
                      ? 'border-[#1E4D2B] bg-[#EBF2EC]'
                      : 'border-[#E6E1D6] bg-[#F7F4EE]/60 hover:border-[#1E4D2B] hover:bg-[#EBF2EC]/40'
                      }`}
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF2EC] text-[#1E4D2B]">
                      <Upload className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-[#18221B]">
                      Seret &amp; lepas file di sini, atau klik untuk memilih
                    </p>
                    <p className="mt-1 text-xs text-[#5A655D]">
                      Format .jpg, .jpeg, .png, .webp · Maksimal 5 MB
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/60 p-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      <img
                        src={proofPreviewUrl}
                        alt="Pratinjau bukti transfer"
                        className="h-28 w-28 shrink-0 rounded-xl border border-[#E6E1D6] bg-white object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E4D2B]">
                          <FileImage className="h-4 w-4 shrink-0" />
                          <span>Bukti Transfer Siap Diunggah</span>
                        </div>
                        <p className="mt-1 truncate text-sm font-semibold text-[#18221B]">
                          {proofFile.name}
                        </p>
                        <p className="text-xs text-[#5A655D] tabular-nums">
                          {(proofFile.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="rounded-lg border border-[#1E4D2B] bg-white px-3 py-1.5 text-xs font-semibold text-[#1E4D2B] hover:bg-[#EBF2EC]"
                          >
                            Ganti Gambar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setProofFile(null);
                              setFileError('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {fileError && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-red-600">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {fileError}
                  </p>
                )}
              </div>
            </div>
          </div>

          <aside className="lg:sticky lg:top-24 lg:col-span-5 xl:col-span-4">
            <div className="rounded-2xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
              <h2 className="font-display text-lg font-extrabold tracking-tight text-[#18221B]">
                Ringkasan Pesanan
              </h2>

              {item && (
                <div className="mt-4 flex gap-3.5 border-b border-[#E6E1D6] pb-5">
                  {itemPhoto ? (
                    <img
                      src={itemPhoto}
                      alt={item.name}
                      className="h-20 w-20 shrink-0 rounded-xl border border-[#E6E1D6] object-cover"
                    />
                  ) : (
                    <PhotoPlaceholder
                      tone={item.type === 'PRE_ORDER' ? 'green' : 'warm'}
                      icon={item.type === 'PRE_ORDER' ? 'sprout' : 'wheat'}
                      compact
                      className="h-20 w-20 shrink-0 rounded-xl"
                      iconClassName="h-6 w-6"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-bold text-[#1E4D2B]">
                      <Sprout className="h-3 w-3" />
                      {typeMeta.shortLabel}
                    </span>
                    <h3 className="font-display mt-1 line-clamp-2 text-sm font-bold tracking-tight text-[#18221B]">
                      {item.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#5A655D]">
                      {farmLocation?.farmName ||
                        item.farmer?.farmName ||
                        farmLocation?.farmerName ||
                        'Kebun Mitra TANAMIN'}
                      {farmLocation?.address || item.farmer?.location
                        ? `, ${farmLocation?.address || item.farmer?.location}`
                        : ''}
                    </p>

                    <div className="mt-2.5 inline-flex items-center rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        disabled={quantity <= 1 || Boolean(createdOrderId)}
                        className="p-1.5 text-[#18221B] hover:text-[#1E4D2B] disabled:opacity-40"
                        aria-label="Kurangi jumlah"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[2.25rem] text-center text-xs font-extrabold text-[#18221B] tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setQuantity((q) => Math.min(maxStock, q + 1))
                        }
                        disabled={quantity >= maxStock || Boolean(createdOrderId)}
                        className="p-1.5 text-[#18221B] hover:text-[#1E4D2B] disabled:opacity-40"
                        aria-label="Tambah jumlah"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <dl className="mt-5 space-y-2.5 text-sm">
                <div className="flex items-center justify-between text-[#5A655D]">
                  <dt>Harga Satuan</dt>
                  <dd className="font-semibold text-[#18221B] tabular-nums">
                    {formatRupiah(unitPrice)}
                  </dd>
                </div>
                <div className="flex items-center justify-between text-[#5A655D]">
                  <dt>Kuantitas</dt>
                  <dd className="font-semibold text-[#18221B] tabular-nums">
                    {quantity} {item?.type === 'PRE_ORDER' ? 'slot/kg' : 'kg'}
                  </dd>
                </div>
                <div className="flex items-center justify-between text-[#5A655D]">
                  <dt>Subtotal Komoditas</dt>
                  <dd className="font-semibold text-[#18221B] tabular-nums">
                    {formatRupiah(subtotal)}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3 text-[#5A655D]">
                  <dt>
                    <span className="block">Biaya Ongkir</span>
                    <span className="block text-[11px] text-[#5A655D]/85 tabular-nums">
                      {form.deliveryMethod !== 'DELIVERY'
                        ? 'Ambil di Kebun'
                        : !feeBreakdown.isEstimatedFlat &&
                            feeBreakdown.distanceKm !== null
                          ? `Estimasi jarak ${feeBreakdown.distanceKm} km`
                          : 'Estimasi Flat'}
                    </span>
                  </dt>
                  <dd
                    className={`shrink-0 font-bold tabular-nums ${
                      form.deliveryMethod !== 'DELIVERY'
                        ? 'text-[#1E4D2B]'
                        : 'text-[#18221B]'
                    }`}
                  >
                    {form.deliveryMethod !== 'DELIVERY'
                      ? 'Gratis'
                      : formatRupiah(shippingFee)}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3 text-[#5A655D]">
                  <dt>
                    <span className="block">Biaya Layanan (2%)</span>
                    <span className="block text-[11px] text-[#5A655D]/85">
                      Perlindungan dana Escrow TANAMIN
                    </span>
                  </dt>
                  <dd className="shrink-0 font-semibold text-[#18221B] tabular-nums">
                    {formatRupiah(serviceFee)}
                  </dd>
                </div>

                <div className="flex items-center justify-between border-t border-[#E6E1D6] pt-3.5">
                  <dt className="text-base font-extrabold text-[#18221B]">
                    Total Pembayaran
                  </dt>
                  <dd className="font-display text-xl font-extrabold tracking-tight text-[#1E4D2B] tabular-nums">
                    {formatRupiah(totalAmount)}
                  </dd>
                </div>
              </dl>

              <label className="mt-5 flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#5A655D]">
                <input
                  type="checkbox"
                  name="agreed"
                  checked={form.agreed}
                  onChange={handleFormChange}
                  className="mt-0.5 h-4 w-4 rounded accent-[#1E4D2B]"
                />
                <span>
                  Saya menyetujui Syarat &amp; Ketentuan serta kebijakan
                  transaksi Escrow TANAMIN.
                </span>
              </label>

              {submitError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-3.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#163A20] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting
                  ? submitPhase || 'Memproses Pesanan...'
                  : 'Buat Pesanan & Kirim Bukti'}
              </button>

              <p className="mt-3 text-center text-[11px] text-[#5A655D]">
                Bukti transfer dapat diunggah sekarang atau menyusul di halaman
                Riwayat Pesanan.
              </p>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}
