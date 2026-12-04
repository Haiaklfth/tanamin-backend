import { useState } from 'react';
import { CheckCircle2, Route } from 'lucide-react';
import { getDeliveryTracking, saveDeliveryTracking } from '../utils/orderSync';

export default function FarmerDeliveryControls({ orderId, onSaved }) {
  const saved = getDeliveryTracking(orderId);
  const [stage, setStage] = useState(saved?.stage || 'PREPARING');
  const [courierInfo, setCourierInfo] = useState(saved?.courierInfo || '');
  const [estimatedArrival, setEstimatedArrival] = useState(saved?.estimatedArrival || '');

  const handleSave = () => {
    saveDeliveryTracking(orderId, { stage, courierInfo, estimatedArrival });
    onSaved?.('Status pengantaran berhasil diperbarui. Pembeli dapat melihat tracker di Pesanan Saya.');
  };

  return (
    <div className="mt-3 min-w-64 rounded-xl border border-[#1E4D2B]/15 bg-[#EBF2EC] p-3 text-left">
      <p className="flex items-center gap-1.5 text-xs font-bold text-[#1E4D2B]"><Route className="h-3.5 w-3.5" />Update Tracker Pengantaran</p>
      <label className="mt-2 block text-[11px] font-semibold text-[#5A655D]" htmlFor={`delivery-stage-${orderId}`}>Status</label>
      <select id={`delivery-stage-${orderId}`} value={stage} onChange={(event) => setStage(event.target.value)} className="mt-1 w-full rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-2 text-xs text-[#18221B] focus:border-[#1E4D2B] focus:outline-none">
        <option value="PREPARING">Disiapkan Petani</option>
        <option value="ON_THE_WAY">Sedang Diantar ke Alamat</option>
        <option value="ARRIVED">Sudah Tiba di Alamat</option>
      </select>
      <label className="mt-2 block text-[11px] font-semibold text-[#5A655D]" htmlFor={`delivery-courier-${orderId}`}>Info Kurir / Kendaraan</label>
      <input id={`delivery-courier-${orderId}`} value={courierInfo} onChange={(event) => setCourierInfo(event.target.value)} placeholder="Contoh: Kurir Kebun - Motor" className="mt-1 w-full rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-2 text-xs text-[#18221B] placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:outline-none" />
      <label className="mt-2 block text-[11px] font-semibold text-[#5A655D]" htmlFor={`delivery-eta-${orderId}`}>Estimasi Tiba</label>
      <input id={`delivery-eta-${orderId}`} value={estimatedArrival} onChange={(event) => setEstimatedArrival(event.target.value)} placeholder="Contoh: Hari ini, 16.30 WIB" className="mt-1 w-full rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-2 text-xs text-[#18221B] placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:outline-none" />
      <button type="button" onClick={handleSave} className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#1E4D2B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#163A20]"><CheckCircle2 className="h-3.5 w-3.5" />Update Status Antar</button>
    </div>
  );
}
