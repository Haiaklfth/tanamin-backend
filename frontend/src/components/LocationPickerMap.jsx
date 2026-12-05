import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Link2,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import {
  buildGoogleMapsPointUrl,
  parseGoogleMapsLink,
  reverseGeocodeLocation,
  searchPlacesIndonesia,
} from '../utils/locationSync';

const DEFAULT_CENTER = [-6.5971, 106.806];
const DEFAULT_ZOOM = 13;
const FOCUSED_ZOOM = 16;
const SEARCH_SELECT_ZOOM = 17;

function parseNumericCoord(value, min, max) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Number(num.toFixed(6));
}

export default function LocationPickerMap({
  title = 'Pilih Titik Lokasi di Peta',
  description = '',
  locationType = 'farm',
  value = {},
  onChange,
  onApplyAddress,
  showPickupNotes = false,
}) {
  const isPersonalAddress = locationType === 'address';
  const locationLabel = isPersonalAddress ? 'domisili' : 'kebun';

  const initialLat = parseNumericCoord(value.latitude, -90, 90);
  const initialLng = parseNumericCoord(value.longitude, -180, 180);
  const hasSavedCoords = initialLat !== null && initialLng !== null;

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const searchWrapperRef = useRef(null);
  const latestValueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const lastEmittedCoordsRef = useRef(
    hasSavedCoords ? { lat: initialLat, lng: initialLng } : null,
  );
  const skipNextReverseRef = useRef(false);
  const skipSearchFetchRef = useRef(false);
  const isInvalidatingRef = useRef(false);
  const reverseTimerRef = useRef(null);
  const reverseAbortRef = useRef(null);

  latestValueRef.current = value;
  onChangeRef.current = onChange;

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTouched, setSearchTouched] = useState(false);

  const [isMovingMap, setIsMovingMap] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [reversing, setReversing] = useState(false);
  const [detectedPlace, setDetectedPlace] = useState(() =>
    hasSavedCoords
      ? {
          placeName: value.address?.trim()
            ? value.address.trim()
            : `Titik Peta (${initialLat.toFixed(5)}, ${initialLng.toFixed(5)})`,
          fullAddress: value.address?.trim() || '',
          city: '',
          subdistrict: '',
        }
      : null,
  );
  const [feedback, setFeedback] = useState(null);
  const [appliedRecently, setAppliedRecently] = useState(false);
  const [showManualAccordion, setShowManualAccordion] = useState(false);

  const emitLocationUpdate = useCallback((patch) => {
    const current = latestValueRef.current || {};
    const nextLat =
      patch.latitude !== undefined ? patch.latitude : current.latitude ?? '';
    const nextLng =
      patch.longitude !== undefined ? patch.longitude : current.longitude ?? '';
    const parsedLat = parseNumericCoord(nextLat, -90, 90);
    const parsedLng = parseNumericCoord(nextLng, -180, 180);

    if (parsedLat !== null && parsedLng !== null) {
      lastEmittedCoordsRef.current = { lat: parsedLat, lng: parsedLng };
    }

    const generatedMapsUrl =
      parsedLat !== null && parsedLng !== null
        ? buildGoogleMapsPointUrl(parsedLat, parsedLng)
        : current.mapsUrl ?? '';

    const nextMapsUrl =
      patch.mapsUrl !== undefined ? patch.mapsUrl : generatedMapsUrl;

    onChangeRef.current?.({
      address: current.address ?? '',
      latitude: nextLat,
      longitude: nextLng,
      landmark: current.landmark ?? '',
      pickupNotes: current.pickupNotes ?? '',
      ...patch,
      mapsUrl: nextMapsUrl,
    });
  }, []);

  const triggerReverseGeocode = useCallback((lat, lng, delayMs = 500) => {
    if (reverseTimerRef.current) {
      clearTimeout(reverseTimerRef.current);
    }
    if (reverseAbortRef.current) {
      reverseAbortRef.current.abort();
    }

    setReversing(true);
    reverseTimerRef.current = setTimeout(async () => {
      const controller = new AbortController();
      reverseAbortRef.current = controller;
      try {
        const result = await reverseGeocodeLocation(lat, lng, controller.signal);
        if (!controller.signal.aborted) {
          setDetectedPlace(result);
          setReversing(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setReversing(false);
        }
      }
    }, delayMs);
  }, []);

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return undefined;

    const startLat = parseNumericCoord(latestValueRef.current?.latitude, -90, 90);
    const startLng = parseNumericCoord(
      latestValueRef.current?.longitude,
      -180,
      180,
    );
    const startCenter =
      startLat !== null && startLng !== null
        ? [startLat, startLng]
        : DEFAULT_CENTER;
    const startZoom =
      startLat !== null && startLng !== null ? FOCUSED_ZOOM : DEFAULT_ZOOM;

    const map = L.map(container, {
      center: startCenter,
      zoom: startZoom,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('dragstart', () => {
      setFeedback(null);
    });

    map.on('movestart', () => {
      if (isInvalidatingRef.current) return;
      setIsMovingMap(true);
    });

    map.on('moveend', () => {
      if (isInvalidatingRef.current) return;
      setIsMovingMap(false);
      const center = map.getCenter();
      const latStr = center.lat.toFixed(6);
      const lngStr = center.lng.toFixed(6);
      const latNum = Number(latStr);
      const lngNum = Number(lngStr);

      emitLocationUpdate({
        latitude: latStr,
        longitude: lngStr,
        mapsUrl: buildGoogleMapsPointUrl(latNum, lngNum),
      });

      if (skipNextReverseRef.current) {
        skipNextReverseRef.current = false;
        return;
      }

      triggerReverseGeocode(latNum, lngNum, 500);
    });

    map.on('click', (event) => {
      setFeedback(null);
      map.panTo(event.latlng, { animate: true, duration: 0.4 });
    });

    mapInstanceRef.current = map;

    if (startLat !== null && startLng !== null) {
      triggerReverseGeocode(startLat, startLng, 150);
    }

    const safeInvalidateSize = () => {
      isInvalidatingRef.current = true;
      map.invalidateSize({ animate: false, pan: false });
      isInvalidatingRef.current = false;
    };

    const invalidateTimer = setTimeout(safeInvalidateSize, 200);

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(safeInvalidateSize);
      resizeObserver.observe(container);
    }

    return () => {
      clearTimeout(invalidateTimer);
      if (reverseTimerRef.current) clearTimeout(reverseTimerRef.current);
      if (reverseAbortRef.current) reverseAbortRef.current.abort();
      if (resizeObserver) resizeObserver.disconnect();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [emitLocationUpdate, triggerReverseGeocode]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const propLat = parseNumericCoord(value.latitude, -90, 90);
    const propLng = parseNumericCoord(value.longitude, -180, 180);
    if (propLat === null || propLng === null) return;

    const lastEmitted = lastEmittedCoordsRef.current;
    if (
      lastEmitted &&
      Math.abs(lastEmitted.lat - propLat) < 0.00005 &&
      Math.abs(lastEmitted.lng - propLng) < 0.00005
    ) {
      return;
    }

    const currentCenter = map.getCenter();
    if (
      Math.abs(currentCenter.lat - propLat) < 0.00005 &&
      Math.abs(currentCenter.lng - propLng) < 0.00005
    ) {
      return;
    }

    lastEmittedCoordsRef.current = { lat: propLat, lng: propLng };
    map.setView([propLat, propLng], Math.max(map.getZoom(), FOCUSED_ZOOM), {
      animate: true,
    });
  }, [value.latitude, value.longitude]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        searchWrapperRef.current &&
        !searchWrapperRef.current.contains(event.target)
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (skipSearchFetchRef.current) {
      skipSearchFetchRef.current = false;
      return undefined;
    }

    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearching(false);
      setSearchTouched(false);
      return undefined;
    }

    const controller = new AbortController();
    setSearching(true);
    setSearchOpen(true);

    const timer = setTimeout(async () => {
      try {
        const items = await searchPlacesIndonesia(trimmed, controller.signal);
        if (!controller.signal.aborted) {
          setSearchResults(items);
          setSearchTouched(true);
          setSearching(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const handleSelectPlace = (place) => {
    const latStr = place.latitude.toFixed(6);
    const lngStr = place.longitude.toFixed(6);

    skipSearchFetchRef.current = true;
    skipNextReverseRef.current = true;
    setSearchQuery(place.name);
    setSearchOpen(false);
    setSearchResults([]);
    setFeedback(null);
    setDetectedPlace({
      placeName: place.name,
      fullAddress: place.fullAddress,
      city: place.city || '',
      subdistrict: '',
    });

    emitLocationUpdate({
      latitude: latStr,
      longitude: lngStr,
      mapsUrl: buildGoogleMapsPointUrl(place.latitude, place.longitude),
    });

    if (mapInstanceRef.current) {
      const curCenter = mapInstanceRef.current.getCenter();
      const movedEnough =
        Math.abs(curCenter.lat - place.latitude) > 0.00001 ||
        Math.abs(curCenter.lng - place.longitude) > 0.00001 ||
        mapInstanceRef.current.getZoom() !== SEARCH_SELECT_ZOOM;
      if (movedEnough) {
        skipNextReverseRef.current = true;
        mapInstanceRef.current.flyTo(
          [place.latitude, place.longitude],
          SEARCH_SELECT_ZOOM,
          { duration: 0.8 },
        );
      } else {
        skipNextReverseRef.current = false;
      }
    }
  };

  const handleUseCurrentGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFeedback({
        tone: 'error',
        text: 'Browser Anda tidak mendukung akses lokasi GPS.',
      });
      return;
    }

    setLocatingGps(true);
    setFeedback(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const latStr = lat.toFixed(6);
        const lngStr = lng.toFixed(6);

        emitLocationUpdate({
          latitude: latStr,
          longitude: lngStr,
          mapsUrl: buildGoogleMapsPointUrl(lat, lng),
        });

        if (mapInstanceRef.current) {
          skipNextReverseRef.current = false;
          mapInstanceRef.current.flyTo([lat, lng], SEARCH_SELECT_ZOOM, {
            duration: 0.8,
          });
        } else {
          triggerReverseGeocode(lat, lng, 100);
        }

        setFeedback({
          tone: 'success',
          text: `Lokasi GPS saat ini berhasil ditemukan (${lat.toFixed(5)}, ${lng.toFixed(5)}).`,
        });
        setLocatingGps(false);
      },
      (geoError) => {
        const reason =
          geoError.code === 1
            ? 'Izin lokasi ditolak browser. Aktifkan izin lokasi, cari nama tempat, atau geser peta secara manual.'
            : 'Gagal mendeteksi GPS saat ini. Pastikan layanan lokasi aktif lalu coba lagi.';
        setFeedback({ tone: 'error', text: reason });
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleMapsLinkChange = (rawLink) => {
    const parsed = parseGoogleMapsLink(rawLink);
    if (parsed) {
      const latStr = parsed.latitude.toFixed(6);
      const lngStr = parsed.longitude.toFixed(6);
      emitLocationUpdate({
        mapsUrl: rawLink,
        latitude: latStr,
        longitude: lngStr,
      });
      if (mapInstanceRef.current) {
        skipNextReverseRef.current = false;
        mapInstanceRef.current.flyTo(
          [parsed.latitude, parsed.longitude],
          SEARCH_SELECT_ZOOM,
          { duration: 0.7 },
        );
      }
      setFeedback({
        tone: 'success',
        text: `Koordinat berhasil diekstrak dari Google Maps (${parsed.latitude.toFixed(5)}, ${parsed.longitude.toFixed(5)}).`,
      });
    } else {
      emitLocationUpdate({ mapsUrl: rawLink });
      if (rawLink.includes('maps.app.goo.gl')) {
        setFeedback({
          tone: 'info',
          text: 'Tautan pendek Google Maps tersimpan. Geser peta atau cari nama lokasi di atas agar koordinat presisi ikut tersimpan.',
        });
      }
    }
  };

  const handleManualCoordChange = (field, rawValue) => {
    const nextLatRaw = field === 'latitude' ? rawValue : value.latitude ?? '';
    const nextLngRaw = field === 'longitude' ? rawValue : value.longitude ?? '';
    const parsedLat = parseNumericCoord(nextLatRaw, -90, 90);
    const parsedLng = parseNumericCoord(nextLngRaw, -180, 180);

    emitLocationUpdate({
      [field]: rawValue,
      ...(parsedLat !== null && parsedLng !== null
        ? { mapsUrl: buildGoogleMapsPointUrl(parsedLat, parsedLng) }
        : {}),
    });

    if (parsedLat !== null && parsedLng !== null && mapInstanceRef.current) {
      skipNextReverseRef.current = false;
      mapInstanceRef.current.flyTo(
        [parsedLat, parsedLng],
        Math.max(mapInstanceRef.current.getZoom(), FOCUSED_ZOOM),
        { duration: 0.6 },
      );
    }
  };

  const handleApplyDetectedAddress = () => {
    if (!onApplyAddress || !detectedPlace) return;
    const addressText =
      detectedPlace.fullAddress || detectedPlace.placeName || '';
    if (!addressText) return;

    onApplyAddress({
      fullAddress: addressText,
      placeName: detectedPlace.placeName || '',
      city: detectedPlace.city || '',
      subdistrict: detectedPlace.subdistrict || '',
      latitude: value.latitude ?? '',
      longitude: value.longitude ?? '',
      mapsUrl: googleMapsUrl,
    });
    setAppliedRecently(true);
    setTimeout(() => setAppliedRecently(false), 2000);
  };

  const activeLat = parseNumericCoord(value.latitude, -90, 90);
  const activeLng = parseNumericCoord(value.longitude, -180, 180);
  const hasActiveCoords = activeLat !== null && activeLng !== null;
  const googleMapsUrl = hasActiveCoords
    ? buildGoogleMapsPointUrl(activeLat, activeLng)
    : value.mapsUrl || '';

  return (
    <div className="space-y-3.5 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/75 p-4 sm:p-5">
      <div>
        <h3 className="font-display flex items-center gap-2 text-sm font-bold tracking-tight text-[#18221B] sm:text-base">
          <MapPin className="h-4 w-4 shrink-0 text-[#1E4D2B]" />
          {title}
        </h3>
        <p className="mt-0.5 text-xs leading-relaxed text-[#5A655D]">
          {description ||
            (isPersonalAddress
              ? 'Cari nama jalan/perumahan atau geser peta untuk menentukan titik lokasi pengantaran Anda.'
              : 'Cari lokasi atau geser peta hingga pin berada tepat di lokasi kebun untuk memudahkan navigasi pembeli.')}
        </p>
      </div>

      <div ref={searchWrapperRef} className="relative z-20">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A655D]" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => {
              if (searchResults.length > 0 || searchTouched) {
                setSearchOpen(true);
              }
            }}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={
              isPersonalAddress
                ? 'Cari nama jalan, perumahan, desa, atau kecamatan...'
                : 'Cari nama desa, kecamatan, atau titik dekat kebun...'
            }
            aria-label="Cari nama tempat di peta"
            className="w-full rounded-xl border border-[#E6E1D6] bg-white py-2.5 pr-10 pl-10 text-xs text-[#18221B] shadow-2xs placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
          />
          <div className="absolute top-1/2 right-2.5 flex -translate-y-1/2 items-center gap-1">
            {searching && (
              <Loader2 className="h-4 w-4 animate-spin text-[#1E4D2B]" />
            )}
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setSearchOpen(false);
                  setSearchTouched(false);
                }}
                aria-label="Hapus pencarian lokasi"
                className="rounded-full p-1 text-[#5A655D] transition-colors hover:bg-[#F7F4EE] hover:text-[#18221B]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {searchOpen && (searching || searchResults.length > 0 || searchTouched) && (
          <div className="absolute top-full right-0 left-0 z-[1000] mt-1.5 max-h-64 overflow-y-auto rounded-2xl border border-[#E6E1D6] bg-white shadow-lg">
            {searching && searchResults.length === 0 ? (
              <div className="flex items-center gap-2 px-4 py-3 text-xs text-[#5A655D]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1E4D2B]" />
                <span>Mencari lokasi di Indonesia...</span>
              </div>
            ) : searchResults.length > 0 ? (
              <ul className="divide-y divide-[#E6E1D6]/70" role="listbox">
                {searchResults.map((place) => (
                  <li key={place.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectPlace(place)}
                      className="flex w-full items-start gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[#EBF2EC]/70"
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EBF2EC] text-[#1E4D2B]">
                        <MapPin className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-[#18221B] sm:text-sm">
                          {place.name}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-[#5A655D]">
                          {place.fullAddress}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-4 py-3 text-xs text-[#5A655D]">
                Lokasi tidak ditemukan. Coba kata kunci kecamatan, desa, atau
                nama jalan terdekat.
              </div>
            )}
          </div>
        )}
      </div>

      <div className="relative z-0 isolate h-[300px] w-full overflow-hidden rounded-2xl border border-[#E6E1D6] bg-[#EAE5DC] sm:h-[360px]">
        <div ref={mapContainerRef} className="h-full w-full font-sans" />

        <div className="pointer-events-none absolute top-3 left-1/2 z-[400] max-w-[calc(100%-5.5rem)] -translate-x-1/2">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#18221B] shadow-xs backdrop-blur-xs">
            <MapPin className="h-3 w-3 shrink-0 text-[#1E4D2B]" />
            <span className="truncate">
              Geser peta untuk menyesuaikan titik pin
            </span>
          </span>
        </div>

        <div className="pointer-events-none absolute top-1/2 left-1/2 z-[400] -translate-x-1/2 -translate-y-full">
          <div className="flex flex-col items-center">
            <div
              className={`flex flex-col items-center transition-transform duration-200 ease-out ${
                isMovingMap ? '-translate-y-3 scale-105' : 'translate-y-0 scale-100'
              }`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-[#1E4D2B] text-white shadow-md">
                <MapPin className="h-5 w-5" strokeWidth={2.4} />
              </div>
              <div className="-mt-1.5 h-2.5 w-2.5 rotate-45 border-r-2 border-b-2 border-white bg-[#1E4D2B]" />
            </div>
            <span
              className={`mt-1 block rounded-full bg-[#18221B]/35 transition-all duration-200 ${
                isMovingMap
                  ? 'h-1.5 w-5 opacity-40 blur-[1px]'
                  : 'h-1.5 w-3 opacity-75'
              }`}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleUseCurrentGps}
          disabled={locatingGps}
          title="Gunakan Lokasi GPS Saat Ini"
          aria-label="Gunakan Lokasi GPS Saat Ini"
          className="absolute right-3 bottom-7 z-[400] flex h-11 w-11 items-center justify-center rounded-full border border-[#E6E1D6] bg-white text-[#1E4D2B] shadow-md transition-all hover:border-[#1E4D2B] hover:bg-[#EBF2EC] active:scale-95 disabled:opacity-70"
        >
          {locatingGps ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <LocateFixed className="h-5 w-5" />
          )}
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            feedback.tone === 'success'
              ? 'border-[#1E4D2B]/25 bg-[#EBF2EC] text-[#1E4D2B]'
              : feedback.tone === 'error'
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-[#E6E1D6] bg-white text-[#5A655D]'
          }`}
        >
          {feedback.tone === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="rounded-2xl border border-[#E6E1D6] bg-white p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EBF2EC] text-[#1E4D2B]">
              {reversing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <MapPin className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xs font-bold tracking-tight text-[#18221B] sm:text-sm">
                {reversing
                  ? 'Mendeteksi alamat titik pin...'
                  : detectedPlace?.placeName ||
                    `Titik ${locationLabel} belum dipilih`}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#5A655D]">
                {reversing
                  ? 'Mohon tunggu sebentar saat kami membaca alamat dari peta.'
                  : detectedPlace?.fullAddress ||
                    `Geser peta, cari nama lokasi, atau klik tombol GPS untuk menandai titik ${locationLabel}.`}
              </p>
              {hasActiveCoords && (
                <p className="mt-1.5 inline-flex items-center rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#5A655D] tabular-nums">
                  {activeLat.toFixed(5)}, {activeLng.toFixed(5)}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:flex-col sm:items-end">
            {onApplyAddress && detectedPlace?.fullAddress && !reversing && (
              <button
                type="button"
                onClick={handleApplyDetectedAddress}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#1E4D2B] bg-[#EBF2EC] px-3.5 py-1.5 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-[#1E4D2B] hover:text-white"
              >
                {appliedRecently ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Alamat Diisi
                  </>
                ) : (
                  <span>Isi ke Kolom Alamat</span>
                )}
              </button>
            )}

            {googleMapsUrl && (
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1E4D2B] hover:underline"
              >
                <span>Cek di Google Maps</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </div>

      {showPickupNotes && (
        <div>
          <label className="block text-xs font-semibold text-[#5A655D]">
            {isPersonalAddress
              ? 'Patokan Lokasi / Catatan Tambahan (Opsional)'
              : 'Patokan Lokasi / Catatan Pengambilan Panen (Opsional)'}
          </label>
          <input
            type="text"
            value={value.pickupNotes ?? ''}
            onChange={(event) =>
              emitLocationUpdate({ pickupNotes: event.target.value })
            }
            placeholder="Contoh: Masuk gang sebelah Balai Desa, gerbang kayu hijau"
            className="mt-1 w-full rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2 text-xs text-[#18221B] placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
          />
        </div>
      )}

      <div className="rounded-xl border border-[#E6E1D6]/80 bg-white/80">
        <button
          type="button"
          onClick={() => setShowManualAccordion((prev) => !prev)}
          aria-expanded={showManualAccordion}
          className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[#5A655D] transition-colors hover:text-[#1E4D2B]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Link2 className="h-3.5 w-3.5 text-[#1E4D2B]" />
            Atau tempel Link Google Maps / isi koordinat manual
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#5A655D] transition-transform duration-200 ${
              showManualAccordion ? 'rotate-180' : 'rotate-0'
            }`}
          />
        </button>

        {showManualAccordion && (
          <div className="space-y-3 border-t border-[#E6E1D6] px-3.5 py-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#5A655D]">
                Tempel Link Google Maps
              </label>
              <input
                type="text"
                value={value.mapsUrl ?? ''}
                onChange={(event) => handleMapsLinkChange(event.target.value)}
                placeholder="Contoh: https://www.google.com/maps/@-6.5971,106.8060,16z"
                className="mt-1 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/55 px-3.5 py-2 text-xs text-[#18221B] placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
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
                  value={value.latitude ?? ''}
                  onChange={(event) =>
                    handleManualCoordChange('latitude', event.target.value)
                  }
                  placeholder="-6.597147"
                  className="mt-1 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/55 px-3.5 py-2 text-xs text-[#18221B] tabular-nums placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5A655D]">
                  Longitude
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={value.longitude ?? ''}
                  onChange={(event) =>
                    handleManualCoordChange('longitude', event.target.value)
                  }
                  placeholder="106.806039"
                  className="mt-1 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/55 px-3.5 py-2 text-xs text-[#18221B] tabular-nums placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
