export const PRODUCT_OWNERS_KEY = 'tanamin_product_owners';
export const FARMER_PROFILE_OWNERS_KEY = 'tanamin_farmer_profile_owners';
export const OWNERSHIP_UPDATED_EVENT = 'tanamin-ownership-updated';

function readRegistry(key) {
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

function writeRegistry(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OWNERSHIP_UPDATED_EVENT));
  }
}

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function normalizeText(text) {
  return typeof text === 'string' ? text.trim().toLowerCase() : '';
}

function readLocalFarmerProfileForUser(userId) {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(`tanamin_farmer_profile_${userId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function registerFarmerProfileOwner(
  farmerProfileId,
  user,
  extra = {},
) {
  if (!farmerProfileId) return null;
  const profileKey = String(farmerProfileId).trim();
  if (!profileKey) return null;

  const ownerUserId = user?.id || extra.ownerUserId || null;
  const ownerEmail = normalizeEmail(user?.email || extra.ownerEmail);
  const ownerName = user?.name || extra.ownerName || '';
  const farmName = extra.farmName || user?.farmerProfile?.farmName || '';

  if (!ownerUserId && !ownerEmail) return null;

  const registry = readRegistry(FARMER_PROFILE_OWNERS_KEY);
  const existing = registry[profileKey] || {};
  const record = {
    farmerProfileId: profileKey,
    ownerUserId: ownerUserId ? String(ownerUserId) : existing.ownerUserId || null,
    ownerEmail: ownerEmail || existing.ownerEmail || '',
    ownerName: ownerName || existing.ownerName || '',
    farmName: farmName || existing.farmName || '',
    updatedAt: new Date().toISOString(),
  };

  registry[profileKey] = record;
  writeRegistry(FARMER_PROFILE_OWNERS_KEY, registry);
  return record;
}

export function registerProductOwner(productId, user, extra = {}) {
  if (!productId || !user) return null;
  const prodKey = String(productId).trim();
  if (!prodKey) return null;

  const localProfile = readLocalFarmerProfileForUser(user.id);
  const ownerUserId = user.id ? String(user.id) : null;
  const ownerEmail = normalizeEmail(user.email);
  const ownerName = user.name || localProfile?.name || '';
  const farmName =
    extra.farmName ||
    user.farmerProfile?.farmName ||
    localProfile?.farmName ||
    '';
  const farmerProfileId =
    extra.farmerProfileId ||
    user.farmerProfile?.id ||
    localProfile?.farmerId ||
    null;

  const registry = readRegistry(PRODUCT_OWNERS_KEY);
  const record = {
    ownerUserId,
    ownerEmail,
    ownerName,
    farmName,
    farmerProfileId: farmerProfileId ? String(farmerProfileId) : null,
    updatedAt: new Date().toISOString(),
  };

  registry[prodKey] = record;
  writeRegistry(PRODUCT_OWNERS_KEY, registry);

  if (farmerProfileId) {
    registerFarmerProfileOwner(farmerProfileId, user, {
      farmName,
      ownerName,
    });
  }

  return record;
}

export function getProductOwnerRecord(productId) {
  if (!productId) return null;
  const registry = readRegistry(PRODUCT_OWNERS_KEY);
  return registry[String(productId).trim()] || null;
}

export function syncProductOwnersFromAdminStock(stockProducts = []) {
  if (!Array.isArray(stockProducts) || stockProducts.length === 0) return;

  const productOwners = readRegistry(PRODUCT_OWNERS_KEY);
  const profileOwners = readRegistry(FARMER_PROFILE_OWNERS_KEY);
  let productChanged = false;
  let profileChanged = false;

  stockProducts.forEach((product) => {
    const farmer = product?.farmer;
    const farmerProfileId = farmer?.id || product?.farmerId;
    const ownerUser = farmer?.user;
    const existingProfileOwner = farmerProfileId
      ? profileOwners[String(farmerProfileId)]
      : null;

    const ownerUserId =
      ownerUser?.id || farmer?.userId || existingProfileOwner?.ownerUserId || null;
    const ownerEmail = normalizeEmail(
      ownerUser?.email || existingProfileOwner?.ownerEmail || '',
    );
    const ownerName =
      ownerUser?.name || existingProfileOwner?.ownerName || '';
    const farmName =
      farmer?.farmName || existingProfileOwner?.farmName || '';

    if (farmerProfileId && (ownerUserId || ownerEmail)) {
      profileOwners[String(farmerProfileId)] = {
        farmerProfileId: String(farmerProfileId),
        ownerUserId: ownerUserId ? String(ownerUserId) : null,
        ownerEmail,
        ownerName,
        farmName,
        updatedAt: new Date().toISOString(),
      };
      profileChanged = true;
    }

    if (product?.id && (ownerUserId || ownerEmail)) {
      productOwners[String(product.id)] = {
        ownerUserId: ownerUserId ? String(ownerUserId) : null,
        ownerEmail,
        ownerName,
        farmName,
        farmerProfileId: farmerProfileId ? String(farmerProfileId) : null,
        updatedAt: new Date().toISOString(),
      };
      productChanged = true;
    }
  });

  if (profileChanged) {
    writeRegistry(FARMER_PROFILE_OWNERS_KEY, profileOwners);
  }
  if (productChanged) {
    writeRegistry(PRODUCT_OWNERS_KEY, productOwners);
  }
}

export function isProductOwnedByUser(product, user, farmerProfile = null) {
  if (!product || !user?.id) return false;

  const userIdStr = String(user.id);
  const userEmailNorm = normalizeEmail(user.email);
  const productIdStr = product.id ? String(product.id).trim() : '';

  if (productIdStr) {
    const productOwners = readRegistry(PRODUCT_OWNERS_KEY);
    const ownerRecord = productOwners[productIdStr];
    if (ownerRecord) {
      if (ownerRecord.ownerUserId && String(ownerRecord.ownerUserId) === userIdStr) {
        return true;
      }
      if (
        ownerRecord.ownerEmail &&
        userEmailNorm &&
        normalizeEmail(ownerRecord.ownerEmail) === userEmailNorm
      ) {
        return true;
      }
      return false;
    }
  }

  const productFarmerProfileId =
    product.farmerId || product.farmer?.id || null;
  if (productFarmerProfileId) {
    const profileOwners = readRegistry(FARMER_PROFILE_OWNERS_KEY);
    const profileOwner = profileOwners[String(productFarmerProfileId).trim()];
    if (profileOwner) {
      if (
        profileOwner.ownerUserId &&
        String(profileOwner.ownerUserId) === userIdStr
      ) {
        return true;
      }
      if (
        profileOwner.ownerEmail &&
        userEmailNorm &&
        normalizeEmail(profileOwner.ownerEmail) === userEmailNorm
      ) {
        return true;
      }
      return false;
    }
  }

  if (product.farmer?.userId && String(product.farmer.userId) === userIdStr) {
    return true;
  }
  if (product.farmer?.user?.id && String(product.farmer.user.id) === userIdStr) {
    return true;
  }
  if (
    product.farmer?.user?.email &&
    userEmailNorm &&
    normalizeEmail(product.farmer.user.email) === userEmailNorm
  ) {
    return true;
  }
  if (product.userId && String(product.userId) === userIdStr) {
    return true;
  }

  const localProfile = farmerProfile || readLocalFarmerProfileForUser(user.id);
  const userFarmerProfileId =
    user.farmerProfile?.id || localProfile?.farmerId || null;

  if (
    userFarmerProfileId &&
    productFarmerProfileId &&
    String(productFarmerProfileId) === String(userFarmerProfileId)
  ) {
    return true;
  }

  const productFarmName = normalizeText(product.farmer?.farmName);
  const userFarmName = normalizeText(
    user.farmerProfile?.farmName || localProfile?.farmName,
  );
  if (productFarmName && userFarmName && productFarmName === userFarmName) {
    return true;
  }

  return false;
}

export function isOrderOwnedByFarmer(order, user, farmerProfile = null) {
  if (!order || !user?.id) return false;

  const userIdStr = String(user.id);
  const userEmailNorm = normalizeEmail(user.email);

  if (order.farmerId && String(order.farmerId) === userIdStr) {
    return true;
  }
  if (
    order.farmerEmail &&
    userEmailNorm &&
    normalizeEmail(order.farmerEmail) === userEmailNorm
  ) {
    return true;
  }
  if (
    order.pickupLocation?.farmerId &&
    String(order.pickupLocation.farmerId) === userIdStr
  ) {
    return true;
  }
  if (
    order.pickupLocation?.email &&
    userEmailNorm &&
    normalizeEmail(order.pickupLocation.email) === userEmailNorm
  ) {
    return true;
  }

  if (Array.isArray(order.items) && order.items.length > 0) {
    return order.items.some((item) =>
      isProductOwnedByUser(item.product || item, user, farmerProfile),
    );
  }

  if (order.productId || order.farmerProfileId || order.pickupLocation?.farmerProfileId) {
    return isProductOwnedByUser(
      {
        id: order.productId,
        farmerId:
          order.farmerProfileId || order.pickupLocation?.farmerProfileId || null,
        farmer: {
          farmName: order.pickupLocation?.farmName || '',
        },
      },
      user,
      farmerProfile,
    );
  }

  return false;
}
