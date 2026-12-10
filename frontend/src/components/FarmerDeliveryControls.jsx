import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Package,
  Truck,
  X,
} from 'lucide-react';
import api from '../api/axios';

const DELIVERY_STAGES = [
  {
    value: 'PREPARING',
    label: 'Disiapkan Petani',
    shortLabel: 'Disiapkan Petani',
    description: 'Panen sedang dikemas dan disiapkan di kebun.',
    pillClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  {
    value: 'ON_THE_WAY',
    label: 'Sedang Diantar ke Alamat',
    shortLabel: 'Sedang Diantar',
    description: 'Pesanan dalam perjalanan menuju alamat pembeli.',
    pillClass: 'border-[#1E4D2B]/25 bg-[#EBF2EC] text-[#1E4D2B]',
  },
  {
    value: 'ARRIVED',
    label: 'Sudah Tiba di Alamat',
    shortLabel: 'Sudah Tiba',
    description: 'Pesanan telah sampai di lokasi pengantaran pembeli.',
    pillClass: 'border-[#1E4D2B] bg-[#1E4D2B] text-white',
  },
];

function getStageMeta(stageValue) {
  return (
    DELIVERY_STAGES.find((item) => item.value === stageValue) ||
    DELIVERY_STAGES[0]
  );
}

export function DeliveryStatusPill({ orderId, isCompleted = false }) {
  const [savedTracking, setSavedTracking] = useState(null);

  useEffect(() => {
    let active = true;
    api.get(`/orders/${encodeURIComponent(orderId)}/farmer-update`)
      .then(({ data }) => { if (active) setSavedTracking(data?.data || null); })
      .catch(() => { if (active) setSavedTracking(null); });
    return () => { active = false; };
  }, [orderId]);

  if (isCompleted) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-3 py-1 text-xs font-semibold text-[#1E4D2B]">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>
          Terkirim
          {savedTracking?.courierInfo
            ? ` • ${savedTracking.courierInfo}`
            : ''}
        </span>
      </span>
    );
  }

  const activeStageMeta = getStageMeta(savedTracking?.deliveryStatus || 'PREPARING');

  return (
    <span
      className={`inline-flex flex-wrap items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${activeStageMeta.pillClass}`}
    >
      {savedTracking?.deliveryStatus === 'ON_THE_WAY' ? (
        <Truck className="h-3.5 w-3.5 shrink-0" />
      ) : savedTracking?.deliveryStatus === 'ARRIVED' ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <Package className="h-3.5 w-3.5 shrink-0" />
      )}
      <span>Status Antar: {activeStageMeta.shortLabel}</span>
      {savedTracking?.courierInfo && (
        <span className="opacity-90">• {savedTracking.courierInfo}</span>
      )}
      {savedTracking?.estimatedArrival && (
        <span className="inline-flex items-center gap-1 opacity-90 tabular-nums">
          <span>•</span>
          <Clock className="h-3 w-3 shrink-0" />
          <span>{savedTracking.estimatedArrival}</span>
        </span>
      )}
    </span>
  );
}

export default function FarmerDeliveryControls({
  orderId,
  orderCode = '',
  buyerName = '',
  address = '',
  landmark = '',
  mapsUrl = '',
  isCompleted = false,
  triggerOnly = false,
  buttonLabel = 'Update Antar',
  buttonClassName = '',
  onSaved,
}) {
  const [savedTracking, setSavedTracking] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [stage, setStage] = useState(() => savedTracking?.deliveryStatus || 'PREPARING');
  const [courierInfo, setCourierInfo] = useState(
    () => savedTracking?.courierInfo || '',
  );
  const [estimatedArrival, setEstimatedArrival] = useState(
    () => savedTracking?.estimatedArrival || '',
  );
  const [pickupSchedule, setPickupSchedule] = useState('');
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    let active = true;
    api.get(`/orders/${encodeURIComponent(orderId)}/farmer-update`)
      .then(({ data }) => {
        if (!active) return;
        const latest = data?.data || null;
        setSavedTracking(latest);
        setStage(latest?.deliveryStatus || 'PREPARING');
        setCourierInfo(latest?.courierInfo || '');
        setEstimatedArrival(latest?.estimatedArrival || '');
        setPickupSchedule(latest?.pickupSchedule || '');
      })
      .catch(() => { if (active) setSavedTracking(null); });
    return () => { active = false; };
  }, [orderId]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!justSaved) return undefined;
    const timer = setTimeout(() => setJustSaved(false), 2600);
    return () => clearTimeout(timer);
  }, [justSaved]);

  const handleOpenModal = () => {
    const latest = savedTracking || {};
    setSavedTracking(latest);
    setStage(latest?.deliveryStatus || 'PREPARING');
    setCourierInfo(latest?.courierInfo || '');
    setEstimatedArrival(latest?.estimatedArrival || '');
    setPickupSchedule(latest?.pickupSchedule || '');
    setIsOpen(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    try {
      const { data } = await api.patch(`/orders/${encodeURIComponent(orderId)}/farmer-update`, {
        deliveryStatus: stage,
        courierInfo,
        estimatedArrival,
        pickupSchedule,
      });
      setSavedTracking(data?.data || null);
      setIsOpen(false);
      setJustSaved(true);
      onSaved?.('Status pengantaran berhasil diperbarui dan tersimpan untuk Pembeli.');
    } catch {
      onSaved?.('Gagal menyimpan status pengantaran ke server. Coba lagi.');
    }
  };

  const activeStageMeta = getStageMeta(savedTracking?.deliveryStatus || 'PREPARING');
  const displayOrderCode = orderCode || `#${orderId}`;

  if (isCompleted) {
    if (triggerOnly) return null;
    return (
      <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E4D2B]">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          <span>
            Terkirim
            {savedTracking?.courierInfo
              ? ` • ${savedTracking.courierInfo}`
              : ''}
          </span>
        </span>
      </div>
    );
  }

  const modalContent =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`delivery-modal-title-${orderId}`}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          >
            <div
              onClick={(event) => event.stopPropagation()}
              className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#E6E1D6] bg-[#F7F4EE]/70 px-5 py-4">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EBF2EC] text-[#1E4D2B]">
                    <Truck className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3
                      id={`delivery-modal-title-${orderId}`}
                      className="font-display text-base font-extrabold tracking-tight text-[#18221B]"
                    >
                      Update Tracker Pengantaran
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-[#5A655D] tabular-nums">
                      {displayOrderCode}
                      {buyerName ? ` • ${buyerName}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Tutup modal tracker pengantaran"
                  className="rounded-full p-1.5 text-[#5A655D] transition-colors hover:bg-[#E6E1D6]/60 hover:text-[#18221B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={handleSave}
                className="flex flex-1 flex-col overflow-y-auto"
              >
                <div className="space-y-4 p-5">
                  {(address || mapsUrl) && (
                    <div className="rounded-xl border border-[#E6E1D6] bg-[#F7F4EE] p-3">
                      <div className="flex items-start gap-2 text-xs">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-[#18221B]">
                            Alamat Tujuan Pembeli
                          </p>
                          {address && (
                            <p className="mt-0.5 leading-relaxed text-[#5A655D]">
                              {address}
                            </p>
                          )}
                          {landmark && (
                            <p className="mt-0.5 text-[11px] text-[#5A655D]">
                              Patokan: {landmark}
                            </p>
                          )}
                          {mapsUrl && (
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#1E4D2B] hover:underline"
                            >
                              <span>Buka Pin Maps</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-bold text-[#18221B]">
                      Status Pengantaran
                    </p>
                    <div
                      className="mt-2 space-y-2"
                      role="radiogroup"
                      aria-label="Status pengantaran"
                    >
                      {DELIVERY_STAGES.map((option) => {
                        const selected = stage === option.value;
                        return (
                          <label
                            key={option.value}
                            className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                              selected
                                ? 'border-[#1E4D2B] bg-[#EBF2EC]'
                                : 'border-[#E6E1D6] bg-white hover:border-[#1E4D2B]/40 hover:bg-[#F7F4EE]/60'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`delivery-stage-${orderId}`}
                              value={option.value}
                              checked={selected}
                              onChange={() => setStage(option.value)}
                              className="mt-0.5 h-4 w-4 accent-[#1E4D2B]"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block text-xs font-bold text-[#18221B]">
                                {option.label}
                              </span>
                              <span className="mt-0.5 block text-[11px] text-[#5A655D]">
                                {option.description}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`delivery-courier-${orderId}`}
                      className="block text-xs font-bold text-[#18221B]"
                    >
                      Info Kurir / Kendaraan
                    </label>
                    <input
                      id={`delivery-courier-${orderId}`}
                      type="text"
                      value={courierInfo}
                      onChange={(event) => setCourierInfo(event.target.value)}
                      placeholder="Kurir Kebun - Motor"
                      className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/55 px-3.5 py-2.5 text-xs text-[#18221B] placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`pickup-schedule-${orderId}`}
                      className="block text-xs font-bold text-[#18221B]"
                    >
                      Jadwal Ambil
                    </label>
                    <input
                      id={`pickup-schedule-${orderId}`}
                      type="text"
                      value={pickupSchedule}
                      onChange={(event) => setPickupSchedule(event.target.value)}
                      placeholder="Contoh: 12 Desember, pukul 09.00"
                      className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/55 px-3.5 py-2.5 text-xs text-[#18221B] placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`delivery-eta-${orderId}`}
                      className="block text-xs font-bold text-[#18221B]"
                    >
                      Estimasi Tiba
                    </label>
                    <input
                      id={`delivery-eta-${orderId}`}
                      type="text"
                      value={estimatedArrival}
                      onChange={(event) =>
                        setEstimatedArrival(event.target.value)
                      }
                      placeholder="Hari ini, Jam 17.30"
                      className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/55 px-3.5 py-2.5 text-xs text-[#18221B] placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-[#E6E1D6] bg-[#F7F4EE]/50 px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="rounded-full border border-[#E6E1D6] bg-white px-4 py-2 text-xs font-bold text-[#5A655D] transition-colors hover:bg-[#F7F4EE] hover:text-[#18221B]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1E4D2B] px-5 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Simpan Status Antar
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <div className="inline-flex flex-wrap items-center gap-1.5">
        {!triggerOnly && (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${activeStageMeta.pillClass}`}
          >
            {savedTracking?.deliveryStatus === 'ON_THE_WAY' ? (
              <Truck className="h-3 w-3 shrink-0" />
            ) : savedTracking?.deliveryStatus === 'ARRIVED' ? (
              <CheckCircle2 className="h-3 w-3 shrink-0" />
            ) : (
              <Package className="h-3 w-3 shrink-0" />
            )}
            <span>{activeStageMeta.shortLabel}</span>
            {savedTracking?.estimatedArrival && (
              <span className="inline-flex items-center gap-0.5 opacity-85 tabular-nums">
                <span>•</span>
                <Clock className="h-2.5 w-2.5 shrink-0" />
                <span className="max-w-[120px] truncate">
                  {savedTracking.estimatedArrival}
                </span>
              </span>
            )}
          </span>
        )}

        <button
          type="button"
          onClick={handleOpenModal}
          className={
            buttonClassName ||
            'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1E4D2B]/25 bg-[#EBF2EC] px-3 py-1.5 text-xs font-semibold text-[#1E4D2B] transition-colors hover:bg-[#DDE9DF]'
          }
        >
          <Truck className="h-3.5 w-3.5 shrink-0" />
          <span>{buttonLabel}</span>
        </button>

        {justSaved && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1E4D2B]">
            <Check className="h-3 w-3" />
            Tersimpan
          </span>
        )}
      </div>

      {modalContent}
    </>
  );
}
