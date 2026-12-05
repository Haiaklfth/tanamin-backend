export const GLOBAL_FARM_LOCATIONS_KEY = 'tanamin_global_farm_locations';
export const GLOBAL_PRODUCT_FARMERS_KEY = 'tanamin_global_product_farmers';
export const SYNCED_ORDERS_KEY = 'tanamin_synced_orders';
export const LOCATION_UPDATED_EVENT = 'tanamin-global-location-updated';

function readObjectStorage(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

function writeObjectStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCATION_UPDATED_EVENT));
  }
}

function toValidCoord(value, min, max) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Number(num.toFixed(6));
}

export function parseGoogleMapsLink(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  const input = rawUrl.trim();

  const patterns = [
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|destination|center)=(-?\d+(?:\.\d+)?)(?:%2C|,)\s*(-?\d+(?:\.\d+)?)/i,
    /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/,
  ];

  for (const regex of patterns) {
    const match = input.match(regex);
    if (match) {
      const lat = toValidCoord(match[1], -90, 90);
      const lng = toValidCoord(match[2], -180, 180);
      if (lat !== null && lng !== null) {
        return { latitude: lat, longitude: lng };
      }
    }
  }

  return null;
}

export function buildLocationQuery(location) {
  const lat = toValidCoord(location?.latitude, -90, 90);
  const lng = toValidCoord(location?.longitude, -180, 180);
  if (lat !== null && lng !== null) {
    return `${lat},${lng}`;
  }
  const address = location?.address?.trim() || '';
  const farmName = location?.farmName?.trim() || '';
  if (address && farmName && !address.toLowerCase().includes(farmName.toLowerCase())) {
    return `${farmName}, ${address}`;
  }
  return address || farmName || '';
}

export function buildGoogleMapsEmbedUrl(location) {
  const query = buildLocationQuery(location);
  if (!query) return '';
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
}

export function buildGoogleMapsPointUrl(latitude, longitude) {
  const lat = toValidCoord(latitude, -90, 90);
  const lng = toValidCoord(longitude, -180, 180);
  if (lat === null || lng === null) return '';
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

export function buildGoogleMapsDirectionsUrl(location) {
  const query = buildLocationQuery(location);
  if (!query) return '';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
}

function dedupeAddressParts(parts) {
  const seen = new Set();
  const result = [];
  parts.forEach((part) => {
    const cleaned = typeof part === 'string' ? part.trim() : '';
    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(cleaned);
  });
  return result;
}

function isAbortError(error, signal) {
  return Boolean(
    signal?.aborted ||
      error?.name === 'AbortError' ||
      error?.code === 20,
  );
}

export async function searchPlacesIndonesia(query, signal) {
  const trimmed = typeof query === 'string' ? query.trim() : '';
  if (trimmed.length < 2) return [];

  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(trimmed)}&limit=5&lat=-6.5971&lon=106.8060`;
    const photonRes = await fetch(photonUrl, {
      signal,
      headers: { Accept: 'application/json' },
    });

    if (photonRes.ok) {
      const photonData = await photonRes.json();
      const features = Array.isArray(photonData?.features)
        ? photonData.features
        : [];
      const mapped = features
        .map((feature, index) => {
          const coords = feature?.geometry?.coordinates;
          const lng = toValidCoord(coords?.[0], -180, 180);
          const lat = toValidCoord(coords?.[1], -90, 90);
          if (lat === null || lng === null) return null;

          const props = feature?.properties || {};
          const countryCode = String(props.countrycode || '').toUpperCase();
          if (countryCode && countryCode !== 'ID') return null;

          const streetLine = [props.street, props.housenumber]
            .filter(Boolean)
            .join(' ');
          const city =
            props.city ||
            props.county ||
            props.town ||
            props.municipality ||
            props.state ||
            '';
          const name =
            props.name ||
            streetLine ||
            props.district ||
            props.locality ||
            city ||
            trimmed;
          const fullAddress =
            dedupeAddressParts([
              props.name,
              streetLine,
              props.district || props.locality,
              city,
              props.state,
              props.postcode,
            ]).join(', ') || name;

          return {
            id: `photon-${props.osm_id || index}-${lat}-${lng}`,
            name,
            fullAddress,
            city,
            latitude: lat,
            longitude: lng,
          };
        })
        .filter(Boolean);

      if (mapped.length > 0) {
        return mapped;
      }
    }
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
  }

  try {
    const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=id&accept-language=id&addressdetails=1&limit=5&q=${encodeURIComponent(trimmed)}`;
    const nomRes = await fetch(nominatimUrl, {
      signal,
      headers: { Accept: 'application/json' },
    });

    if (!nomRes.ok) return [];
    const items = await nomRes.json();
    if (!Array.isArray(items)) return [];

    return items
      .map((item, index) => {
        const lat = toValidCoord(item?.lat, -90, 90);
        const lng = toValidCoord(item?.lon, -180, 180);
        if (lat === null || lng === null) return null;

        const addr = item?.address || {};
        const city =
          addr.city ||
          addr.town ||
          addr.regency ||
          addr.county ||
          addr.municipality ||
          addr.state_district ||
          addr.state ||
          '';
        const fullAddress =
          typeof item.display_name === 'string' && item.display_name.trim()
            ? item.display_name.trim()
            : trimmed;
        const name =
          (typeof item.name === 'string' && item.name.trim()) ||
          fullAddress.split(',')[0]?.trim() ||
          trimmed;

        return {
          id: `nom-${item.place_id || index}-${lat}-${lng}`,
          name,
          fullAddress,
          city,
          latitude: lat,
          longitude: lng,
        };
      })
      .filter(Boolean);
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    return [];
  }
}

export async function reverseGeocodeLocation(latitude, longitude, signal) {
  const lat = toValidCoord(latitude, -90, 90);
  const lng = toValidCoord(longitude, -180, 180);

  if (lat === null || lng === null) {
    return {
      placeName: 'Titik Lokasi Belum Dipilih',
      fullAddress: '',
      city: '',
      subdistrict: '',
    };
  }

  const fallback = {
    placeName: `Titik Peta (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
    fullAddress: `Koordinat ${lat.toFixed(6)}, ${lng.toFixed(6)}`,
    city: '',
    subdistrict: '',
  };

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=id&lat=${lat}&lon=${lng}`;
    const response = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return fallback;

    const data = await response.json();
    const addr = data?.address || {};
    const subdistrict =
      addr.suburb ||
      addr.village ||
      addr.neighbourhood ||
      addr.city_district ||
      addr.district ||
      addr.subdistrict ||
      '';
    const city =
      addr.city ||
      addr.town ||
      addr.regency ||
      addr.county ||
      addr.municipality ||
      addr.state_district ||
      addr.state ||
      '';
    const roadLine = [addr.road, addr.house_number].filter(Boolean).join(' ');
    const displayName =
      typeof data?.display_name === 'string' ? data.display_name.trim() : '';
    const placeName =
      (typeof data?.name === 'string' && data.name.trim()) ||
      roadLine ||
      addr.amenity ||
      addr.building ||
      addr.hamlet ||
      subdistrict ||
      city ||
      displayName.split(',')[0]?.trim() ||
      fallback.placeName;
    const fullAddress =
      displayName ||
      dedupeAddressParts([
        placeName,
        roadLine,
        subdistrict,
        city,
        addr.state,
        addr.postcode,
      ]).join(', ') ||
      fallback.fullAddress;

    return {
      placeName,
      fullAddress,
      city,
      subdistrict,
    };
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    return fallback;
  }
}

function buildLocationKeys({ farmerId, farmerProfileId, email, farmName }) {
  const keys = [];
  if (farmerId) keys.push(`id_${String(farmerId).trim()}`);
  if (farmerProfileId) keys.push(`profile_${String(farmerProfileId).trim()}`);
  if (typeof email === 'string' && email.trim()) {
    keys.push(`email_${email.trim().toLowerCase()}`);
  }
  if (typeof farmName === 'string' && farmName.trim()) {
    keys.push(`farm_${farmName.trim().toLowerCase()}`);
  }
  return [...new Set(keys)];
}

export function saveFarmLocation(payload = {}) {
  const keys = buildLocationKeys(payload);
  if (keys.length === 0) return null;

  const registry = readObjectStorage(GLOBAL_FARM_LOCATIONS_KEY);

  let existing = null;
  for (const key of keys) {
    if (registry[key]) {
      existing = registry[key];
      break;
    }
  }

  const parsedLat = toValidCoord(payload.latitude, -90, 90);
  const parsedLng = toValidCoord(payload.longitude, -180, 180);

  const merged = {
    farmerId: payload.farmerId
      ? String(payload.farmerId)
      : existing?.farmerId || null,
    farmerProfileId: payload.farmerProfileId
      ? String(payload.farmerProfileId)
      : existing?.farmerProfileId || null,
    email: payload.email?.trim().toLowerCase() || existing?.email || '',
    farmerName: payload.farmerName?.trim() || existing?.farmerName || '',
    farmName: payload.farmName?.trim() || existing?.farmName || '',
    address: payload.address?.trim() || existing?.address || '',
    latitude: parsedLat !== null ? parsedLat : existing?.latitude ?? null,
    longitude: parsedLng !== null ? parsedLng : existing?.longitude ?? null,
    mapsUrl:
      payload.mapsUrl !== undefined
        ? String(payload.mapsUrl || '').trim()
        : existing?.mapsUrl || '',
    pickupNotes:
      payload.pickupNotes !== undefined
        ? String(payload.pickupNotes || '').trim()
        : existing?.pickupNotes || '',
    whatsapp: payload.whatsapp?.trim() || existing?.whatsapp || '',
    updatedAt: new Date().toISOString(),
  };

  const allKeys = buildLocationKeys(merged);
  allKeys.forEach((key) => {
    registry[key] = merged;
  });

  writeObjectStorage(GLOBAL_FARM_LOCATIONS_KEY, registry);
  return merged;
}

export function linkProductToFarmer({
  productId,
  productName,
  farmerId,
  farmerProfileId,
  email,
  farmerName,
  farmName,
  address,
  whatsapp,
} = {}) {
  const links = readObjectStorage(GLOBAL_PRODUCT_FARMERS_KEY);
  const record = {
    productId: productId ? String(productId) : null,
    productName: productName?.trim() || '',
    farmerId: farmerId ? String(farmerId) : null,
    farmerProfileId: farmerProfileId ? String(farmerProfileId) : null,
    email: email?.trim().toLowerCase() || '',
    farmerName: farmerName?.trim() || '',
    farmName: farmName?.trim() || '',
    address: address?.trim() || '',
    whatsapp: whatsapp?.trim() || '',
    updatedAt: new Date().toISOString(),
  };

  let wrote = false;
  if (productId) {
    links[`id_${String(productId).trim()}`] = {
      ...(links[`id_${String(productId).trim()}`] || {}),
      ...record,
    };
    wrote = true;
  }
  if (typeof productName === 'string' && productName.trim()) {
    const key = `name_${productName.trim().toLowerCase()}`;
    links[key] = {
      ...(links[key] || {}),
      ...record,
    };
    wrote = true;
  }
  if (farmerProfileId) {
    const key = `profile_${String(farmerProfileId).trim()}`;
    links[key] = {
      ...(links[key] || {}),
      ...record,
    };
    wrote = true;
  }

  if (wrote) {
    writeObjectStorage(GLOBAL_PRODUCT_FARMERS_KEY, links);
  }
}

export function getLinkedFarmerMeta({
  productId,
  productName,
  farmerProfileId,
} = {}) {
  const links = readObjectStorage(GLOBAL_PRODUCT_FARMERS_KEY);

  if (productId && links[`id_${String(productId).trim()}`]) {
    return links[`id_${String(productId).trim()}`];
  }
  if (farmerProfileId && links[`profile_${String(farmerProfileId).trim()}`]) {
    return links[`profile_${String(farmerProfileId).trim()}`];
  }
  if (typeof productName === 'string' && productName.trim()) {
    const key = `name_${productName.trim().toLowerCase()}`;
    if (links[key]) return links[key];
  }
  return null;
}

export function getFarmLocation({
  farmerId,
  farmerProfileId,
  productId,
  productName,
  email,
  farmName,
  fallbackAddress = '',
  fallbackFarmerName = '',
} = {}) {
  const registry = readObjectStorage(GLOBAL_FARM_LOCATIONS_KEY);
  const linked = getLinkedFarmerMeta({
    productId,
    productName,
    farmerProfileId: farmerProfileId || farmerId,
  });

  const candidateKeys = [
    ...buildLocationKeys({
      farmerId,
      farmerProfileId,
      email,
      farmName,
    }),
    ...(farmerId ? [`profile_${String(farmerId).trim()}`] : []),
    ...(farmerProfileId ? [`id_${String(farmerProfileId).trim()}`] : []),
    ...(linked ? buildLocationKeys(linked) : []),
  ];

  let found = null;
  for (const key of candidateKeys) {
    if (registry[key]) {
      found = registry[key];
      break;
    }
  }

  const resolvedFarmName =
    found?.farmName || linked?.farmName || farmName?.trim() || '';
  const resolvedFarmerName =
    found?.farmerName ||
    linked?.farmerName ||
    fallbackFarmerName?.trim() ||
    '';
  const resolvedAddress =
    found?.address || linked?.address || fallbackAddress?.trim() || '';
  const lat = toValidCoord(found?.latitude, -90, 90);
  const lng = toValidCoord(found?.longitude, -180, 180);

  if (!found && !resolvedFarmName && !resolvedAddress) {
    return null;
  }

  return {
    farmerId: found?.farmerId || linked?.farmerId || farmerId || null,
    farmerProfileId:
      found?.farmerProfileId ||
      linked?.farmerProfileId ||
      farmerProfileId ||
      null,
    email: found?.email || linked?.email || email || '',
    farmerName: resolvedFarmerName,
    farmName: resolvedFarmName,
    address: resolvedAddress,
    latitude: lat,
    longitude: lng,
    hasCoordinates: lat !== null && lng !== null,
    mapsUrl: found?.mapsUrl || '',
    pickupNotes: found?.pickupNotes || '',
    whatsapp: found?.whatsapp || linked?.whatsapp || '',
    updatedAt: found?.updatedAt || null,
  };
}

export function getAllSyncedOrdersMeta() {
  return readObjectStorage(SYNCED_ORDERS_KEY);
}
