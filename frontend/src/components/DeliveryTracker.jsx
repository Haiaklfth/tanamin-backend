import { Check, CheckCircle2, MapPin, Package, Route, Sprout } from 'lucide-react';

const TRACKING_STAGES = [
  { value: 'PAYMENT_APPROVED', label: 'Pembayaran Terverifikasi', icon: Check },
  { value: 'PREPARING', label: 'Disiapkan Petani', icon: Sprout },
  { value: 'ON_THE_WAY', label: 'Sedang Diantar ke Alamat', icon: Route },
  { value: 'ARRIVED', label: 'Pesanan Tiba / Selesai', icon: Package },
];

const STAGE_INDEXES = {
  PREPARING: 1,
  ON_THE_WAY: 2,
  ARRIVED: 3,
  COMPLETED: 3,
};

export default function DeliveryTracker({
  stage = 'PREPARING',
  orderStatus = '',
  isCompleted = false,
  courierInfo = '',
  estimatedArrival = '',
}) {
  const completed =
    Boolean(isCompleted) ||
    orderStatus === 'COMPLETED' ||
    stage === 'COMPLETED';
  const effectiveStage = completed ? 'COMPLETED' : stage;
  const currentIndex = STAGE_INDEXES[effectiveStage] ?? 1;

  return (
    <section
      className="rounded-2xl border border-[#1E4D2B]/15 bg-[#EBF2EC] p-4 sm:p-5"
      aria-label="Status pengantaran"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-extrabold text-[#18221B]">
          Status Pengantaran
        </h3>
        {completed && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#1E4D2B] px-2.5 py-0.5 text-[11px] font-bold text-white">
            <CheckCircle2 className="h-3 w-3" />
            Selesai Diterima
          </span>
        )}
      </div>

      <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4 sm:gap-2">
        {TRACKING_STAGES.map((item, index) => {
          const StageIcon = item.icon;
          const done = completed || index <= currentIndex;
          const showCheck = completed || index < currentIndex;
          return (
            <li
              key={item.value}
              className="flex items-start gap-3 sm:flex-col sm:items-center sm:text-center"
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                  done
                    ? 'bg-[#1E4D2B] text-white'
                    : 'border border-[#1E4D2B]/20 bg-white text-[#5A655D]'
                }`}
              >
                {showCheck ? (
                  <Check className="h-4 w-4" strokeWidth={2.5} />
                ) : (
                  <StageIcon className="h-4 w-4" />
                )}
              </span>
              <span
                className={`pt-1 text-xs font-bold ${
                  done ? 'text-[#1E4D2B]' : 'text-[#5A655D]'
                }`}
              >
                {item.label}
              </span>
            </li>
          );
        })}
      </ol>

      {(effectiveStage === 'ON_THE_WAY' ||
        effectiveStage === 'ARRIVED' ||
        completed) &&
        (courierInfo || estimatedArrival) && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl border border-[#1E4D2B]/15 bg-white px-3.5 py-3 text-xs text-[#5A655D]">
            {courierInfo && (
              <span>
                <strong className="text-[#18221B]">Kurir / Kendaraan:</strong>{' '}
                {courierInfo}
              </span>
            )}
            {estimatedArrival && !completed && (
              <span>
                <strong className="text-[#18221B]">Estimasi tiba:</strong>{' '}
                {estimatedArrival}
              </span>
            )}
            <MapPin className="ml-auto hidden h-4 w-4 text-[#1E4D2B] sm:block" />
          </div>
        )}
    </section>
  );
}
