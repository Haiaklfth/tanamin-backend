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

export function buildGoogleMapsDirectionsUrl(location) {
  const query = buildLocationQuery(location);
  if (!query) return '';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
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
