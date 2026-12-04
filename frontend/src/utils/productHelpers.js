export const FALLBACK_WHATSAPP_NUMBER = '6285888663507';
export const CHECKOUT_STORAGE_KEY = 'tanamin_checkout_item';
export const REVIEWS_STORAGE_KEY = 'tanamin_reviews';
export const COMPLETED_ORDERS_STORAGE_KEY = 'tanamin_completed_orders';

export function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
  }
}

export function getInitials(primary, secondary = '', fallback = 'MP') {
  const source = (primary || secondary || fallback).trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function formatPickupSchedule(rawValue, { includeYear = true } = {}) {
  if (!rawValue) return '';
  const date = new Date(rawValue);
  if (Number.isNaN(date.getTime())) return rawValue;
  const options = {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  };
  if (includeYear) options.year = 'numeric';
  return new Intl.DateTimeFormat('id-ID', options).format(date);
}

export function formatRupiah(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(numeric);
}

export function formatHarvestDate(dateString, variant = 'long') {
  if (!dateString) return 'Siap Diambil di Kebun';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return 'Jadwal Menyusul';

  if (variant === 'monthYear') {
    return new Intl.DateTimeFormat('id-ID', {
      month: 'long',
      year: 'numeric',
    }).format(date);
  }

  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

const COMMODITY_IMAGE_RULES = [
  {
    keywords: ['cabai', 'cabe', 'rawit', 'lombok', 'paprika'],
    image: '/images/cabai.jpg',
    category: 'Sayuran',
    unit: 'kg',
  },
  {
    keywords: ['bawang', 'brambang', 'shallot', 'garlic'],
    image: '/images/bawang-merah.jpg',
    category: 'Umbi & Rempah',
    unit: 'kg',
  },
  {
    keywords: ['jagung', 'corn'],
    image: '/images/jagung.jpg',
    category: 'Sayuran',
    unit: 'kg',
  },
  {
    keywords: ['beras', 'padi', 'gabah', 'ketan', 'rice'],
    image: '/images/beras.jpg',
    category: 'Beras & Pangan',
    unit: 'kg',
  },
  {
    keywords: ['singkong', 'talas', 'ubi', 'kentang', 'jahe', 'kunyit', 'lengkuas', 'kencur', 'rempah', 'umbi'],
    image: '/images/umbi.jpg',
    category: 'Umbi & Rempah',
    unit: 'kg',
  },
  {
    keywords: ['mangga', 'pisang', 'jeruk', 'apel', 'melon', 'semangka', 'alpukat', 'pepaya', 'nanas', 'stroberi', 'buah'],
    image: '/images/sayuran.jpg',
    category: 'Buah',
    unit: 'kg',
  },
  {
    keywords: ['bayam', 'kangkung', 'sawi', 'kol', 'brokoli', 'tomat', 'wortel', 'timun', 'terong', 'buncis', 'sayur', 'selada', 'kacang'],
    image: '/images/sayuran.jpg',
    category: 'Sayuran',
    unit: 'kg',
  },
];

function getCommodityVisual(name = '', description = '') {
  const haystack = `${name} ${description}`.toLowerCase();
  const matched = COMMODITY_IMAGE_RULES.find((rule) =>
    rule.keywords.some((keyword) => haystack.includes(keyword)),
  );

  if (matched) {
    return matched;
  }

  return {
    image: '/images/sayuran.jpg',
    category: 'Sayuran',
    unit: 'kg',
  };
}

export function getCommodityImage(name = '', description = '') {
  return getCommodityVisual(name, description).image;
}

export function getProductTypeMeta(type) {
  if (type === 'PRE_ORDER') {
    return {
      key: 'PRE_ORDER',
      label: 'Titip Tanam',
      shortLabel: 'Titip Tanam',
      ctaLabel: 'Ikut Titip Tanam',
      badgeClass: 'bg-[#1E4D2B] text-white',
      softBadgeClass: 'bg-[#E8F0EA] text-[#1E4D2B] border border-[#1E4D2B]/20',
      description: 'Program kontrak tanam langsung bersama petani lokal hingga masa panen.',
    };
  }

  return {
    key: 'READY_STOCK',
    label: 'Stok Tersedia',
    shortLabel: 'Ready Stock',
    ctaLabel: 'Beli Hasil Tani',
    badgeClass: 'bg-emerald-700 text-white',
    softBadgeClass: 'bg-[#E8F0EA] text-[#1E4D2B] border border-[#1E4D2B]/20',
    description: 'Hasil panen segar siap dipesan dan diambil langsung di kebun petani dengan panduan rute Google Maps.',
  };
}

export function getRoleDashboardPath(role) {
  switch (role) {
    case 'ADMIN':
      return '/admin/dashboard';
    case 'FARMER':
      return '/farmer/dashboard';
    case 'CUSTOMER':
      return '/dashboard';
    default:
      return '/';
  }
}

export function getRoleLabel(role) {
  switch (role) {
    case 'ADMIN':
      return 'Administrator';
    case 'FARMER':
      return 'Petani / Mitra';
    case 'CUSTOMER':
      return 'Pembeli';
    default:
      return 'Pengguna';
  }
}
