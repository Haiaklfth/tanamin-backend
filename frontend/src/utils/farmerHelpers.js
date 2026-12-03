import {
  isProductOwnedByUser,
  registerFarmerProfileOwner,
  registerProductOwner,
} from './ownershipSync';
import { readJsonStorage, writeJsonStorage } from './productHelpers';

export const CROP_PROGRESS_STORAGE_KEY = 'tanamin_crop_progress';
export const CROP_PROGRESS_UPDATED_EVENT = 'tanamin-crop-progress-updated';
const REGISTER_FARM_CACHE_KEY = 'tanamin_register_farm_cache';

function getFarmerPendingKey(userId) {
  return `tanamin_farmer_pending_${userId || 'guest'}`;
}

function getFarmerProfileKey(userId) {
  return `tanamin_farmer_profile_${userId || 'guest'}`;
}

export function cacheRegisteredFarmerMeta(
  email,
  farmName,
  location,
  whatsapp = '',
) {
  if (!email) return;
  const normalized = email.trim().toLowerCase();
  const current = readJsonStorage(REGISTER_FARM_CACHE_KEY, {});
  writeJsonStorage(REGISTER_FARM_CACHE_KEY, {
    ...current,
    [normalized]: {
      farmName: farmName?.trim() || '',
      location: location?.trim() || '',
      whatsapp: whatsapp?.trim() || '',
    },
  });
}

export function loadFarmerProfile(user) {
  if (!user?.id) {
    return {
      name: '',
      email: '',
      whatsapp: '',
      farmName: '',
      location: '',
      bio: '',
      bankName: 'BCA',
      bankAccount: '',
      bankHolder: '',
      avatarDataUrl: '',
      farmerId: null,
      verified: false,
    };
  }

  const stored = readJsonStorage(getFarmerProfileKey(user.id), null);
  const regCache = readJsonStorage(REGISTER_FARM_CACHE_KEY, {});
  const cachedByEmail = user.email
    ? regCache[user.email.trim().toLowerCase()]
    : null;

  return {
    name: stored?.name || user.name || '',
    email: user.email || stored?.email || '',
    whatsapp: stored?.whatsapp || stored?.phone || cachedByEmail?.whatsapp || '',
    farmName: stored?.farmName || cachedByEmail?.farmName || '',
    location: stored?.location || cachedByEmail?.location || '',
    bio: stored?.bio || '',
    bankName: stored?.bankName || 'BCA',
    bankAccount: stored?.bankAccount || '',
    bankHolder: stored?.bankHolder || user.name || '',
    avatarDataUrl: stored?.avatarDataUrl || '',
    farmerId: stored?.farmerId || null,
    verified: Boolean(stored?.verified),
  };
}

export function saveFarmerProfile(userId, profileData) {
  if (!userId) return;
  writeJsonStorage(getFarmerProfileKey(userId), {
    ...profileData,
    updatedAt: new Date().toISOString(),
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('tanamin-farmer-profile-updated'));
  }
}

function inferFarmerCategory(name = '', description = '', explicitCategory = '') {
  if (['Sayuran', 'Buah', 'Beras & Palawija'].includes(explicitCategory)) {
    return explicitCategory;
  }

  const text = `${name} ${description}`.toLowerCase();
  if (
    ['mangga', 'pisang', 'jeruk', 'apel', 'melon', 'semangka', 'alpukat', 'pepaya', 'nanas', 'stroberi', 'buah'].some(
      (kw) => text.includes(kw),
    )
  ) {
    return 'Buah';
  }
  if (
    ['beras', 'padi', 'gabah', 'ketan', 'singkong', 'talas', 'ubi', 'jagung', 'kedelai', 'palawija', 'kentang'].some(
      (kw) => text.includes(kw),
    )
  ) {
    return 'Beras & Palawija';
  }
  return 'Sayuran';
}

function loadPendingFarmerProducts(userId) {
  const list = readJsonStorage(getFarmerPendingKey(userId), []);
  return Array.isArray(list) ? list : [];
}

export function addPendingFarmerProduct(userId, createdProduct, extraMeta = {}) {
  if (!userId || !createdProduct) return [];
  const current = loadPendingFarmerProducts(userId);
  const entry = {
    ...createdProduct,
    status: createdProduct.status || 'PENDING',
    category: inferFarmerCategory(
      createdProduct.name,
      createdProduct.description,
      extraMeta.category,
    ),
    localPhotoPreview: extraMeta.localPhotoPreview || '',
  };

  const next = [entry, ...current.filter((item) => item.id !== entry.id)];
  writeJsonStorage(getFarmerPendingKey(userId), next);

  if (createdProduct.farmerId) {
    const existingProfile = readJsonStorage(getFarmerProfileKey(userId), {});
    writeJsonStorage(getFarmerProfileKey(userId), {
      ...existingProfile,
      farmerId: createdProduct.farmerId,
      verified: true,
    });
    registerFarmerProfileOwner(createdProduct.farmerId, { id: userId }, {
      farmName: existingProfile?.farmName || '',
    });
  }

  return next;
}

export function mergeFarmerProducts(approvedProductsFromApi, user, profile) {
  if (!user?.id) {
    return {
      products: [],
      approvedCount: 0,
      pendingCount: 0,
      knownFarmerId: null,
    };
  }

  const approvedList = Array.isArray(approvedProductsFromApi)
    ? approvedProductsFromApi
    : [];
  const pendingList = loadPendingFarmerProducts(user.id);

  const approvedById = new Map(approvedList.map((item) => [item.id, item]));
  let knownFarmerId = profile?.farmerId || user.farmerProfile?.id || null;

  const stillPending = [];
  const metaById = new Map();

  pendingList.forEach((pendingItem) => {
    if (!knownFarmerId && pendingItem.farmerId) {
      knownFarmerId = pendingItem.farmerId;
    }
    metaById.set(pendingItem.id, {
      category: pendingItem.category,
      localPhotoPreview: pendingItem.localPhotoPreview,
    });

    const approvedMatch = approvedById.get(pendingItem.id);
    if (approvedMatch) {
      if (!knownFarmerId && approvedMatch.farmerId) {
        knownFarmerId = approvedMatch.farmerId;
      }
      registerProductOwner(approvedMatch.id, user, {
        farmerProfileId: approvedMatch.farmerId || knownFarmerId,
        farmName: profile?.farmName || '',
      });
    } else {
      stillPending.push({
        ...pendingItem,
        status: 'PENDING',
        category: inferFarmerCategory(
          pendingItem.name,
          pendingItem.description,
          pendingItem.category,
        ),
      });
    }
  });

  if (stillPending.length !== pendingList.length) {
    writeJsonStorage(getFarmerPendingKey(user.id), stillPending);
  }

  if (knownFarmerId && profile?.farmerId !== knownFarmerId) {
    const existingProfile = readJsonStorage(getFarmerProfileKey(user.id), {});
    writeJsonStorage(getFarmerProfileKey(user.id), {
      ...existingProfile,
      farmerId: knownFarmerId,
      verified: true,
    });
    registerFarmerProfileOwner(knownFarmerId, user, {
      farmName: profile?.farmName || existingProfile?.farmName || '',
    });
  }

  const effectiveProfile = {
    ...(profile || {}),
    farmerId: knownFarmerId || profile?.farmerId || null,
  };

  const ownedApproved = approvedList
    .filter((item) => isProductOwnedByUser(item, user, effectiveProfile))
    .map((item) => {
      const savedMeta = metaById.get(item.id);
      return {
        ...item,
        status: 'APPROVED',
        category: inferFarmerCategory(
          item.name,
          item.description,
          savedMeta?.category,
        ),
        localPhotoPreview: savedMeta?.localPhotoPreview || '',
      };
    });

  const merged = [...stillPending, ...ownedApproved].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
  );

  return {
    products: merged,
    approvedCount: ownedApproved.length,
    pendingCount: stillPending.length,
    knownFarmerId,
  };
}

export function loadCropProgressLogs(
  userId,
  allowedProductIds = null,
  { includeArchived = false } = {},
) {
  const all = readJsonStorage(CROP_PROGRESS_STORAGE_KEY, []);
  if (!Array.isArray(all)) return [];

  const activeLogs = includeArchived
    ? all
    : all.filter((entry) => entry && !entry.archived);

  if (!userId) return activeLogs;

  const userIdStr = String(userId);
  const allowedSet =
    allowedProductIds instanceof Set
      ? allowedProductIds
      : Array.isArray(allowedProductIds)
        ? new Set(allowedProductIds.map((id) => String(id)))
        : null;

  return activeLogs.filter((entry) => {
    if (allowedSet) {
      const matchesProduct =
        entry.productId && allowedSet.has(String(entry.productId));
      const matchesOwner =
        !entry.farmerUserId || String(entry.farmerUserId) === userIdStr;
      return Boolean(matchesProduct && matchesOwner);
    }
    return Boolean(
      entry.farmerUserId && String(entry.farmerUserId) === userIdStr,
    );
  });
}

export function saveCropProgressLog(entry) {
  const all = readJsonStorage(CROP_PROGRESS_STORAGE_KEY, []);
  const next = [entry, ...(Array.isArray(all) ? all : [])];
  writeJsonStorage(CROP_PROGRESS_STORAGE_KEY, next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CROP_PROGRESS_UPDATED_EVENT));
  }
  return next;
}
