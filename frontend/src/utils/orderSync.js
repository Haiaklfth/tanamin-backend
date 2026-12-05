import {
  LOCATION_UPDATED_EVENT,
  SYNCED_ORDERS_KEY,
  getAllSyncedOrdersMeta,
  getFarmLocation,
  getLinkedFarmerMeta,
} from './locationSync';
import {
  getProductOwnerRecord,
  isOrderOwnedByFarmer,
} from './ownershipSync';
import { enqueuePayoutFromCompletedOrder } from './adminHelpers';
import {
  calculatePlatformCommission,
  calculateServiceFee,
  encodeFeeTag,
  parseFeeTag,
} from './feeCalculator';

const CROP_PROGRESS_STORAGE_KEY = 'tanamin_crop_progress';
const CROP_PROGRESS_UPDATED_EVENT = 'tanamin-crop-progress-updated';
export const DELIVERY_TRACKING_STORAGE_KEY = 'tanamin_delivery_tracking';
export const DELIVERY_TRACKING_UPDATED_EVENT = 'tanamin-delivery-tracking-updated';
export const ORDER_FEES_STORAGE_KEY = 'tanamin_order_fees';
export const ORDER_FEES_UPDATED_EVENT = 'tanamin-order-fees-updated';

function archiveCompletedCycleProgressLogs({
  orderId = null,
  productId = null,
  productName = '',
  archiveAllForProduct = false,
} = {}) {
  try {
    const raw = localStorage.getItem(CROP_PROGRESS_STORAGE_KEY);
    const all = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(all) || all.length === 0) return;

    const orderIdStr = orderId ? String(orderId).trim() : '';
    const productIdStr = productId ? String(productId).trim() : '';
    const productNameNorm = productName?.trim().toLowerCase() || '';
    const nowIso = new Date().toISOString();
    let changed = false;

    const next = all.map((entry) => {
      if (!entry || entry.archived) return entry;

      const matchesExactOrder =
        orderIdStr &&
        ((entry.orderId && String(entry.orderId) === orderIdStr) ||
          (Array.isArray(entry.activeOrderIds) &&
            entry.activeOrderIds.length === 1 &&
            String(entry.activeOrderIds[0]) === orderIdStr));

      const matchesProduct =
        (productIdStr &&
          entry.productId &&
          String(entry.productId) === productIdStr) ||
        (!entry.productId &&
          productNameNorm &&
          entry.productName?.trim().toLowerCase() === productNameNorm);

      if (matchesExactOrder || (archiveAllForProduct && matchesProduct)) {
        changed = true;
        return {
          ...entry,
          archived: true,
          archivedAt: nowIso,
          completedOrderId: orderIdStr || entry.completedOrderId || null,
        };
      }

      if (
        orderIdStr &&
        Array.isArray(entry.activeOrderIds) &&
        entry.activeOrderIds.some((id) => String(id) === orderIdStr)
      ) {
        const remaining = entry.activeOrderIds.filter(
          (id) => String(id) !== orderIdStr,
        );
        changed = true;
        return {
          ...entry,
          activeOrderIds: remaining,
          ...(remaining.length === 0
            ? {
                archived: true,
                archivedAt: nowIso,
                completedOrderId: orderIdStr,
              }
            : {}),
        };
      }

      return entry;
    });

    if (changed) {
      localStorage.setItem(CROP_PROGRESS_STORAGE_KEY, JSON.stringify(next));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(CROP_PROGRESS_UPDATED_EVENT));
      }
    }
  } catch {
  }
}

export const ORDER_SYNC_UPDATED_EVENT = 'tanamin-order-sync-updated';

export const PAYMENT_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
};

export const ORDER_STATUS = {
  WAITING_PAYMENT_VERIFY: 'WAITING_PAYMENT_VERIFY',
  PAYMENT_REJECTED: 'PAYMENT_REJECTED',
  PERLU_DIPROSES: 'PERLU_DIPROSES',
  SIAP_DIAMBIL: 'SIAP_DIAMBIL',
  MENUNGGU_KONFIRMASI_PEMBELI: 'MENUNGGU_KONFIRMASI_PEMBELI',
  COMPLETED: 'COMPLETED',
};

const VALID_FARMER_VERIFIED_STATUSES = new Set([
  ORDER_STATUS.PERLU_DIPROSES,
  ORDER_STATUS.SIAP_DIAMBIL,
  ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI,
  ORDER_STATUS.COMPLETED,
]);

function readSyncedOrdersMap() {
  return getAllSyncedOrdersMeta();
}

function writeSyncedOrdersMap(nextMap) {
  try {
    localStorage.setItem(SYNCED_ORDERS_KEY, JSON.stringify(nextMap));
  } catch {
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ORDER_SYNC_UPDATED_EVENT));
    window.dispatchEvent(new CustomEvent(LOCATION_UPDATED_EVENT));
  }
}

export function getSyncedOrder(orderId) {
  if (!orderId) return null;
  const all = readSyncedOrdersMap();
  return all[String(orderId)] || null;
}

export function upsertSyncedOrder(orderId, patch = {}) {
  if (!orderId) return null;
  const key = String(orderId);
  const all = readSyncedOrdersMap();
  const existing = all[key] || {};

  const merged = {
    ...existing,
    ...patch,
    orderId: key,
    updatedAt: new Date().toISOString(),
  };

  all[key] = merged;
  writeSyncedOrdersMap(all);
  return merged;
}

export function buildSelfPickupAddress(farmLocation = {}, fallback = {}) {
  const farmName =
    farmLocation?.farmName?.trim() ||
    fallback.farmName?.trim() ||
    'Kebun Mitra TANAMIN';
  const pickupAddress =
    farmLocation?.address?.trim() ||
    fallback.location?.trim() ||
    'Lokasi Kebun Petani';
  return `Self-Pickup di Kebun: ${farmName} - ${pickupAddress}`;
}

export function formatOrderShipping({
  method = 'PICKUP',
  address = '',
  landmark = '',
  mapsUrl = '',
  latitude = '',
  longitude = '',
  note = '',
  farmLocationText = '',
  feeMeta = null,
} = {}) {
  const resolvedMapsUrl = mapsUrl || (latitude && longitude
    ? `https://www.google.com/maps?q=${latitude},${longitude}`
    : '');
  const feeTag = feeMeta ? encodeFeeTag(feeMeta) : '';
  if (method === 'DELIVERY') {
    return [
      '[DELIVERY]',
      `Alamat: ${address || '-'}`,
      landmark ? `Patokan: ${landmark}` : '',
      resolvedMapsUrl ? `Maps: ${resolvedMapsUrl}` : '',
      latitude && longitude ? `Koordinat: ${latitude}, ${longitude}` : '',
      note ? `Catatan: ${note}` : '',
      feeTag,
    ].filter(Boolean).join(' | ');
  }
  return [
    '[SELF-PICKUP]',
    `Lokasi kebun: ${farmLocationText || address || 'Lokasi kebun petani'}`,
    note ? `Catatan: ${note}` : '',
    feeTag,
  ].filter(Boolean).join(' | ');
}

export function parseOrderShipping(shippingAddress = '') {
  const rawText = String(shippingAddress || '').trim();
  const method = rawText.startsWith('[DELIVERY]') ? 'DELIVERY' : 'PICKUP';
  const fields = {};
  rawText.replace(/^\[(?:DELIVERY|SELF-PICKUP)\]\s*/, '').split(/\s*\|\s*/).forEach((part) => {
    const separator = part.indexOf(':');
    if (separator < 0) return;
    const key = part.slice(0, separator).trim().toLowerCase();
    fields[key] = part.slice(separator + 1).trim();
  });
  const address = method === 'DELIVERY'
    ? (fields.alamat || '')
    : (fields['lokasi kebun'] || rawText.replace(/^\[SELF-PICKUP\]\s*/, ''));
  const coordinates = fields.koordinat?.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
  const mapCoordinates = !coordinates && fields.maps
    ? fields.maps.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)|[?&](?:q|query)=(-?\d+(?:\.\d+)?)(?:%2C|,)\s*(-?\d+(?:\.\d+)?)/i)
    : null;
  const feeMeta = fields.fee ? parseFeeTag(fields.fee) : null;
  return {
    method,
    address,
    landmark: fields.patokan || '',
    mapsUrl: fields.maps || '',
    latitude: coordinates?.[1] || mapCoordinates?.[1] || mapCoordinates?.[3] || '',
    longitude: coordinates?.[2] || mapCoordinates?.[2] || mapCoordinates?.[4] || '',
    note: fields.catatan || '',
    feeMeta,
    rawText,
  };
}

function readOrderFeesMap() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ORDER_FEES_STORAGE_KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function getOrderFees(orderId) {
  if (!orderId) return null;
  return readOrderFeesMap()[String(orderId)] || null;
}

export function saveOrderFees(orderId, breakdown = {}) {
  if (!orderId) return null;
  const safeNum = (val) => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
  };

  const subtotal = safeNum(breakdown.subtotal);
  const serviceFee = safeNum(breakdown.serviceFee);
  const shippingFee = safeNum(breakdown.shippingFee);
  const platformCommission =
    breakdown.platformCommission !== undefined
      ? safeNum(breakdown.platformCommission)
      : calculatePlatformCommission(subtotal);
  const grandTotal =
    breakdown.grandTotal !== undefined
      ? safeNum(breakdown.grandTotal)
      : subtotal + serviceFee + shippingFee;
  const farmerNetPayout = Math.max(
    0,
    subtotal - platformCommission + shippingFee,
  );
  const adminRevenue = serviceFee + platformCommission;
  const rawDist = breakdown.distanceKm;
  const distanceKm =
    rawDist !== null && rawDist !== undefined && Number.isFinite(Number(rawDist))
      ? Math.round(Number(rawDist) * 10) / 10
      : null;

  const record = {
    orderId: String(orderId),
    method: breakdown.method === 'DELIVERY' ? 'DELIVERY' : 'PICKUP',
    subtotal,
    serviceFee,
    shippingFee,
    distanceKm,
    isEstimatedFlat: Boolean(breakdown.isEstimatedFlat),
    grandTotal,
    platformCommission,
    farmerNetPayout,
    adminRevenue,
    updatedAt: new Date().toISOString(),
  };

  const all = readOrderFeesMap();
  all[String(orderId)] = record;
  try {
    localStorage.setItem(ORDER_FEES_STORAGE_KEY, JSON.stringify(all));
  } catch {
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(ORDER_FEES_UPDATED_EVENT, {
        detail: { orderId: String(orderId), data: record },
      }),
    );
    window.dispatchEvent(new CustomEvent(ORDER_SYNC_UPDATED_EVENT));
  }
  return record;
}

export function resolveOrderFinancials(orderLike, extraMeta = null) {
  const safeNum = (val) => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
  };

  const orderId =
    orderLike?.orderId ||
    orderLike?.order?.id ||
    orderLike?.id ||
    extraMeta?.orderId ||
    null;
  const syncedMeta = extraMeta || (orderId ? getSyncedOrder(orderId) : null);
  const storedFees = orderId ? getOrderFees(orderId) : null;

  const rawShipping =
    orderLike?.shippingAddress ||
    orderLike?.order?.shippingAddress ||
    syncedMeta?.shippingAddress ||
    '';
  const parsedShipping = parseOrderShipping(rawShipping);
  const method =
    orderLike?.deliveryMethod === 'DELIVERY' ||
    syncedMeta?.deliveryMethod === 'DELIVERY' ||
    storedFees?.method === 'DELIVERY' ||
    parsedShipping.method === 'DELIVERY'
      ? 'DELIVERY'
      : 'PICKUP';

  const itemsList = Array.isArray(orderLike?.items)
    ? orderLike.items
    : Array.isArray(orderLike?.order?.items)
      ? orderLike.order.items
      : [];
  const itemsSubtotal = itemsList.reduce((sum, item) => {
    const itemSub = Number(item?.subtotal);
    if (Number.isFinite(itemSub) && itemSub > 0) return sum + itemSub;
    const unitPrice = Number(item?.price || item?.product?.price || 0);
    const qty = Number(item?.quantity || 0);
    if (Number.isFinite(unitPrice) && Number.isFinite(qty) && unitPrice > 0 && qty > 0) {
      return sum + unitPrice * qty;
    }
    return sum;
  }, 0);

  const rawTotal = safeNum(
    orderLike?.grandTotal ??
      orderLike?.grossAmount ??
      orderLike?.totalAmount ??
      orderLike?.totalPrice ??
      orderLike?.order?.totalAmount ??
      orderLike?.amount ??
      syncedMeta?.grandTotal ??
      syncedMeta?.totalAmount ??
      itemsSubtotal,
  );

  if (storedFees && storedFees.grandTotal > 0) {
    const subtotal = safeNum(storedFees.subtotal);
    const serviceFee = safeNum(storedFees.serviceFee);
    const shippingFee = safeNum(storedFees.shippingFee);
    const platformCommission = safeNum(storedFees.platformCommission);
    const grandTotal = subtotal + serviceFee + shippingFee;
    const farmerNetPayout = Math.max(
      0,
      subtotal - platformCommission + shippingFee,
    );
    const adminRevenue = serviceFee + platformCommission;
    return {
      subtotal,
      serviceFee,
      shippingFee,
      distanceKm: storedFees.distanceKm ?? parsedShipping.feeMeta?.distanceKm ?? null,
      isEstimatedFlat: Boolean(storedFees.isEstimatedFlat),
      grandTotal,
      platformCommission,
      farmerNetPayout,
      adminRevenue,
      method,
      hasFeeBreakdown: serviceFee > 0 || shippingFee > 0,
      isLegacyFallback: false,
    };
  }

  if (parsedShipping.feeMeta) {
    const serviceFee = safeNum(parsedShipping.feeMeta.serviceFee);
    const shippingFee = safeNum(parsedShipping.feeMeta.shippingFee);
    const derivedSubtotal =
      itemsSubtotal > 0
        ? Math.round(itemsSubtotal)
        : Math.max(0, rawTotal - serviceFee - shippingFee);
    const platformCommission =
      parsedShipping.feeMeta.platformCommission > 0
        ? safeNum(parsedShipping.feeMeta.platformCommission)
        : calculatePlatformCommission(derivedSubtotal);
    const grandTotal = derivedSubtotal + serviceFee + shippingFee;
    const farmerNetPayout = Math.max(
      0,
      derivedSubtotal - platformCommission + shippingFee,
    );
    const adminRevenue = serviceFee + platformCommission;
    return {
      subtotal: derivedSubtotal,
      serviceFee,
      shippingFee,
      distanceKm: parsedShipping.feeMeta.distanceKm ?? null,
      isEstimatedFlat: method === 'DELIVERY' && parsedShipping.feeMeta.distanceKm === null && shippingFee > 0,
      grandTotal,
      platformCommission,
      farmerNetPayout,
      adminRevenue,
      method,
      hasFeeBreakdown: serviceFee > 0 || shippingFee > 0,
      isLegacyFallback: false,
    };
  }

  const inlineSource =
    orderLike?.serviceFee !== undefined ||
    orderLike?.shippingFee !== undefined ||
    orderLike?.platformCommission !== undefined
      ? orderLike
      : syncedMeta?.serviceFee !== undefined ||
          syncedMeta?.shippingFee !== undefined
        ? syncedMeta
        : null;

  if (inlineSource) {
    const serviceFee = safeNum(inlineSource.serviceFee);
    const shippingFee = safeNum(inlineSource.shippingFee);
    const subtotal =
      inlineSource.subtotal !== undefined
        ? safeNum(inlineSource.subtotal)
        : itemsSubtotal > 0
          ? Math.round(itemsSubtotal)
          : Math.max(0, rawTotal - serviceFee - shippingFee);
    const platformCommission =
      inlineSource.platformCommission !== undefined
        ? safeNum(inlineSource.platformCommission)
        : calculatePlatformCommission(subtotal);
    const grandTotal = subtotal + serviceFee + shippingFee;
    const farmerNetPayout = Math.max(
      0,
      subtotal - platformCommission + shippingFee,
    );
    const adminRevenue = serviceFee + platformCommission;
    return {
      subtotal,
      serviceFee,
      shippingFee,
      distanceKm: inlineSource.distanceKm ?? null,
      isEstimatedFlat: Boolean(inlineSource.isEstimatedFlat),
      grandTotal,
      platformCommission,
      farmerNetPayout,
      adminRevenue,
      method,
      hasFeeBreakdown: serviceFee > 0 || shippingFee > 0,
      isLegacyFallback: false,
    };
  }

  const roundedItemsSub = Math.round(itemsSubtotal);
  if (roundedItemsSub > 0 && rawTotal > roundedItemsSub) {
    const extraDiff = rawTotal - roundedItemsSub;
    const inferredServiceFee = Math.min(
      extraDiff,
      calculateServiceFee(roundedItemsSub),
    );
    const inferredShippingFee = Math.max(0, extraDiff - inferredServiceFee);
    const platformCommission = calculatePlatformCommission(roundedItemsSub);
    const farmerNetPayout = Math.max(
      0,
      roundedItemsSub - platformCommission + inferredShippingFee,
    );
    const adminRevenue = inferredServiceFee + platformCommission;
    return {
      subtotal: roundedItemsSub,
      serviceFee: inferredServiceFee,
      shippingFee: inferredShippingFee,
      distanceKm: null,
      isEstimatedFlat: inferredShippingFee > 0,
      grandTotal: rawTotal,
      platformCommission,
      farmerNetPayout,
      adminRevenue,
      method,
      hasFeeBreakdown: true,
      isLegacyFallback: false,
    };
  }

  const fallbackSubtotal = rawTotal;
  const fallbackCommission = calculatePlatformCommission(fallbackSubtotal);
  return {
    subtotal: fallbackSubtotal,
    serviceFee: 0,
    shippingFee: 0,
    distanceKm: null,
    isEstimatedFlat: false,
    grandTotal: fallbackSubtotal,
    platformCommission: fallbackCommission,
    farmerNetPayout: Math.max(0, fallbackSubtotal - fallbackCommission),
    adminRevenue: fallbackCommission,
    method,
    hasFeeBreakdown: false,
    isLegacyFallback: true,
  };
}

function readDeliveryTrackingMap() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DELIVERY_TRACKING_STORAGE_KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function getDeliveryTracking(orderId) {
  if (!orderId) return null;
  return readDeliveryTrackingMap()[String(orderId)] || null;
}

export function saveDeliveryTracking(orderId, data = {}) {
  if (!orderId) return null;
  const stage = ['PREPARING', 'ON_THE_WAY', 'ARRIVED'].includes(data.stage)
    ? data.stage
    : 'PREPARING';
  const record = {
    stage,
    courierInfo: String(data.courierInfo || '').trim(),
    estimatedArrival: String(data.estimatedArrival || '').trim(),
    updatedAt: new Date().toISOString(),
  };
  const all = readDeliveryTrackingMap();
  all[String(orderId)] = record;
  try {
    localStorage.setItem(DELIVERY_TRACKING_STORAGE_KEY, JSON.stringify(all));
  } catch {
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DELIVERY_TRACKING_UPDATED_EVENT, { detail: { orderId: String(orderId), data: record } }));
    window.dispatchEvent(new CustomEvent(ORDER_SYNC_UPDATED_EVENT));
  }
  return record;
}

export function registerCheckoutOrder(orderId, payload = {}) {
  if (!orderId) return null;

  const resolvedLocation =
    payload.pickupLocation ||
    getFarmLocation({
      farmerId: payload.farmerId,
      farmerProfileId: payload.farmerProfileId,
      productId: payload.productId,
      productName: payload.productName,
      email: payload.farmerEmail,
      farmName: payload.farmName,
    }) ||
    null;

  const deliveryMethod = payload.deliveryMethod === 'DELIVERY' ? 'DELIVERY' : 'PICKUP';
  const formattedPickupAddress =
    payload.shippingAddress?.trim() ||
    buildSelfPickupAddress(resolvedLocation, {
      farmName: payload.farmName,
    });

  if (
    payload.subtotal !== undefined ||
    payload.serviceFee !== undefined ||
    payload.shippingFee !== undefined
  ) {
    saveOrderFees(orderId, {
      method: deliveryMethod,
      subtotal: payload.subtotal ?? payload.totalAmount ?? 0,
      serviceFee: payload.serviceFee ?? 0,
      shippingFee: payload.shippingFee ?? 0,
      distanceKm: payload.distanceKm ?? null,
      isEstimatedFlat: Boolean(payload.isEstimatedFlat),
      grandTotal: payload.grandTotal ?? payload.totalAmount ?? 0,
      platformCommission: payload.platformCommission,
    });
  }

  return upsertSyncedOrder(orderId, {
    ...payload,
    deliveryMethod,
    shippingAddress: formattedPickupAddress,
    pickupSchedule: String(payload.pickupSchedule || '').trim(),
    pickupLocation: resolvedLocation,
    paymentStatus: PAYMENT_STATUS.PENDING,
    orderStatus: ORDER_STATUS.WAITING_PAYMENT_VERIFY,
    status: ORDER_STATUS.WAITING_PAYMENT_VERIFY,
    adminVerifiedAt: null,
    rejectionReason: '',
    createdAt: payload.createdAt || new Date().toISOString(),
  });
}

export function markOrderPaymentReuploaded(orderId, extra = {}) {
  if (!orderId) return null;

  return upsertSyncedOrder(orderId, {
    ...extra,
    paymentStatus: PAYMENT_STATUS.PENDING,
    orderStatus: ORDER_STATUS.WAITING_PAYMENT_VERIFY,
    status: ORDER_STATUS.WAITING_PAYMENT_VERIFY,
    adminVerifiedAt: null,
    rejectionReason: '',
  });
}

function buildOrderPayloadFromAdminPayment(payment, farmerMeta = {}) {
  const order = payment?.order || {};
  const firstItem = order.items?.[0] || null;
  const productId = firstItem?.productId || firstItem?.product?.id || null;
  const productName = firstItem?.product?.name || 'Pesanan Hasil Tani';
  const totalQty = (order.items || []).reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0,
  );
  const itemsSummary = (order.items || [])
    .map((item) => `${item.product?.name || 'Produk'} × ${item.quantity} kg`)
    .join(', ');

  const ownerRecord = productId ? getProductOwnerRecord(productId) : null;
  const linkedFarmer = getLinkedFarmerMeta({
    productId,
    productName,
    farmerProfileId: farmerMeta.farmerProfileId || farmerMeta.farmerId || null,
  });

  const resolvedFarmerProfileId =
    farmerMeta.farmerProfileId ||
    farmerMeta.farmerId ||
    ownerRecord?.farmerProfileId ||
    linkedFarmer?.farmerProfileId ||
    null;

  const resolvedFarmerUserId =
    farmerMeta.farmerUserId ||
    ownerRecord?.ownerUserId ||
    linkedFarmer?.farmerId ||
    null;

  const resolvedFarmerEmail =
    farmerMeta.farmerEmail ||
    ownerRecord?.ownerEmail ||
    linkedFarmer?.email ||
    '';

  const resolvedFarmName =
    farmerMeta.farmName ||
    ownerRecord?.farmName ||
    linkedFarmer?.farmName ||
    '';

  const resolvedFarmerName =
    farmerMeta.farmerName ||
    ownerRecord?.ownerName ||
    linkedFarmer?.farmerName ||
    '';

  const farmLocation = getFarmLocation({
    farmerId: resolvedFarmerUserId,
    farmerProfileId: resolvedFarmerProfileId,
    productId,
    productName,
    email: resolvedFarmerEmail,
    farmName: resolvedFarmName,
    fallbackAddress: farmerMeta.location || linkedFarmer?.address || '',
    fallbackFarmerName: resolvedFarmerName,
  });

  return {
    paymentId: payment?.id || null,
    customerId: order.customerId || order.customer?.id || null,
    customerEmail: order.customer?.email?.trim().toLowerCase() || '',
    recipientName: order.customer?.name || 'Pembeli TANAMIN',
    productId,
    productName,
    itemType: farmerMeta.productType || firstItem?.product?.type || null,
    productSummary: itemsSummary || productName,
    quantity: totalQty || firstItem?.quantity || 1,
    totalAmount: Number(payment?.amount || order.totalAmount || 0),
    items: (order.items || []).map((item) => ({
      productId: item.productId || item.product?.id || null,
      name: item.product?.name || 'Produk',
      quantity: Number(item.quantity || 1),
    })),
    farmerId: resolvedFarmerUserId,
    farmerProfileId: resolvedFarmerProfileId,
    farmerEmail: resolvedFarmerEmail,
    farmerName: resolvedFarmerName,
    farmName: resolvedFarmName,
    deliveryMethod: order.fulfillmentMethod === 'DELIVERY' ? 'DELIVERY' : 'PICKUP',
    shippingAddress: order.shippingAddress || '',
    pickupLocation: farmLocation || null,
  };
}

export function markOrderPaymentApprovedByAdmin(payment, farmerMeta = {}) {
  const orderId = payment?.orderId || payment?.order?.id;
  if (!orderId) return null;

  const existing = getSyncedOrder(orderId) || {};
  const derived = buildOrderPayloadFromAdminPayment(payment, farmerMeta);
  const nowIso = new Date().toISOString();

  return upsertSyncedOrder(orderId, {
    ...derived,
    ...existing,
    paymentId: payment?.id || existing.paymentId || derived.paymentId,
    customerId: existing.customerId || derived.customerId,
    customerEmail: existing.customerEmail || derived.customerEmail,
    recipientName: existing.recipientName || derived.recipientName,
    productId: existing.productId || derived.productId,
    productName: existing.productName || derived.productName,
    itemType: existing.itemType || derived.itemType || null,
    productSummary: existing.productSummary || derived.productSummary,
    quantity: existing.quantity || derived.quantity,
    totalAmount: Number(
      payment?.amount || existing.totalAmount || derived.totalAmount || 0,
    ),
    items:
      Array.isArray(existing.items) && existing.items.length > 0
        ? existing.items
        : derived.items,
    farmerId: existing.farmerId || derived.farmerId,
    farmerProfileId: existing.farmerProfileId || derived.farmerProfileId,
    farmerEmail: existing.farmerEmail || derived.farmerEmail,
    farmerName: existing.farmerName || derived.farmerName,
    farmName: existing.farmName || derived.farmName,
    pickupLocation: existing.pickupLocation || derived.pickupLocation,
    paymentStatus: PAYMENT_STATUS.APPROVED,
    orderStatus: ORDER_STATUS.PERLU_DIPROSES,
    status: ORDER_STATUS.PERLU_DIPROSES,
    adminVerifiedAt: nowIso,
    rejectionReason: '',
  });
}

export function markOrderPaymentRejectedByAdmin(
  payment,
  rejectionReason = '',
) {
  const orderId = payment?.orderId || payment?.order?.id;
  if (!orderId) return null;

  const existing = getSyncedOrder(orderId) || {};
  const derived = buildOrderPayloadFromAdminPayment(payment);

  return upsertSyncedOrder(orderId, {
    ...derived,
    ...existing,
    paymentId: payment?.id || existing.paymentId || derived.paymentId,
    paymentStatus: PAYMENT_STATUS.REJECTED,
    orderStatus: ORDER_STATUS.PAYMENT_REJECTED,
    status: ORDER_STATUS.PAYMENT_REJECTED,
    adminVerifiedAt: null,
    rejectionReason: String(rejectionReason || '').trim(),
  });
}

function normalizeVerifiedOrderStatus(entry) {
  const raw = entry?.orderStatus || entry?.status || '';
  if (VALID_FARMER_VERIFIED_STATUSES.has(raw)) {
    return raw;
  }
  if (raw === 'PROCESSING' || raw === 'CONFIRMED') {
    return ORDER_STATUS.PERLU_DIPROSES;
  }
  if (raw === 'READY') {
    return ORDER_STATUS.SIAP_DIAMBIL;
  }
  return ORDER_STATUS.PERLU_DIPROSES;
}

export function getFarmerVerifiedOrders(user, profile = null) {
  if (!user?.id) return [];

  const syncedMap = readSyncedOrdersMap();
  const verifiedOrders = [];

  Object.values(syncedMap).forEach((entry) => {
    if (!entry || !entry.orderId) return;

    if (entry.paymentStatus !== PAYMENT_STATUS.APPROVED) return;
    if (
      entry.orderStatus === ORDER_STATUS.WAITING_PAYMENT_VERIFY ||
      entry.orderStatus === ORDER_STATUS.PAYMENT_REJECTED
    ) {
      return;
    }

    if (!isOrderOwnedByFarmer(entry, user, profile)) return;

    const orderStatus = normalizeVerifiedOrderStatus(entry);
    const productSummary =
      entry.productSummary ||
      (entry.quantity
        ? `${entry.productName || 'Produk'} × ${entry.quantity} kg`
        : entry.productName || 'Pesanan Hasil Tani');

    verifiedOrders.push({
      id: String(entry.orderId),
      orderId: String(entry.orderId),
      productId: entry.productId || null,
      productName: entry.productName || 'Pesanan Hasil Tani',
      itemType: entry.itemType || null,
      productSummary,
      quantity: Number(entry.quantity || 1),
      items: Array.isArray(entry.items) ? entry.items : [],
      customerId: entry.customerId || null,
      customerName: entry.recipientName || 'Pembeli TANAMIN',
      customerPhone: entry.whatsapp || '',
      totalAmount: Number(entry.totalAmount || 0),
      deliveryMethod: entry.deliveryMethod || 'PICKUP',
      shippingAddress: entry.shippingAddress || '',
      pickupSchedule: entry.pickupSchedule || '',
      notes: entry.notes || '',
      paymentStatus: PAYMENT_STATUS.APPROVED,
      orderStatus,
      status: orderStatus,
      adminVerifiedAt: entry.adminVerifiedAt || null,
      readyAt: entry.readyAt || null,
      handedOverAt: entry.handedOverAt || null,
      completedAt: entry.completedAt || null,
      createdAt: entry.createdAt || entry.updatedAt || new Date().toISOString(),
      updatedAt: entry.updatedAt || entry.createdAt || new Date().toISOString(),
      pickupLocation: entry.pickupLocation || null,
    });
  });

  return verifiedOrders.sort(
    (a, b) =>
      new Date(b.adminVerifiedAt || b.updatedAt || b.createdAt || 0) -
      new Date(a.adminVerifiedAt || a.updatedAt || a.createdAt || 0),
  );
}

export function matchVerifiedOrdersForProduct(verifiedOrders = [], product) {
  if (!Array.isArray(verifiedOrders) || !product?.id) {
    return { orders: [], activeOrders: [], totalBookedSlots: 0 };
  }

  const targetId = String(product.id).trim();
  const targetName = (product.name || '').trim().toLowerCase();
  const matched = [];
  let totalBookedSlots = 0;

  verifiedOrders.forEach((order) => {
    if (!order || order.paymentStatus !== PAYMENT_STATUS.APPROVED) return;

    let matchedQty = 0;

    if (Array.isArray(order.items) && order.items.length > 0) {
      const matchingItems = order.items.filter((item) => {
        const itemProdId = item?.productId || item?.product?.id;
        if (itemProdId && String(itemProdId).trim() === targetId) return true;
        if (!itemProdId && targetName && item?.name?.trim().toLowerCase() === targetName) {
          return true;
        }
        return false;
      });
      if (matchingItems.length > 0) {
        matchedQty = matchingItems.reduce(
          (sum, item) => sum + Math.max(1, Number(item.quantity || 1)),
          0,
        );
      }
    }

    if (matchedQty === 0) {
      if (order.productId && String(order.productId).trim() === targetId) {
        matchedQty = Math.max(1, Number(order.quantity || 1));
      } else if (
        !order.productId &&
        targetName &&
        order.productName?.trim().toLowerCase() === targetName
      ) {
        matchedQty = Math.max(1, Number(order.quantity || 1));
      }
    }

    if (matchedQty > 0) {
      matched.push(order);
      totalBookedSlots += matchedQty;
    }
  });

  const activeOrders = matched.filter(
    (order) => order.orderStatus !== ORDER_STATUS.COMPLETED,
  );

  return {
    orders: matched,
    activeOrders,
    totalBookedSlots,
  };
}

export function advanceFarmerOrderStatus(orderId, user, profile = null) {
  if (!orderId || !user?.id) return null;

  const existing = getSyncedOrder(orderId);
  if (!existing) return null;
  if (existing.paymentStatus !== PAYMENT_STATUS.APPROVED) return null;
  if (!isOrderOwnedByFarmer(existing, user, profile)) return null;

  const currentStatus = normalizeVerifiedOrderStatus(existing);
  const nowIso = new Date().toISOString();

  if (currentStatus === ORDER_STATUS.PERLU_DIPROSES) {
    return upsertSyncedOrder(orderId, {
      orderStatus: ORDER_STATUS.SIAP_DIAMBIL,
      status: ORDER_STATUS.SIAP_DIAMBIL,
      readyAt: nowIso,
    });
  }

  if (currentStatus === ORDER_STATUS.SIAP_DIAMBIL) {
    return upsertSyncedOrder(orderId, {
      orderStatus: ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI,
      status: ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI,
      handedOverAt: nowIso,
    });
  }

  return null;
}

export function markPreOrderOrdersReadyByFarmer(
  product,
  user,
  profile = null,
) {
  if (!product?.id || !user?.id) return [];

  const verified = getFarmerVerifiedOrders(user, profile);
  const { activeOrders } = matchVerifiedOrdersForProduct(verified, product);
  const toPromote = activeOrders.filter(
    (order) => order.orderStatus === ORDER_STATUS.PERLU_DIPROSES,
  );
  if (toPromote.length === 0) return [];

  const nowIso = new Date().toISOString();
  const promotedIds = [];

  toPromote.forEach((order) => {
    const res = upsertSyncedOrder(order.id, {
      orderStatus: ORDER_STATUS.SIAP_DIAMBIL,
      status: ORDER_STATUS.SIAP_DIAMBIL,
      readyAt: nowIso,
    });
    if (res) promotedIds.push(order.id);
  });

  return promotedIds;
}

export function confirmOrderReceivedByCustomer(
  order,
  { farmLocation = null, productInfo = null, customerName = '' } = {},
) {
  if (!order?.id) return null;

  const existing = getSyncedOrder(order.id) || {};
  const nowIso = new Date().toISOString();

  const firstItem = order.items?.[0] || null;
  const firstProductId = firstItem?.product?.id || firstItem?.productId || null;
  const firstProductName =
    firstItem?.product?.name || productInfo?.name || existing.productName || 'Komoditas TANAMIN';
  const itemsSummary = (order.items || [])
    .map((item) => `${item.product?.name || 'Produk'} ×${item.quantity}`)
    .join(', ');

  const ownerRecord = firstProductId ? getProductOwnerRecord(firstProductId) : null;
  const linkedFarmer = getLinkedFarmerMeta({
    productId: firstProductId,
    productName: firstProductName,
    farmerProfileId:
      existing.farmerProfileId ||
      productInfo?.farmerId ||
      productInfo?.farmer?.id ||
      null,
  });

  const updated = upsertSyncedOrder(order.id, {
    paymentStatus: PAYMENT_STATUS.APPROVED,
    orderStatus: ORDER_STATUS.COMPLETED,
    status: ORDER_STATUS.COMPLETED,
    adminVerifiedAt:
      existing.adminVerifiedAt || order.payment?.verifiedAt || nowIso,
    completedAt: nowIso,
    recipientName: existing.recipientName || customerName || 'Pembeli TANAMIN',
    productId: existing.productId || firstProductId,
    productName: existing.productName || firstProductName,
    productSummary: existing.productSummary || itemsSummary || firstProductName,
    totalAmount: Number(order.totalAmount || existing.totalAmount || 0),
    farmerId:
      existing.farmerId ||
      farmLocation?.farmerId ||
      ownerRecord?.ownerUserId ||
      linkedFarmer?.farmerId ||
      null,
    farmerProfileId:
      existing.farmerProfileId ||
      farmLocation?.farmerProfileId ||
      productInfo?.farmerId ||
      ownerRecord?.farmerProfileId ||
      linkedFarmer?.farmerProfileId ||
      null,
    farmerEmail:
      existing.farmerEmail ||
      farmLocation?.email ||
      ownerRecord?.ownerEmail ||
      linkedFarmer?.email ||
      '',
    farmerName:
      existing.farmerName ||
      farmLocation?.farmerName ||
      ownerRecord?.ownerName ||
      linkedFarmer?.farmerName ||
      'Mitra Petani',
    farmName:
      existing.farmName ||
      farmLocation?.farmName ||
      ownerRecord?.farmName ||
      linkedFarmer?.farmName ||
      'Kebun Mitra TANAMIN',
  });

  const financials = resolveOrderFinancials(order, updated || existing);

  enqueuePayoutFromCompletedOrder({
    orderId: String(order.id),
    paymentId: order.payment?.id || existing.paymentId || `pay-${order.id}`,
    customerName:
      existing.recipientName || customerName || 'Pembeli TANAMIN',
    itemsSummary: itemsSummary || firstProductName,
    amount: financials.farmerNetPayout,
    grossAmount: financials.grandTotal,
    subtotal: financials.subtotal,
    serviceFee: financials.serviceFee,
    shippingFee: financials.shippingFee,
    distanceKm: financials.distanceKm,
    platformCommission: financials.platformCommission,
    farmerNetPayout: financials.farmerNetPayout,
    adminRevenue: financials.adminRevenue,
    deliveryMethod: financials.method,
    farmerId: updated?.farmerProfileId || updated?.farmerId || null,
    farmerUserId: updated?.farmerId || null,
    farmerName: updated?.farmerName || 'Mitra Petani',
    farmerEmail: updated?.farmerEmail || '',
    farmName: updated?.farmName || 'Kebun Mitra TANAMIN',
  });

  const targetProductId = updated?.productId || firstProductId || null;
  const targetProductName = updated?.productName || firstProductName || '';
  const allSyncedAfter = readSyncedOrdersMap();
  const hasOtherActiveOrdersForProduct = Object.values(allSyncedAfter).some(
    (entry) => {
      if (!entry || !entry.orderId) return false;
      if (String(entry.orderId) === String(order.id)) return false;
      if (entry.paymentStatus !== PAYMENT_STATUS.APPROVED) return false;
      const normalized = normalizeVerifiedOrderStatus(entry);
      if (normalized === ORDER_STATUS.COMPLETED) return false;

      if (
        targetProductId &&
        entry.productId &&
        String(entry.productId) === String(targetProductId)
      ) {
        return true;
      }
      if (
        Array.isArray(entry.items) &&
        targetProductId &&
        entry.items.some(
          (item) =>
            String(item?.productId || item?.product?.id || '') ===
            String(targetProductId),
        )
      ) {
        return true;
      }
      return false;
    },
  );

  archiveCompletedCycleProgressLogs({
    orderId: String(order.id),
    productId: targetProductId,
    productName: targetProductName,
    archiveAllForProduct: !hasOtherActiveOrdersForProduct,
  });

  return updated;
}

export function resolveBuyerOrderState(order, synced = null, locallyCompleted = false) {
  const backendOrderStatus = order?.status || 'PENDING';
  const backendPaymentStatus = order?.payment?.status || 'UNPAID';

  if (backendOrderStatus === 'CANCELLED') {
    return {
      tabBucket: 'CANCELLED',
      orderStatus: 'CANCELLED',
      paymentStatus: backendPaymentStatus,
      orderBadge: {
        label: 'Dibatalkan',
        badgeClass: 'bg-red-50 text-red-700 border border-red-200',
      },
      paymentBadge: {
        label: 'Pesanan Dibatalkan',
        badgeClass: 'bg-red-50 text-red-700 border border-red-200',
      },
      rejectionReason: order?.payment?.rejectionReason || synced?.rejectionReason || '',
      needsPaymentUpload: false,
      canConfirmReceived: false,
      farmerStepLabel: 'Pesanan dibatalkan',
    };
  }

  if (
    backendPaymentStatus === PAYMENT_STATUS.REJECTED ||
    (backendPaymentStatus !== PAYMENT_STATUS.APPROVED &&
      synced?.paymentStatus === PAYMENT_STATUS.REJECTED)
  ) {
    return {
      tabBucket: 'PENDING',
      orderStatus: ORDER_STATUS.PAYMENT_REJECTED,
      paymentStatus: PAYMENT_STATUS.REJECTED,
      orderBadge: {
        label: 'Pembayaran Ditolak',
        badgeClass: 'bg-red-50 text-red-700 border border-red-200',
      },
      paymentBadge: {
        label: 'Pembayaran Ditolak',
        badgeClass: 'bg-red-50 text-red-700 border border-red-200',
      },
      rejectionReason:
        order?.payment?.rejectionReason || synced?.rejectionReason || '',
      needsPaymentUpload: true,
      canConfirmReceived: false,
      farmerStepLabel: 'Menunggu unggah ulang bukti transfer',
    };
  }

  const isBackendStillPending =
    backendPaymentStatus === 'UNPAID' ||
    backendPaymentStatus === PAYMENT_STATUS.PENDING ||
    (backendOrderStatus === 'PENDING' &&
      backendPaymentStatus !== PAYMENT_STATUS.APPROVED);

  if (isBackendStillPending) {
    const isUnpaid = backendPaymentStatus === 'UNPAID';
    return {
      tabBucket: 'PENDING',
      orderStatus: ORDER_STATUS.WAITING_PAYMENT_VERIFY,
      paymentStatus: isUnpaid ? 'UNPAID' : PAYMENT_STATUS.PENDING,
      orderBadge: {
        label: isUnpaid ? 'Menunggu Pembayaran' : 'Menunggu Verifikasi Admin',
        badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
      },
      paymentBadge: isUnpaid
        ? {
            label: 'Belum Upload Bukti',
            badgeClass: 'bg-[#F7F4EE] text-[#5A655D] border border-[#E6E1D6]',
          }
        : {
            label: 'Bukti Menunggu Verifikasi',
            badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
          },
      rejectionReason: '',
      needsPaymentUpload: isUnpaid,
      canConfirmReceived: false,
      farmerStepLabel: isUnpaid
        ? 'Belum diteruskan ke petani (menunggu pembayaran)'
        : 'Menunggu persetujuan pembayaran oleh Admin',
    };
  }

  const syncedStatus = synced?.orderStatus || '';
  const isCompleted =
    backendOrderStatus === 'COMPLETED' ||
    syncedStatus === ORDER_STATUS.COMPLETED ||
    locallyCompleted;

  if (isCompleted) {
    return {
      tabBucket: 'COMPLETED',
      orderStatus: ORDER_STATUS.COMPLETED,
      paymentStatus: PAYMENT_STATUS.APPROVED,
      orderBadge: {
        label: 'Selesai',
        badgeClass: 'bg-[#1E4D2B] text-white border border-[#1E4D2B]',
      },
      paymentBadge: {
        label: 'Pembayaran Terverifikasi',
        badgeClass: 'bg-[#EBF2EC] text-[#1E4D2B] border border-[#1E4D2B]/20',
      },
      rejectionReason: '',
      needsPaymentUpload: false,
      canConfirmReceived: false,
      farmerStepLabel: 'Pesanan selesai & diterima pembeli',
    };
  }

  if (syncedStatus === ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI) {
    return {
      tabBucket: 'CONFIRMED',
      orderStatus: ORDER_STATUS.MENUNGGU_KONFIRMASI_PEMBELI,
      paymentStatus: PAYMENT_STATUS.APPROVED,
      orderBadge: {
        label: 'Menunggu Konfirmasi Penerimaan',
        badgeClass:
          'bg-[#1E4D2B]/12 text-[#1E4D2B] border border-[#1E4D2B]/35',
      },
      paymentBadge: {
        label: 'Pembayaran Terverifikasi',
        badgeClass: 'bg-[#EBF2EC] text-[#1E4D2B] border border-[#1E4D2B]/20',
      },
      rejectionReason: '',
      needsPaymentUpload: false,
      canConfirmReceived: true,
      farmerStepLabel: 'Petani menandai panen telah diambil di kebun',
    };
  }

  if (syncedStatus === ORDER_STATUS.SIAP_DIAMBIL) {
    return {
      tabBucket: 'CONFIRMED',
      orderStatus: ORDER_STATUS.SIAP_DIAMBIL,
      paymentStatus: PAYMENT_STATUS.APPROVED,
      orderBadge: {
        label: 'Siap Diambil di Kebun',
        badgeClass: 'bg-[#EBF2EC] text-[#1E4D2B] border border-[#1E4D2B]/25',
      },
      paymentBadge: {
        label: 'Pembayaran Terverifikasi',
        badgeClass: 'bg-[#EBF2EC] text-[#1E4D2B] border border-[#1E4D2B]/20',
      },
      rejectionReason: '',
      needsPaymentUpload: false,
      canConfirmReceived: true,
      farmerStepLabel: 'Hasil panen sudah disiapkan petani di kebun',
    };
  }

  return {
    tabBucket: 'CONFIRMED',
    orderStatus: ORDER_STATUS.PERLU_DIPROSES,
    paymentStatus: PAYMENT_STATUS.APPROVED,
    orderBadge: {
      label: 'Perlu Diproses Petani',
      badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
    },
    paymentBadge: {
      label: 'Pembayaran Terverifikasi',
      badgeClass: 'bg-[#EBF2EC] text-[#1E4D2B] border border-[#1E4D2B]/20',
    },
    rejectionReason: '',
    needsPaymentUpload: false,
    canConfirmReceived: false,
    farmerStepLabel: 'Sedang menunggu petani menyiapkan panen di kebun',
  };
}

export function computeAdminRevenueSummary({ payouts = [] } = {}) {
  const safePayouts = Array.isArray(payouts) ? payouts : [];
  const allSynced = readSyncedOrdersMap();

  const realizedByOrderId = new Map();
  const potentialByOrderId = new Map();

  safePayouts.forEach((payout) => {
    const orderId = payout?.orderId ? String(payout.orderId) : '';
    if (!orderId) return;
    const synced = allSynced[orderId] || null;
    const fin = resolveOrderFinancials(payout, synced);
    realizedByOrderId.set(orderId, {
      orderId,
      createdAt:
        payout.transferredAt ||
        payout.createdAt ||
        synced?.completedAt ||
        synced?.createdAt ||
        new Date().toISOString(),
      status: 'COMPLETED',
      payoutStatus: payout.status || 'READY',
      method: fin.method,
      customerName: payout.customerName || synced?.recipientName || 'Pembeli',
      itemsSummary:
        payout.itemsSummary || synced?.productSummary || 'Komoditas TANAMIN',
      ...fin,
    });
  });

  Object.values(allSynced).forEach((entry) => {
    if (!entry || !entry.orderId) return;
    const orderId = String(entry.orderId);
    if (entry.paymentStatus !== PAYMENT_STATUS.APPROVED) return;
    const normalizedStatus = normalizeVerifiedOrderStatus(entry);
    if (!normalizedStatus) return;

    const fin = resolveOrderFinancials(entry, entry);
    const row = {
      orderId,
      createdAt:
        entry.completedAt ||
        entry.adminVerifiedAt ||
        entry.createdAt ||
        entry.updatedAt ||
        new Date().toISOString(),
      status:
        normalizedStatus === ORDER_STATUS.COMPLETED
          ? 'COMPLETED'
          : 'ESCROW_ACTIVE',
      payoutStatus:
        normalizedStatus === ORDER_STATUS.COMPLETED ? 'READY' : 'ESCROW',
      method: fin.method,
      customerName: entry.recipientName || 'Pembeli',
      itemsSummary:
        entry.productSummary || entry.productName || 'Komoditas TANAMIN',
      ...fin,
    };

    if (normalizedStatus === ORDER_STATUS.COMPLETED) {
      if (!realizedByOrderId.has(orderId)) {
        realizedByOrderId.set(orderId, row);
      }
    } else if (!realizedByOrderId.has(orderId)) {
      potentialByOrderId.set(orderId, row);
    }
  });

  const realizedRows = Array.from(realizedByOrderId.values());
  const potentialRows = Array.from(potentialByOrderId.values());

  const sumFields = (rows) =>
    rows.reduce(
      (acc, row) => ({
        totalAdminRevenue: acc.totalAdminRevenue + row.adminRevenue,
        totalServiceFee: acc.totalServiceFee + row.serviceFee,
        totalPlatformCommission:
          acc.totalPlatformCommission + row.platformCommission,
        totalGrandTotal: acc.totalGrandTotal + row.grandTotal,
        totalFarmerNetPayout: acc.totalFarmerNetPayout + row.farmerNetPayout,
      }),
      {
        totalAdminRevenue: 0,
        totalServiceFee: 0,
        totalPlatformCommission: 0,
        totalGrandTotal: 0,
        totalFarmerNetPayout: 0,
      },
    );

  const realizedTotals = sumFields(realizedRows);
  const potentialTotals = sumFields(potentialRows);

  const allRows = [...realizedRows, ...potentialRows].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
  );

  return {
    realized: {
      ...realizedTotals,
      count: realizedRows.length,
      rows: realizedRows,
    },
    potential: {
      ...potentialTotals,
      count: potentialRows.length,
      rows: potentialRows,
    },
    transactions: allRows,
  };
}
