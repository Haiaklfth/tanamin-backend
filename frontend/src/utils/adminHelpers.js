import { readJsonStorage, writeJsonStorage } from './productHelpers';

const ADMIN_APPROVAL_HISTORY_KEY = 'tanamin_approval_history';
export const ADMIN_PAYOUTS_KEY = 'tanamin_admin_payouts';
const ADMIN_PAYMENT_HISTORY_KEY = 'tanamin_payment_verify_history';

export function formatTodayLongId(date = new Date()) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeId(dateString) {
  if (!dateString) return '-';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDateShortId(dateString) {
  if (!dateString) return '-';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatOrderCode(id) {
  if (!id) return '-';
  const str = String(id).trim();
  if (str.startsWith('#')) return str;
  const suffix = str.length > 8 ? str.slice(-6).toUpperCase() : str.toUpperCase();
  return `#TNM-${suffix}`;
}

export function loadApprovalHistory() {
  const list = readJsonStorage(ADMIN_APPROVAL_HISTORY_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function appendApprovalHistory(entry) {
  const current = loadApprovalHistory();
  const next = [
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    },
    ...current,
  ].slice(0, 50);
  writeJsonStorage(ADMIN_APPROVAL_HISTORY_KEY, next);
  return next;
}

export function loadPaymentVerifyHistory() {
  const list = readJsonStorage(ADMIN_PAYMENT_HISTORY_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function appendPaymentVerifyHistory(entry) {
  const current = loadPaymentVerifyHistory();
  const next = [
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    },
    ...current,
  ].slice(0, 50);
  writeJsonStorage(ADMIN_PAYMENT_HISTORY_KEY, next);
  return next;
}

export function loadAdminPayouts() {
  const list = readJsonStorage(ADMIN_PAYOUTS_KEY, []);
  return Array.isArray(list) ? list : [];
}

function saveAdminPayouts(list) {
  writeJsonStorage(ADMIN_PAYOUTS_KEY, Array.isArray(list) ? list : []);
}

export function scanLocalFarmerBankProfiles() {
  const profiles = [];
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key || !key.startsWith('tanamin_farmer_profile_')) continue;
      const parsed = readJsonStorage(key, null);
      if (parsed && typeof parsed === 'object') {
        profiles.push({
          storageKey: key,
          ...parsed,
        });
      }
    }
  } catch {
  }
  return profiles;
}

export function resolveFarmerBankInfo(payoutItem, localProfiles = []) {
  const profiles =
    localProfiles.length > 0 ? localProfiles : scanLocalFarmerBankProfiles();

  const normalizedFarm = payoutItem?.farmName?.trim().toLowerCase() || '';
  const normalizedName = payoutItem?.farmerName?.trim().toLowerCase() || '';
  const normalizedEmail = payoutItem?.farmerEmail?.trim().toLowerCase() || '';

  const matched = profiles.find((profile) => {
    if (
      payoutItem?.farmerUserId &&
      profile.storageKey === `tanamin_farmer_profile_${payoutItem.farmerUserId}`
    ) {
      return true;
    }
    if (payoutItem?.farmerId && profile.farmerId === payoutItem.farmerId) {
      return true;
    }
    if (normalizedEmail && profile.email?.trim().toLowerCase() === normalizedEmail) {
      return true;
    }
    if (normalizedFarm && profile.farmName?.trim().toLowerCase() === normalizedFarm) {
      return true;
    }
    if (normalizedName && profile.name?.trim().toLowerCase() === normalizedName) {
      return true;
    }
    return false;
  });

  return {
    bankName: payoutItem?.bankName || matched?.bankName || '',
    bankAccount: payoutItem?.bankAccount || matched?.bankAccount || '',
    bankHolder:
      payoutItem?.bankHolder ||
      matched?.bankHolder ||
      matched?.name ||
      payoutItem?.farmerName ||
      '',
    farmName: payoutItem?.farmName || matched?.farmName || '',
    farmerName: payoutItem?.farmerName || matched?.name || '',
    matchedFromProfile: Boolean(matched && matched.bankAccount),
  };
}

export function enqueuePayoutFromCompletedOrder(orderInfo = {}) {
  const orderId = orderInfo?.orderId ? String(orderInfo.orderId) : '';
  if (!orderId) return loadAdminPayouts();

  const current = loadAdminPayouts();
  const alreadyExists = current.some(
    (item) =>
      String(item.orderId) === orderId ||
      (orderInfo.paymentId && item.paymentId === orderInfo.paymentId),
  );
  if (alreadyExists) return current;

  const localProfiles = scanLocalFarmerBankProfiles();
  const bankInfo = resolveFarmerBankInfo(orderInfo, localProfiles);

  const entry = {
    id: `payout-${orderId}`,
    paymentId: orderInfo.paymentId || `pay-${orderId}`,
    orderId,
    customerName: orderInfo.customerName || 'Pembeli TANAMIN',
    itemsSummary: orderInfo.itemsSummary || 'Pesanan Hasil Tani',
    amount: Number(orderInfo.farmerNetPayout ?? orderInfo.amount ?? 0),
    grossAmount: Number(orderInfo.grossAmount ?? orderInfo.amount ?? 0),
    subtotal: Number(orderInfo.subtotal ?? 0),
    serviceFee: Number(orderInfo.serviceFee ?? 0),
    shippingFee: Number(orderInfo.shippingFee ?? 0),
    distanceKm: orderInfo.distanceKm ?? null,
    platformCommission: Number(orderInfo.platformCommission ?? 0),
    farmerNetPayout: Number(orderInfo.farmerNetPayout ?? orderInfo.amount ?? 0),
    adminRevenue: Number(orderInfo.adminRevenue ?? 0),
    deliveryMethod: orderInfo.deliveryMethod === 'DELIVERY' ? 'DELIVERY' : 'PICKUP',
    farmerId: orderInfo.farmerId || null,
    farmerUserId: orderInfo.farmerUserId || null,
    farmerName: bankInfo.farmerName || orderInfo.farmerName || 'Mitra Petani',
    farmerEmail: orderInfo.farmerEmail || '',
    farmName: bankInfo.farmName || orderInfo.farmName || 'Kebun Mitra TANAMIN',
    bankName: bankInfo.bankName,
    bankAccount: bankInfo.bankAccount,
    bankHolder: bankInfo.bankHolder,
    status: 'READY',
    createdAt: new Date().toISOString(),
    transferredAt: null,
    transferProofPreview: '',
    transferNote: '',
  };

  const next = [entry, ...current];
  saveAdminPayouts(next);
  return next;
}

export function markPayoutTransferred(payoutId, transferDetails = {}) {
  const current = loadAdminPayouts();
  const next = current.map((item) => {
    if (item.id !== payoutId) return item;
    return {
      ...item,
      bankName: transferDetails.bankName || item.bankName || '',
      bankAccount: transferDetails.bankAccount || item.bankAccount || '',
      bankHolder: transferDetails.bankHolder || item.bankHolder || '',
      transferProofPreview: transferDetails.transferProofPreview || '',
      transferNote: transferDetails.transferNote || '',
      status: 'TRANSFERRED',
      transferredAt: new Date().toISOString(),
    };
  });
  saveAdminPayouts(next);
  return next;
}

export function computeEscrowMetrics(pendingPayments = [], payouts = []) {
  const safePayments = Array.isArray(pendingPayments) ? pendingPayments : [];
  const safePayouts = Array.isArray(payouts) ? payouts : [];

  const readyPayouts = safePayouts.filter((item) => item.status === 'READY');
  const transferredPayouts = safePayouts.filter(
    (item) => item.status === 'TRANSFERRED',
  );

  const pendingPaymentIds = new Set(safePayments.map((item) => item.id));
  const pendingOrderIds = new Set(
    safePayments.map((item) => item.orderId).filter(Boolean),
  );

  const pendingEscrowTotal = safePayments.reduce(
    (sum, item) => sum + Number(item.amount || item.order?.totalAmount || 0),
    0,
  );

  const heldReadyPayoutTotal = readyPayouts.reduce((sum, item) => {
    if (
      pendingPaymentIds.has(item.paymentId) ||
      pendingOrderIds.has(item.orderId)
    ) {
      return sum;
    }
    return sum + Number(item.grossAmount ?? item.amount ?? 0);
  }, 0);

  return {
    readyPayouts,
    transferredPayouts,
    readyPayoutCount: readyPayouts.length,
    transferredPayoutCount: transferredPayouts.length,
    totalEscrowAmount: pendingEscrowTotal + heldReadyPayoutTotal,
  };
}
