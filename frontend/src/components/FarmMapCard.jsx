import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Crosshair,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  Navigation,
  Search,
} from 'lucide-react';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsEmbedUrl,
  buildLocationQuery,
  parseGoogleMapsLink,
} from '../utils/locationSync';

export default function FarmMapCard({
  mode = 'preview',
  location = null,
  compact = false,
  title = 'Lokasi Kebun & Titik Pengambilan Panen',
  value = {},
  farmName = '',
  searchContext = '',
  locationType = 'farm',
  description = '',
  onChange,
}) {
  const [searchingAddress, setSearchingAddress] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [pickerFeedback, setPickerFeedback] = useState(null);

  if (mode === 'picker') {
    const isPersonalAddress = locationType === 'address';
    const locationLabel = isPersonalAddress ? 'domisili' : 'kebun';
    const address = value.address ?? '';
    const latitude = value.latitude ?? '';
    const longitude = value.longitude ?? '';
    const mapsUrl = value.mapsUrl ?? '';
    const landmark = value.landmark ?? '';
    const pickupNotes = value.pickupNotes ?? '';

    const updateFields = (patch) => {
      onChange?.({
        address,
        latitude,
        longitude,
        mapsUrl,
        landmark,
        pickupNotes,
        ...patch,
      });
    };

    const handleSearchOnMap = async () => {
      const queryText = [address, searchContext, farmName]
        .filter(Boolean)
        .join(', ')
        .trim();
      if (!queryText) {
        setPickerFeedback({
          tone: 'error',
          text: 'Isi alamat terlebih dahulu sebelum mencari di peta.',
        });
        return;
      }

      setSearchingAddress(true);
      setPickerFeedback(null);

      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
            queryText,
          )}`,
          {
            headers: {
              Accept: 'application/json',
            },
          },
        );

        if (!response.ok) {
          throw new Error('Layanan pencarian peta sedang sibuk.');
        }

        const results = await response.json();
        if (Array.isArray(results) && results.length > 0) {
          const hit = results[0];
          const lat = Number(hit.lat);
          const lng = Number(hit.lon);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            updateFields({
              latitude: lat.toFixed(6),
              longitude: lng.toFixed(6),
            });
            setPickerFeedback({
              tone: 'success',
              text: `Titik ditemukan (${lat.toFixed(5)}, ${lng.toFixed(5)}). Periksa pratinjau peta di bawah.`,
            });
            return;
          }
        }

        setPickerFeedback({
          tone: 'info',
          text: 'Koordinat persis belum ditemukan via alamat; peta menggunakan pencarian teks alamat langsung. Anda juga dapat memakai tombol GPS atau menempelkan link Google Maps.',
        });
      } catch {
        setPickerFeedback({
          tone: 'info',
          text: 'Pencarian koordinat otomatis sedang tidak terjangkau; pratinjau peta tetap menampilkan lokasi berdasarkan alamat Anda.',
        });
      } finally {
        setSearchingAddress(false);
      }
    };

    const handleUseCurrentGps = () => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setPickerFeedback({
          tone: 'error',
          text: 'Browser Anda tidak mendukung akses lokasi GPS.',
        });
        return;
      }

      setLocatingGps(true);
      setPickerFeedback(null);

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = position.coords.latitude.toFixed(6);
          const lng = position.coords.longitude.toFixed(6);
          updateFields({ latitude: lat, longitude: lng });
          setPickerFeedback({
            tone: 'success',
            text: `Titik GPS ${locationLabel} berhasil ditandai (${lat}, ${lng}).`,
          });
          setLocatingGps(false);
        },
        (geoError) => {
          const reason =
            geoError.code === 1
              ? 'Izin lokasi ditolak browser. Aktifkan izin lokasi atau tempel link Google Maps.'
              : 'Gagal membaca koordinat GPS saat ini. Coba lagi atau gunakan Cari di Peta.';
          setPickerFeedback({ tone: 'error', text: reason });
          setLocatingGps(false);
        },
        { enableHighAccuracy: true, timeout: 10000 },
      );
    };

    const handleMapsLinkChange = (rawLink) => {
      const parsed = parseGoogleMapsLink(rawLink);
      if (parsed) {
        updateFields({
          mapsUrl: rawLink,
          latitude: String(parsed.latitude),
          longitude: String(parsed.longitude),
        });
        setPickerFeedback({
          tone: 'success',
          text: `Koordinat berhasil diekstrak dari Google Maps (${parsed.latitude}, ${parsed.longitude}).`,
        });
      } else {
        updateFields({ mapsUrl: rawLink });
      }
    };

    const previewData = {
      farmName,
      address,
      latitude,
      longitude,
    };
    const embedUrl = buildGoogleMapsEmbedUrl(previewData);
    const directionsUrl = buildGoogleMapsDirectionsUrl(previewData);

    return (
      <div className="space-y-4 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/70 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display flex items-center gap-2 text-sm font-bold tracking-tight text-[#18221B] sm:text-base">
              <MapPin className="h-4 w-4 text-[#1E4D2B]" />
              {title}
            </h3>
            <p className="mt-0.5 text-xs text-[#5A655D]">
              {description ||
                (isPersonalAddress
                  ? 'Tandai titik domisili agar lokasi alamat Anda tersimpan dengan akurat.'
                  : 'Tandai titik kebun agar Admin dan Pembeli dapat memverifikasi lokasi serta menavigasi pengambilan hasil panen.')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={searchingAddress}
            onClick={handleSearchOnMap}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#163A20] disabled:opacity-65"
          >
            {searchingAddress ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
            {searchingAddress ? 'Mencari Titik...' : 'Cari di Peta'}
          </button>

          <button
            type="button"
            disabled={locatingGps}
            onClick={handleUseCurrentGps}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#1E4D2B] bg-white px-4 py-2 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC] disabled:opacity-65"
          >
            {locatingGps ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Crosshair className="h-3.5 w-3.5" />
            )}
            {locatingGps
              ? 'Mengambil GPS...'
              : 'Tandai Lokasi GPS Saya Saat Ini'}
          </button>
        </div>

        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[#5A655D]">
            <Link2 className="h-3.5 w-3.5 text-[#1E4D2B]" />
            {isPersonalAddress
              ? 'Tempel Link Google Maps (Opsional — otomatis ekstrak koordinat)'
              : 'Tempel Link Google Maps Kebun (Opsional — otomatis ekstrak koordinat)'}
          </label>
          <input
            type="text"
            value={mapsUrl}
            onChange={(e) => handleMapsLinkChange(e.target.value)}
            placeholder="Contoh: https://www.google.com/maps/@-6.5971,106.8060,16z"
            className="mt-1.5 w-full rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2 text-xs text-[#18221B] placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#5A655D]">
              Latitude
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={latitude}
              onChange={(e) => updateFields({ latitude: e.target.value })}
              placeholder="-6.597147"
              className="mt-1 w-full rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2 text-xs text-[#18221B] tabular-nums placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5A655D]">
              Longitude
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={longitude}
              onChange={(e) => updateFields({ longitude: e.target.value })}
              placeholder="106.806039"
              className="mt-1 w-full rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2 text-xs text-[#18221B] tabular-nums placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A655D]">
            {isPersonalAddress
              ? 'Patokan Lokasi / Catatan Tambahan (Opsional)'
              : 'Patokan Lokasi / Catatan Pengambilan Panen (Opsional)'}
          </label>
          <input
            type="text"
            value={pickupNotes}
            onChange={(e) => updateFields({ pickupNotes: e.target.value })}
            placeholder="Contoh: Masuk gang sebelah Balai Desa, gerbang kayu hijau"
            className="mt-1 w-full rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2 text-xs text-[#18221B] placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
          />
        </div>

        {pickerFeedback && (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              pickerFeedback.tone === 'success'
                ? 'border-[#1E4D2B]/25 bg-[#EBF2EC] text-[#1E4D2B]'
                : pickerFeedback.tone === 'error'
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-[#E6E1D6] bg-white text-[#5A655D]'
            }`}
          >
            {pickerFeedback.tone === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{pickerFeedback.text}</span>
          </div>
        )}

        {embedUrl ? (
          <div className="overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white">
            <iframe
              title={`Pratinjau Google Maps ${farmName || (isPersonalAddress ? 'Domisili' : 'Kebun')}`}
              src={embedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="h-56 w-full border-0"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E1D6] bg-[#F7F4EE]/70 px-3.5 py-2 text-[11px] text-[#5A655D]">
              <span className="truncate tabular-nums">
                Titik Peta: {buildLocationQuery(previewData)}
              </span>
              {directionsUrl && (
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 font-bold text-[#1E4D2B] hover:underline"
                >
                  Cek di Google Maps
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6E1D6] bg-white/80 px-4 py-7 text-center">
            <MapPin className="h-6 w-6 text-[#1E4D2B]/50" />
            <p className="mt-2 text-xs font-semibold text-[#18221B]">
              Pratinjau Peta Google Maps
            </p>
            <p className="mt-0.5 max-w-sm text-[11px] text-[#5A655D]">
              Isi alamat {locationLabel} lalu klik <strong>Cari di Peta</strong>,
              gunakan tombol GPS, atau tempel link Google Maps untuk melihat
              titik pin.
            </p>
          </div>
        )}
      </div>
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
            <span className="truncate">
              {location?.farmName || title}
            </span>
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
              Patokan: <span className="text-[#18221B]">{location.pickupNotes}</span>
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
