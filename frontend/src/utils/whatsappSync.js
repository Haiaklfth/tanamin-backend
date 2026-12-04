import {
  FARMER_PROFILE_OWNERS_KEY,
  PRODUCT_OWNERS_KEY,
} from './ownershipSync';
import {
  SYNCED_ORDERS_KEY,
  getFarmLocation,
  getLinkedFarmerMeta,
} from './locationSync';
import { getCustomerProfileStorageKey } from './customerProfileSync';

export const FARMER_CONTACTS_STORAGE_KEY = 'tanamin_farmer_contacts';
export const WHATSAPP_CONTACTS_UPDATED_EVENT = 'tanamin-whatsapp-contacts-updated';

export const WA_TEMPLATE_TYPES = {
  PRODUCT_INQUIRY: 'PRODUCT_INQUIRY',
  FARMER_GENERAL: 'FARMER_GENERAL',
  ORDER_COORDINATION: 'ORDER_COORDINATION',
  DELIVERY_COORDINATION: 'DELIVERY_COORDINATION',
  FARMER_DELIVERY_UPDATE: 'FARMER_DELIVERY_UPDATE',
  FARMER_TO_CUSTOMER: 'FARMER_TO_CUSTOMER',
};

function readObjectJson(key) {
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

function writeObjectJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
  }
}

function normStr(val) {
  return typeof val === 'string' ? val.trim().toLowerCase() : '';
}

export function normalizeIndoPhone(rawPhone) {
  if (rawPhone === undefined || rawPhone === null) return '';
  const digits = String(rawPhone).replace(/\D/g, '');
  if (!digits) return '';

  let normalized = digits;
  if (digits.startsWith('08')) {
    normalized = `62${digits.slice(1)}`;
  } else if (digits.startsWith('0')) {
    normalized = `62${digits.slice(1)}`;
  } else if (digits.startsWith('8')) {
    normalized = `62${digits}`;
  }

  if (normalized.length < 10) return '';
  return normalized;
}

function formatShortOrderId(orderId) {
  if (!orderId) return '-';
  const str = String(orderId).trim().replace(/^#/, '');
  if (!str) return '-';
  return str.length > 8 ? str.slice(-6).toUpperCase() : str;
}

export function saveFarmerContact({
  farmerId = null,
  farmerProfileId = null,
  farmerName = '',
  farmName = '',
  email = '',
  phone = '',
} = {}) {
  const normalizedPhone = normalizeIndoPhone(phone);
  const emailLower = normStr(email);
  const farmLower = normStr(farmName);
  const idStr = farmerId ? String(farmerId).trim() : '';
  const profileIdStr = farmerProfileId ? String(farmerProfileId).trim() : '';

  const indexKeys = [];
  if (idStr) {
    indexKeys.push(idStr, `id_${idStr}`);
  }
  if (profileIdStr) {
    indexKeys.push(profileIdStr, `profile_${profileIdStr}`);
  }
  if (emailLower) {
    indexKeys.push(emailLower);
  }
  if (farmLower) {
    indexKeys.push(farmLower);
  }

  if (indexKeys.length === 0) return null;

  const registry = readObjectJson(FARMER_CONTACTS_STORAGE_KEY);
  let existing = {};
  for (const key of indexKeys) {
    if (registry[key]) {
      existing = registry[key];
      break;
    }
  }

  const record = {
    farmerId: idStr || existing.farmerId || null,
    farmerProfileId: profileIdStr || existing.farmerProfileId || null,
    farmerName: farmerName?.trim() || existing.farmerName || '',
    farmName: farmName?.trim() || existing.farmName || '',
    email: emailLower || existing.email || '',
    phone: normalizedPhone,
    updatedAt: new Date().toISOString(),
  };

  const allKeys = new Set(indexKeys);
  if (record.farmerId) {
    allKeys.add(String(record.farmerId));
    allKeys.add(`id_${record.farmerId}`);
  }
  if (record.farmerProfileId) {
    allKeys.add(String(record.farmerProfileId));
    allKeys.add(`profile_${record.farmerProfileId}`);
  }
  if (record.email) allKeys.add(record.email);
  if (record.farmName) allKeys.add(normStr(record.farmName));

  allKeys.forEach((key) => {
    registry[key] = record;
  });

  writeObjectJson(FARMER_CONTACTS_STORAGE_KEY, registry);

  if (record.farmerId) {
    const profileKey = `tanamin_farmer_profile_${record.farmerId}`;
    const existingProfile = readObjectJson(profileKey);
    writeObjectJson(profileKey, {
      ...existingProfile,
      ...(record.farmerName && !existingProfile.name
        ? { name: record.farmerName }
        : {}),
      ...(record.farmName && !existingProfile.farmName
        ? { farmName: record.farmName }
        : {}),
      ...(record.email && !existingProfile.email
        ? { email: record.email }
        : {}),
      ...(record.farmerProfileId && !existingProfile.farmerId
        ? { farmerId: record.farmerProfileId }
        : {}),
      phone: normalizedPhone,
      whatsapp: normalizedPhone,
      updatedAt: new Date().toISOString(),
    });
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WHATSAPP_CONTACTS_UPDATED_EVENT));
  }

  return record;
}

function readFarmerProfilePhoneByKey(id) {
  if (!id) return '';
  const profile = readObjectJson(`tanamin_farmer_profile_${String(id).trim()}`);
  return normalizeIndoPhone(profile?.phone || profile?.whatsapp);
}

function scanLocalFarmerProfilesForPhone({
  farmerId,
  farmerProfileId,
  farmerEmail,
  farmName,
}) {
  if (typeof localStorage === 'undefined') return '';
  const emailLower = normStr(farmerEmail);
  const farmLower = normStr(farmName);
  const idStr = farmerId ? String(farmerId).trim() : '';
  const profStr = farmerProfileId ? String(farmerProfileId).trim() : '';

  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('tanamin_farmer_profile_')) continue;
      const stored = readObjectJson(key);
      const keyUserId = key.slice('tanamin_farmer_profile_'.length);

      const matches =
        (idStr && (keyUserId === idStr || String(stored.farmerId || '') === idStr)) ||
        (profStr &&
          (String(stored.farmerId || '') === profStr || keyUserId === profStr)) ||
        (emailLower && normStr(stored.email) === emailLower) ||
        (farmLower && normStr(stored.farmName) === farmLower);

      if (matches) {
        const phone = normalizeIndoPhone(stored.phone || stored.whatsapp);
        if (phone) return phone;
      }
    }
  } catch {
  }

  return '';
}

export function getFarmerPhone({
  farmerId = null,
  farmerProfileId = null,
  productId = null,
  productName = '',
  farmName = '',
  farmerName = '',
  farmerEmail = '',
  fallbackPhone = '',
} = {}) {
  const fromFallback = normalizeIndoPhone(fallbackPhone);
  if (fromFallback) return fromFallback;

  const productOwners = productId ? readObjectJson(PRODUCT_OWNERS_KEY) : {};
  const prodOwner = productId
    ? productOwners[String(productId).trim()] || null
    : null;

  const resolvedProfileId =
    farmerProfileId ||
    prodOwner?.farmerProfileId ||
    farmerId ||
    null;

  const profileOwners = resolvedProfileId
    ? readObjectJson(FARMER_PROFILE_OWNERS_KEY)
    : {};
  const profOwner = resolvedProfileId
    ? profileOwners[String(resolvedProfileId).trim()] || null
    : null;

  const linkedMeta = getLinkedFarmerMeta({
    productId,
    productName,
    farmerProfileId: resolvedProfileId,
  });

  const candidateUserIds = [
    farmerId,
    prodOwner?.ownerUserId,
    profOwner?.ownerUserId,
    linkedMeta?.farmerId,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim());

  const resolvedEmail =
    normStr(farmerEmail) ||
    normStr(prodOwner?.ownerEmail) ||
    normStr(profOwner?.ownerEmail) ||
    normStr(linkedMeta?.email);

  const resolvedFarmName =
    normStr(farmName) ||
    normStr(prodOwner?.farmName) ||
    normStr(profOwner?.farmName) ||
    normStr(linkedMeta?.farmName);

  for (const uid of candidateUserIds) {
    const directProfilePhone = readFarmerProfilePhoneByKey(uid);
    if (directProfilePhone) return directProfilePhone;
  }

  const scannedProfilePhone = scanLocalFarmerProfilesForPhone({
    farmerId: candidateUserIds[0] || farmerId,
    farmerProfileId: resolvedProfileId,
    farmerEmail: resolvedEmail,
    farmName: resolvedFarmName,
  });
  if (scannedProfilePhone) return scannedProfilePhone;

  const contacts = readObjectJson(FARMER_CONTACTS_STORAGE_KEY);
  const contactLookupKeys = [
    ...candidateUserIds.flatMap((uid) => [uid, `id_${uid}`]),
    ...(resolvedProfileId
      ? [
          String(resolvedProfileId).trim(),
          `profile_${String(resolvedProfileId).trim()}`,
        ]
      : []),
    ...(resolvedEmail ? [resolvedEmail] : []),
    ...(resolvedFarmName ? [resolvedFarmName] : []),
  ];

  for (const key of contactLookupKeys) {
    const entry = contacts[key];
    const phone = normalizeIndoPhone(entry?.phone || entry?.whatsapp);
    if (phone) return phone;
  }

  const fromLinked = normalizeIndoPhone(linkedMeta?.whatsapp || linkedMeta?.phone);
  if (fromLinked) return fromLinked;

  const locationData = getFarmLocation({
    farmerId: candidateUserIds[0] || farmerId,
    farmerProfileId: resolvedProfileId,
    productId,
    productName,
    email: resolvedEmail,
    farmName: farmName || prodOwner?.farmName || profOwner?.farmName || '',
    fallbackFarmerName: farmerName,
  });

  const fromLocation = normalizeIndoPhone(
    locationData?.whatsapp || locationData?.phone,
  );
  if (fromLocation) return fromLocation;

  return '';
}

export function getCustomerPhone({
  customerId = null,
  order = null,
  fallbackPhone = '',
} = {}) {
  const candidates = [
    fallbackPhone,
    order?.customerPhone,
    order?.whatsapp,
    order?.phone,
    order?.customer?.phone,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeIndoPhone(candidate);
    if (normalized) return normalized;
  }

  const orderId = order?.orderId || order?.id;
  if (orderId) {
    const syncedOrders = readObjectJson(SYNCED_ORDERS_KEY);
    const synced = syncedOrders[String(orderId)];
    const fromSynced = normalizeIndoPhone(
      synced?.whatsapp || synced?.customerPhone || synced?.phone,
    );
    if (fromSynced) return fromSynced;

    if (!customerId && synced?.customerId) {
      customerId = synced.customerId;
    }
  }

  const resolvedCustomerId = customerId || order?.customerId || order?.customer?.id;
  const profileKey = getCustomerProfileStorageKey(resolvedCustomerId);
  if (profileKey) {
    const profile = readObjectJson(profileKey);
    const fromProfile = normalizeIndoPhone(profile?.phone || profile?.whatsapp);
    if (fromProfile) return fromProfile;
  }

  return '';
}

export function buildWhatsAppUrl({ phone, type, payload = {} } = {}) {
  const normalizedPhone = normalizeIndoPhone(phone);
  if (!normalizedPhone) return '';

  const farmName = payload.farmName?.trim() || '';
  const farmerName = payload.farmerName?.trim() || '';
  const farmerTarget = farmName || farmerName || 'Mitra Petani TANAMIN';
  const buyerName = payload.buyerName?.trim() || 'Pembeli';
  const productName = payload.productName?.trim() || 'komoditas pertanian';
  const productTypeLabel =
    payload.productType === 'PRE_ORDER' ? 'Titip Tanam' : 'Ready Stock';
  const shortOrderId = formatShortOrderId(payload.orderId);
  const qty = Number(payload.quantity || 1);
  const unit = payload.unit || (payload.productType === 'PRE_ORDER' ? 'slot' : 'kg');

  let message = '';

  switch (type) {
    case WA_TEMPLATE_TYPES.PRODUCT_INQUIRY:
      message = `Halo ${farmerTarget}, saya ${buyerName} dari aplikasi TANAMIN. Saya tertarik dengan komoditas *${productName}* (${productTypeLabel}). Apakah stok/slotnya masih tersedia dan kapan jadwal ambil panen di kebun?`;
      break;

    case WA_TEMPLATE_TYPES.FARMER_GENERAL:
      message = `Halo ${farmerTarget}, saya ${buyerName} dari aplikasi TANAMIN. Saya ingin bertanya mengenai hasil tani dan lokasi kebun Anda.`;
      break;

    case WA_TEMPLATE_TYPES.ORDER_COORDINATION:
      message = `Halo ${farmerTarget}, saya ${buyerName} dengan Kode Pesanan *#${shortOrderId}* (*${productName} × ${qty} ${unit}*) di TANAMIN. Saya ingin mengoordinasikan jadwal pengambilan hasil panen langsung di kebun.`;
      break;

    case WA_TEMPLATE_TYPES.DELIVERY_COORDINATION:
      message = `Halo ${farmerTarget}, saya ${buyerName} terkait pesanan *#${shortOrderId}* (*${productName} Ã— ${qty} ${unit}*) di TANAMIN. Saya memilih metode antar ke alamat. Mohon koordinasikan pengiriman dan ongkos kirim melalui WhatsApp. Jika memungkinkan, mohon kirim live location kurir saat perjalanan.`;
      break;

    case WA_TEMPLATE_TYPES.FARMER_DELIVERY_UPDATE: {
      const senderName = farmerName || 'Mitra Petani';
      const senderFarm = farmName || 'Kebun Mitra TANAMIN';
      message = `Halo Kak ${buyerName}, saya ${senderName} dari *${senderFarm}* (Mitra TANAMIN). Saya menghubungi terkait pesanan antar *#${shortOrderId}* (*${productName} Ã— ${qty} ${unit}*). Mari koordinasikan kurir, estimasi tiba, dan titik live location melalui WhatsApp.`;
      break;
    }

    case WA_TEMPLATE_TYPES.FARMER_TO_CUSTOMER: {
      const senderName = farmerName || 'Mitra Petani';
      const senderFarm = farmName || 'Kebun Mitra TANAMIN';
      message = `Halo Kak ${buyerName}, saya ${senderName} dari *${senderFarm}* (Mitra TANAMIN). Menginfokan terkait pesanan *#${shortOrderId}* (*${productName} × ${qty} ${unit}*) sudah siap untuk koordinasi pengambilan di kebun.`;
      break;
    }

    default:
      message = `Halo ${farmerTarget}, saya ${buyerName} dari aplikasi TANAMIN.`;
      break;
  }

  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}
