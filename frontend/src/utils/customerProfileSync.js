export const CUSTOMER_PROFILE_KEY_PREFIX = 'tanamin_customer_profile_';
export const CUSTOMER_PROFILE_UPDATED_EVENT = 'tanamin_profile_updated';

export function getCustomerProfileStorageKey(userId) {
  if (userId === undefined || userId === null || String(userId).trim() === '') {
    return null;
  }
  return `${CUSTOMER_PROFILE_KEY_PREFIX}${String(userId).trim()}`;
}

function isSafeAvatarUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:')) return false;
  return true;
}

function normalizeMapLocation(value, fallbackAddress = '') {
  const source = value && typeof value === 'object' && !Array.isArray(value)
    ? value
    : {};

  return {
    address:
      typeof source.address === 'string'
        ? source.address.trim()
        : typeof fallbackAddress === 'string'
          ? fallbackAddress.trim()
          : '',
    latitude: source.latitude === undefined || source.latitude === null
      ? ''
      : String(source.latitude),
    longitude: source.longitude === undefined || source.longitude === null
      ? ''
      : String(source.longitude),
    mapsUrl: typeof source.mapsUrl === 'string' && source.mapsUrl.trim()
      ? source.mapsUrl.trim()
      : source.latitude && source.longitude
        ? `https://www.google.com/maps?q=${source.latitude},${source.longitude}`
        : '',
    landmark: typeof source.landmark === 'string' && source.landmark.trim()
      ? source.landmark.trim()
      : typeof source.pickupNotes === 'string'
        ? source.pickupNotes.trim()
        : '',
    pickupNotes:
      typeof source.pickupNotes === 'string' ? source.pickupNotes.trim() : '',
  };
}

export function getCustomerProfile(userOrId) {
  const user = userOrId && typeof userOrId === 'object'
    ? userOrId
    : { id: userOrId };
  const fallback = {
    fullName: user?.name?.trim() || '',
    name: user?.name?.trim() || '',
    email: user?.email?.trim() || '',
    phone: '',
    mapLocation: normalizeMapLocation(null),
    address: '',
    latitude: '',
    longitude: '',
    mapsUrl: '',
    landmark: '',
    city: '',
    defaultNotes: '',
    defaultNote: '',
    avatarDataUrl: '',
    updatedAt: null,
  };

  const storageKey = getCustomerProfileStorageKey(user?.id);
  if (!storageKey) {
    return fallback;
  }

  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return fallback;
    }

    const legacyNotes =
      typeof parsed.defaultNotes === 'string'
        ? parsed.defaultNotes.trim()
        : typeof parsed.deliveryNotes === 'string'
          ? parsed.deliveryNotes.trim()
          : '';

    return {
      fullName:
        typeof parsed.fullName === 'string' && parsed.fullName.trim()
          ? parsed.fullName.trim()
          : typeof parsed.name === 'string' && parsed.name.trim()
            ? parsed.name.trim()
          : fallback.fullName,
      name:
        typeof parsed.fullName === 'string' && parsed.fullName.trim()
          ? parsed.fullName.trim()
          : typeof parsed.name === 'string' && parsed.name.trim()
            ? parsed.name.trim()
            : fallback.name,
      email: fallback.email,
      phone: typeof parsed.phone === 'string' ? parsed.phone.trim() : '',
      mapLocation: normalizeMapLocation({
        ...(parsed.mapLocation || {}),
        address: parsed.mapLocation?.address || parsed.address || '',
        latitude: parsed.mapLocation?.latitude ?? parsed.latitude ?? '',
        longitude: parsed.mapLocation?.longitude ?? parsed.longitude ?? '',
        mapsUrl: parsed.mapLocation?.mapsUrl || parsed.mapsUrl || '',
        landmark: parsed.mapLocation?.landmark || parsed.landmark || '',
      }, parsed.address),
      address: parsed.mapLocation?.address || parsed.address || '',
      latitude: String(parsed.mapLocation?.latitude ?? parsed.latitude ?? ''),
      longitude: String(parsed.mapLocation?.longitude ?? parsed.longitude ?? ''),
      mapsUrl: parsed.mapLocation?.mapsUrl || parsed.mapsUrl || '',
      landmark: parsed.mapLocation?.landmark || parsed.landmark || '',
      city: typeof parsed.city === 'string' ? parsed.city.trim() : '',
      defaultNotes: legacyNotes,
      defaultNote: legacyNotes,
      avatarDataUrl: isSafeAvatarUrl(parsed.avatarDataUrl)
        ? parsed.avatarDataUrl.trim()
        : '',
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return fallback;
  }
}

export function saveCustomerProfile(userId, data = {}) {
  const storageKey = getCustomerProfileStorageKey(userId);
  if (!storageKey) return null;

  let existing = {};
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        existing = parsed;
      }
    }
  } catch {
    existing = {};
  }

  const nextAvatarRaw =
    data.avatarDataUrl !== undefined
      ? data.avatarDataUrl
      : existing.avatarDataUrl;

  const record = {
    fullName:
      data.fullName !== undefined
        ? String(data.fullName || '').trim()
        : String(existing.fullName || '').trim(),
    phone:
      data.phone !== undefined
        ? String(data.phone || '').trim()
        : String(existing.phone || '').trim(),
    mapLocation:
      data.mapLocation !== undefined
        ? normalizeMapLocation(data.mapLocation)
        : normalizeMapLocation(existing.mapLocation, existing.address),
    city:
      data.city !== undefined
        ? String(data.city || '').trim()
        : String(existing.city || '').trim(),
    defaultNotes:
      data.defaultNotes !== undefined
        ? String(data.defaultNotes || '').trim()
        : String(existing.defaultNotes || existing.deliveryNotes || '').trim(),
    avatarDataUrl: isSafeAvatarUrl(nextAvatarRaw) ? nextAvatarRaw.trim() : '',
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(storageKey, JSON.stringify(record));
  } catch {
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CUSTOMER_PROFILE_UPDATED_EVENT));
  }

  return record;
}
