const EARTH_RADIUS_KM = 6371;
const ROAD_ROUTE_FACTOR = 1.3;
const BASE_DELIVERY_DISTANCE_KM = 2;
const BASE_DELIVERY_FEE = 5000;
const EXTRA_PER_KM_FEE = 2500;
const MAX_LOCAL_DELIVERY_FEE = 50000;
const FALLBACK_FLAT_DELIVERY_FEE = 10000;
const SERVICE_FEE_RATE = 0.02;
const MIN_SERVICE_FEE = 2000;
const MAX_SERVICE_FEE = 10000;
const PLATFORM_COMMISSION_RATE = 0.03;

function parseCoord(value, min, max) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num;
}

function toSafeNonNegative(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

export function calculateDistanceKm(origin, destination) {
  const origLat = parseCoord(origin?.latitude, -90, 90);
  const origLng = parseCoord(origin?.longitude, -180, 180);
  const destLat = parseCoord(destination?.latitude, -90, 90);
  const destLng = parseCoord(destination?.longitude, -180, 180);

  if (
    origLat === null ||
    origLng === null ||
    destLat === null ||
    destLng === null
  ) {
    return null;
  }

  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(destLat - origLat);
  const dLng = toRad(destLng - origLng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const a =
    sinLat * sinLat +
    Math.cos(toRad(origLat)) * Math.cos(toRad(destLat)) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const roadDistance = EARTH_RADIUS_KM * c * ROAD_ROUTE_FACTOR;

  return Math.round(roadDistance * 10) / 10;
}

export function calculateShippingFee({
  method = 'PICKUP',
  farmCoords = null,
  buyerCoords = null,
} = {}) {
  const normalizedMethod = String(method || '').toUpperCase();
  if (normalizedMethod !== 'DELIVERY') {
    return {
      shippingFee: 0,
      distanceKm: 0,
      isEstimatedFlat: false,
    };
  }

  const distanceKm = calculateDistanceKm(farmCoords, buyerCoords);
  if (distanceKm === null) {
    return {
      shippingFee: FALLBACK_FLAT_DELIVERY_FEE,
      distanceKm: null,
      isEstimatedFlat: true,
    };
  }

  const extraKm = Math.max(0, distanceKm - BASE_DELIVERY_DISTANCE_KM);
  const rawFee = BASE_DELIVERY_FEE + extraKm * EXTRA_PER_KM_FEE;
  const roundedFee = Math.ceil(rawFee / 500) * 500;
  const shippingFee = Math.min(
    MAX_LOCAL_DELIVERY_FEE,
    Math.max(BASE_DELIVERY_FEE, roundedFee),
  );

  return {
    shippingFee,
    distanceKm,
    isEstimatedFlat: false,
  };
}

export function calculateServiceFee(subtotal) {
  const safeSubtotal = toSafeNonNegative(subtotal, 0);
  if (safeSubtotal <= 0) return 0;
  const raw = safeSubtotal * SERVICE_FEE_RATE;
  const rounded = Math.round(raw / 500) * 500;
  return Math.min(MAX_SERVICE_FEE, Math.max(MIN_SERVICE_FEE, rounded));
}

export function calculatePlatformCommission(subtotal) {
  const safeSubtotal = toSafeNonNegative(subtotal, 0);
  if (safeSubtotal <= 0) return 0;
  return Math.round((safeSubtotal * PLATFORM_COMMISSION_RATE) / 100) * 100;
}

export function calculateOrderBreakdown({
  subtotal = 0,
  method = 'PICKUP',
  farmCoords = null,
  buyerCoords = null,
} = {}) {
  const safeSubtotal = toSafeNonNegative(subtotal, 0);
  const serviceFee = calculateServiceFee(safeSubtotal);
  const shipping = calculateShippingFee({ method, farmCoords, buyerCoords });
  const shippingFee = shipping.shippingFee;
  const grandTotal = safeSubtotal + serviceFee + shippingFee;
  const platformCommission = calculatePlatformCommission(safeSubtotal);
  const farmerNetPayout = Math.max(
    0,
    safeSubtotal - platformCommission + shippingFee,
  );
  const adminRevenue = serviceFee + platformCommission;

  return {
    subtotal: safeSubtotal,
    serviceFee,
    shippingFee,
    distanceKm: shipping.distanceKm,
    isEstimatedFlat: shipping.isEstimatedFlat,
    grandTotal,
    platformCommission,
    farmerNetPayout,
    adminRevenue,
  };
}

export function encodeFeeTag({
  serviceFee = 0,
  shippingFee = 0,
  distanceKm = null,
  platformCommission = 0,
} = {}) {
  const svc = toSafeNonNegative(serviceFee, 0);
  const ship = toSafeNonNegative(shippingFee, 0);
  const comm = toSafeNonNegative(platformCommission, 0);
  const dist =
    distanceKm !== null &&
    distanceKm !== undefined &&
    Number.isFinite(Number(distanceKm))
      ? Number(Number(distanceKm).toFixed(1))
      : 'na';
  return `Fee:svc=${svc},ship=${ship},dist=${dist},comm=${comm}`;
}

export function parseFeeTag(rawValue) {
  if (typeof rawValue !== 'string' || !rawValue.trim()) return null;
  const cleaned = rawValue.replace(/^fee\s*:\s*/i, '').trim();
  if (!cleaned) return null;

  const map = {};
  cleaned.split(',').forEach((segment) => {
    const [k, v] = segment.split('=');
    if (!k || v === undefined) return;
    map[k.trim().toLowerCase()] = v.trim();
  });

  if (map.svc === undefined && map.ship === undefined && map.comm === undefined) {
    return null;
  }

  const parsedDist =
    map.dist !== undefined && map.dist !== '' && map.dist.toLowerCase() !== 'na'
      ? Number(map.dist)
      : null;

  return {
    serviceFee: toSafeNonNegative(map.svc, 0),
    shippingFee: toSafeNonNegative(map.ship, 0),
    distanceKm:
      parsedDist !== null && Number.isFinite(parsedDist) ? parsedDist : null,
    platformCommission: toSafeNonNegative(map.comm, 0),
  };
}
