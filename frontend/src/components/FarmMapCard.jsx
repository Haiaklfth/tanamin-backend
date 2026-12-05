import { MapPin, Navigation } from 'lucide-react';
import LocationPickerMap from './LocationPickerMap';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsEmbedUrl,
  buildLocationQuery,
} from '../utils/locationSync';

export default function FarmMapCard({
  mode = 'preview',
  location = null,
  compact = false,
  title = 'Lokasi Kebun & Titik Pengambilan Panen',
  value = {},
  locationType = 'farm',
  description = '',
  showPickupNotes,
  onChange,
  onApplyAddress,
}) {
  if (mode === 'picker') {
    return (
      <LocationPickerMap
        title={title}
        description={description}
        locationType={locationType}
        value={value}
        onChange={onChange}
        onApplyAddress={onApplyAddress}
        showPickupNotes={
          showPickupNotes !== undefined
            ? showPickupNotes
            : locationType !== 'address'
        }
      />
    );
  }

  const query = buildLocationQuery(location);
  const embedUrl = buildGoogleMapsEmbedUrl(location);
  const directionsUrl = buildGoogleMapsDirectionsUrl(location);
  const hasCoords =
    location?.latitude !== null &&
    location?.latitude !== undefined &&
    location?.latitude !== '' &&
    location?.longitude !== null &&
    location?.longitude !== undefined &&
    location?.longitude !== '';

  if (!query) {
    return (
      <div className="rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/70 p-4 text-center">
        <MapPin className="mx-auto h-5 w-5 text-[#1E4D2B]/50" />
        <p className="mt-1.5 text-xs font-semibold text-[#18221B]">
          Titik lokasi kebun belum ditandai oleh petani
        </p>
        <p className="mt-0.5 text-[11px] text-[#5A655D]">
          Hubungi petani via WhatsApp untuk koordinasi alamat pengambilan hasil
          panen.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white shadow-2xs ${
        compact ? '' : 'shadow-xs'
      }`}
    >
      <div
        className={`flex flex-wrap items-start justify-between gap-3 border-b border-[#E6E1D6] bg-[#F7F4EE]/70 ${
          compact ? 'px-4 py-3' : 'px-5 py-4'
        }`}
      >
        <div className="min-w-0">
          <p className="font-display flex items-center gap-1.5 text-sm font-bold tracking-tight text-[#18221B]">
            <MapPin className="h-4 w-4 shrink-0 text-[#1E4D2B]" />
            <span className="truncate">{location?.farmName || title}</span>
          </p>
          {location?.farmerName && (
            <p className="mt-0.5 text-xs font-medium text-[#1E4D2B]">
              Petani: {location.farmerName}
            </p>
          )}
          {location?.address && (
            <p className="mt-0.5 text-xs leading-relaxed text-[#5A655D]">
              {location.address}
            </p>
          )}
          {location?.pickupNotes && (
            <p className="mt-1 text-[11px] font-medium text-[#5A655D]">
              Patokan:{' '}
              <span className="text-[#18221B]">{location.pickupNotes}</span>
            </p>
          )}
        </div>

        {hasCoords && (
          <span className="shrink-0 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-2.5 py-1 text-[11px] font-semibold text-[#1E4D2B] tabular-nums">
            {Number(location.latitude).toFixed(5)},{' '}
            {Number(location.longitude).toFixed(5)}
          </span>
        )}
      </div>

      <div className="bg-[#EAE5DC]">
        <iframe
          title={`Google Maps ${location?.farmName || 'Lokasi Kebun'}`}
          src={embedUrl}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className={`w-full border-0 ${compact ? 'h-48' : 'h-64'}`}
        />
      </div>

      <div
        className={`flex flex-wrap items-center justify-between gap-3 bg-white ${
          compact ? 'px-4 py-3' : 'px-5 py-3.5'
        }`}
      >
        <span className="text-[11px] text-[#5A655D]">
          {hasCoords
            ? 'Titik koordinat terverifikasi dari mitra petani'
            : 'Lokasi berdasarkan alamat terdaftar kebun'}
        </span>

        {directionsUrl && (
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20]"
          >
            <Navigation className="h-3.5 w-3.5" />
            Buka Rute di Google Maps
          </a>
        )}
      </div>
    </div>
  );
}
