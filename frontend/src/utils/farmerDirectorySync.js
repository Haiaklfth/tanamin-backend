import { REVIEWS_STORAGE_KEY, readJsonStorage } from './productHelpers';
import {
  FARMER_PROFILE_OWNERS_KEY,
  PRODUCT_OWNERS_KEY,
} from './ownershipSync';
import { getFarmLocation, getLinkedFarmerMeta } from './locationSync';
import { isValidPersistedImageUrl } from './mediaSync';
import {
  WA_TEMPLATE_TYPES,
  buildWhatsAppUrl,
  getFarmerPhone,
} from './whatsappSync';

const FARMER_PROFILE_PREFIX = 'tanamin_farmer_profile_';
const REGISTER_FARM_CACHE_KEY = 'tanamin_register_farm_cache';

function normalizeStr(val) {
  return typeof val === 'string' ? val.trim().toLowerCase() : '';
}

function readAllLocalFarmerProfiles() {
  const profiles = [];
  if (typeof localStorage === 'undefined') return profiles;

  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(FARMER_PROFILE_PREFIX)) continue;
      const userId = key.slice(FARMER_PROFILE_PREFIX.length);
      if (!userId || userId === 'guest') continue;

      const parsed = readJsonStorage(key, null);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        profiles.push({
          ...parsed,
          userId,
        });
      }
    }
  } catch {
  }

  return profiles;
}

function findMatchingLocalProfile(
  localProfiles,
  { ownerUserId, farmerProfileId, email, farmName, farmerName },
) {
  if (!Array.isArray(localProfiles) || localProfiles.length === 0) return null;

  if (ownerUserId) {
    const byUserId = localProfiles.find(
      (p) => String(p.userId) === String(ownerUserId),
    );
    if (byUserId) return byUserId;
  }

  if (farmerProfileId) {
    const byProfileId = localProfiles.find(
      (p) =>
        (p.farmerId && String(p.farmerId) === String(farmerProfileId)) ||
        String(p.userId) === String(farmerProfileId),
    );
    if (byProfileId) return byProfileId;
  }

  const emailNorm = normalizeStr(email);
  if (emailNorm) {
    const byEmail = localProfiles.find(
      (p) => normalizeStr(p.email) === emailNorm,
    );
    if (byEmail) return byEmail;
  }

  const farmNorm = normalizeStr(farmName);
  if (farmNorm) {
    const byFarm = localProfiles.find(
      (p) => normalizeStr(p.farmName) === farmNorm,
    );
    if (byFarm) return byFarm;
  }

  const nameNorm = normalizeStr(farmerName);
  if (nameNorm) {
    const byName = localProfiles.find((p) => normalizeStr(p.name) === nameNorm);
    if (byName) return byName;
  }

  return null;
}

function buildFarmerWhatsAppUrl(
  whatsapp,
  farmName,
  farmerName,
  buyerName = 'Pembeli',
) {
  return buildWhatsAppUrl({
    phone: whatsapp,
    type: WA_TEMPLATE_TYPES.FARMER_GENERAL,
    payload: {
      farmName,
      farmerName,
      buyerName,
    },
  });
}

export function buildFarmersDirectory(products = [], { buyerName = 'Pembeli' } = {}) {
  if (!Array.isArray(products) || products.length === 0) return [];

  const approvedProducts = products.filter(
    (p) => p && (!p.status || p.status === 'APPROVED'),
  );
  if (approvedProducts.length === 0) return [];

  const productOwners = readJsonStorage(PRODUCT_OWNERS_KEY, {});
  const profileOwners = readJsonStorage(FARMER_PROFILE_OWNERS_KEY, {});
  const regCache = readJsonStorage(REGISTER_FARM_CACHE_KEY, {});
  const localProfiles = readAllLocalFarmerProfiles();
  const rawReviews = readJsonStorage(REVIEWS_STORAGE_KEY, []);
  const allReviews = Array.isArray(rawReviews) ? rawReviews : [];

  const groupsByKey = new Map();

  approvedProducts.forEach((product) => {
    const prodIdStr = product.id ? String(product.id).trim() : '';
    const productOwner = prodIdStr ? productOwners[prodIdStr] || null : null;

    const rawFarmerProfileId =
      product.farmerId ||
      product.farmer?.id ||
      productOwner?.farmerProfileId ||
      null;
    const farmerProfileId = rawFarmerProfileId
      ? String(rawFarmerProfileId).trim()
      : null;

    const profileOwner = farmerProfileId
      ? profileOwners[farmerProfileId] || null
      : null;

    const linkedFarmer = getLinkedFarmerMeta({
      productId: product.id,
      productName: product.name,
      farmerProfileId,
    });

    const candidateUserId =
      product.farmer?.userId ||
      product.farmer?.user?.id ||
      productOwner?.ownerUserId ||
      profileOwner?.ownerUserId ||
      linkedFarmer?.farmerId ||
      null;

    const candidateEmail =
      product.farmer?.user?.email ||
      productOwner?.ownerEmail ||
      profileOwner?.ownerEmail ||
      linkedFarmer?.email ||
      '';

    const candidateFarmName =
      product.farmer?.farmName ||
      productOwner?.farmName ||
      profileOwner?.farmName ||
      linkedFarmer?.farmName ||
      '';

    const candidateFarmerName =
      product.farmer?.user?.name ||
      product.farmer?.farmerName ||
      productOwner?.ownerName ||
      profileOwner?.ownerName ||
      linkedFarmer?.farmerName ||
      '';

    const localProfile = findMatchingLocalProfile(localProfiles, {
      ownerUserId: candidateUserId,
      farmerProfileId,
      email: candidateEmail,
      farmName: candidateFarmName,
      farmerName: candidateFarmerName,
    });

    const ownerUserId = candidateUserId
      ? String(candidateUserId)
      : localProfile?.userId
        ? String(localProfile.userId)
        : null;

    const email =
      normalizeStr(candidateEmail) || normalizeStr(localProfile?.email) || '';
    const cachedReg = email ? regCache[email] || null : null;

    const farmLocation = getFarmLocation({
      farmerId: ownerUserId,
      farmerProfileId,
      productId: product.id,
      productName: product.name,
      email,
      farmName: localProfile?.farmName || candidateFarmName || cachedReg?.farmName,
      fallbackAddress:
        localProfile?.location ||
        product.farmer?.location ||
        linkedFarmer?.address ||
        cachedReg?.location ||
        '',
      fallbackFarmerName: localProfile?.name || candidateFarmerName,
    });

    const resolvedFarmerName =
      localProfile?.name?.trim() ||
      candidateFarmerName?.trim() ||
      farmLocation?.farmerName?.trim() ||
      '';

    const resolvedFarmName =
      localProfile?.farmName?.trim() ||
      candidateFarmName?.trim() ||
      farmLocation?.farmName?.trim() ||
      cachedReg?.farmName?.trim() ||
      '';

    const resolvedLocation =
      farmLocation?.address?.trim() ||
      localProfile?.location?.trim() ||
      product.farmer?.location?.trim() ||
      linkedFarmer?.address?.trim() ||
      cachedReg?.location?.trim() ||
      '';

    const resolvedWhatsapp = getFarmerPhone({
      farmerId: ownerUserId,
      farmerProfileId,
      productId: product.id,
      productName: product.name,
      farmName: resolvedFarmName,
      farmerName: resolvedFarmerName,
      farmerEmail: email,
      fallbackPhone:
        localProfile?.whatsapp ||
        localProfile?.phone ||
        farmLocation?.whatsapp ||
        linkedFarmer?.whatsapp ||
        product.farmer?.whatsapp ||
        '',
    });

    const resolvedBio =
      localProfile?.bio?.trim() || farmLocation?.pickupNotes?.trim() || '';

    const resolvedAvatar = isValidPersistedImageUrl(localProfile?.avatarDataUrl)
      ? localProfile.avatarDataUrl.trim()
      : '';

    const groupKey = farmerProfileId
      ? `profile_${farmerProfileId}`
      : ownerUserId
        ? `user_${ownerUserId}`
        : resolvedFarmName
          ? `farm_${normalizeStr(resolvedFarmName)}`
          : resolvedFarmerName
            ? `farmer_${normalizeStr(resolvedFarmerName)}`
            : `product_${prodIdStr}`;

    let group = groupsByKey.get(groupKey);
    if (!group) {
      const shortCode = (farmerProfileId || ownerUserId || prodIdStr || '')
        .slice(-4)
        .toUpperCase();
      const fallbackFarmTitle = resolvedFarmerName
        ? `Kebun ${resolvedFarmerName}`
        : shortCode
          ? `Kebun Mitra #${shortCode}`
          : 'Kebun Mitra TANAMIN';

      group = {
        key: groupKey,
        farmerId: farmerProfileId || ownerUserId || groupKey,
        farmerProfileId: farmerProfileId || null,
        ownerUserId,
        email,
        farmerName: resolvedFarmerName || 'Mitra Petani TANAMIN',
        farmName: resolvedFarmName || fallbackFarmTitle,
        location: resolvedLocation || 'Indonesia',
        bio: resolvedBio,
        whatsapp: resolvedWhatsapp,
        avatarDataUrl: resolvedAvatar,
        verified: true,
        farmLocation: farmLocation || {
          farmerId: ownerUserId,
          farmerProfileId,
          farmerName: resolvedFarmerName || 'Mitra Petani TANAMIN',
          farmName: resolvedFarmName || fallbackFarmTitle,
          address: resolvedLocation,
          latitude: null,
          longitude: null,
          hasCoordinates: false,
          mapsUrl: '',
          pickupNotes: resolvedBio,
          whatsapp: resolvedWhatsapp,
        },
        products: [],
      };
      groupsByKey.set(groupKey, group);
    } else {
      if (
        (!group.farmerName || group.farmerName === 'Mitra Petani TANAMIN') &&
        resolvedFarmerName
      ) {
        group.farmerName = resolvedFarmerName;
      }
      if (
        (!group.farmName || group.farmName.startsWith('Kebun Mitra')) &&
        resolvedFarmName
      ) {
        group.farmName = resolvedFarmName;
      }
      if (
        (!group.location || group.location === 'Indonesia') &&
        resolvedLocation
      ) {
        group.location = resolvedLocation;
      }
      if (!group.bio && resolvedBio) group.bio = resolvedBio;
      if (!group.whatsapp && resolvedWhatsapp) group.whatsapp = resolvedWhatsapp;
      if (!group.avatarDataUrl && resolvedAvatar) {
        group.avatarDataUrl = resolvedAvatar;
      }
      if (
        farmLocation &&
        (!group.farmLocation?.hasCoordinates && farmLocation.hasCoordinates)
      ) {
        group.farmLocation = farmLocation;
      }
    }

    group.products.push(product);
  });

  return Array.from(groupsByKey.values()).map((farmer) => {
    const productIds = new Set(
      farmer.products.map((p) => String(p.id).trim()).filter(Boolean),
    );
    const productNames = new Set(
      farmer.products.map((p) => normalizeStr(p.name)).filter(Boolean),
    );
    const farmNameNorm = normalizeStr(farmer.farmName);
    const farmerNameNorm = normalizeStr(farmer.farmerName);

    const seenReviewKeys = new Set();
    const matchedReviews = [];

    allReviews.forEach((review) => {
      if (!review || typeof review !== 'object') return;

      const byProductId =
        review.productId && productIds.has(String(review.productId).trim());

      const byItems =
        Array.isArray(review.items) &&
        review.items.some((item) => {
          if (item?.productId && productIds.has(String(item.productId).trim())) {
            return true;
          }
          const itemNameNorm = normalizeStr(item?.name);
          return Boolean(itemNameNorm && productNames.has(itemNameNorm));
        });

      const reviewFarmerNorm = normalizeStr(review.farmerName);
      const byFarmerName = Boolean(
        reviewFarmerNorm &&
          reviewFarmerNorm !== 'mitra petani tanamin' &&
          ((farmNameNorm && reviewFarmerNorm === farmNameNorm) ||
            (farmerNameNorm &&
              farmerNameNorm !== 'mitra petani tanamin' &&
              reviewFarmerNorm === farmerNameNorm)),
      );

      if (!byProductId && !byItems && !byFarmerName) return;

      const dedupKey = `${review.orderId || ''}_${review.createdAt || ''}_${review.comment || ''}`;
      if (seenReviewKeys.has(dedupKey)) return;
      seenReviewKeys.add(dedupKey);
      matchedReviews.push(review);
    });

    matchedReviews.sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime(),
    );

    const reviewCount = matchedReviews.length;
    const totalScore = matchedReviews.reduce(
      (sum, rev) => sum + Number(rev.farmerRating ?? rev.rating ?? 0),
      0,
    );
    const averageRating = reviewCount > 0 ? totalScore / reviewCount : 0;

    const sortedProducts = [...farmer.products].sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime(),
    );
    const preOrderProducts = sortedProducts.filter(
      (p) => p.type === 'PRE_ORDER',
    );
    const readyStockProducts = sortedProducts.filter(
      (p) => p.type === 'READY_STOCK',
    );

    const resolvedContactPhone = getFarmerPhone({
      farmerId: farmer.ownerUserId,
      farmerProfileId: farmer.farmerProfileId,
      productId: sortedProducts[0]?.id || null,
      productName: sortedProducts[0]?.name || '',
      farmName: farmer.farmName,
      farmerName: farmer.farmerName,
      farmerEmail: farmer.email,
      fallbackPhone: farmer.whatsapp,
    });

    return {
      ...farmer,
      whatsapp: resolvedContactPhone,
      products: sortedProducts,
      preOrderProducts,
      readyStockProducts,
      totalProductsCount: sortedProducts.length,
      reviewCount,
      averageRating,
      reviews: matchedReviews,
      whatsappUrl: buildFarmerWhatsAppUrl(
        resolvedContactPhone,
        farmer.farmName,
        farmer.farmerName,
        buyerName,
      ),
    };
  });
}
