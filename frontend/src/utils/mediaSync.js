export const GLOBAL_PRODUCT_MEDIA_KEY = 'tanamin_global_product_media';
export const GLOBAL_PROGRESS_MEDIA_KEY = 'tanamin_global_progress_media';
export const MEDIA_UPDATED_EVENT = 'tanamin-global-media-updated';

function readMediaRegistry(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

function writeMediaRegistry(storageKey, registry) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(registry));
  } catch {
    try {
      const entries = Object.entries(registry).sort(([, a], [, b]) => {
        const timeA = new Date(a?.updatedAt || 0).getTime();
        const timeB = new Date(b?.updatedAt || 0).getTime();
        return timeB - timeA;
      });
      const trimmed = Object.fromEntries(entries.slice(0, Math.max(10, Math.floor(entries.length * 0.7))));
      localStorage.setItem(storageKey, JSON.stringify(trimmed));
    } catch {
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MEDIA_UPDATED_EVENT));
  }
}

export function isValidPersistedImageUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:')) return false;
  return true;
}

function normalizeNameKey(name) {
  if (typeof name !== 'string' || !name.trim()) return '';
  return `name_${name.trim().toLowerCase()}`;
}

function normalizeIdKey(id) {
  if (id === undefined || id === null || String(id).trim() === '') return '';
  return `id_${String(id).trim()}`;
}

function extractEntryUrl(entry) {
  if (!entry) return null;
  if (typeof entry === 'string') {
    return isValidPersistedImageUrl(entry) ? entry : null;
  }
  if (typeof entry === 'object' && isValidPersistedImageUrl(entry.dataUrl)) {
    return entry.dataUrl;
  }
  return null;
}

export function compressImageToDataUrl(
  file,
  { maxWidth = 720, quality = 0.72 } = {},
) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('File gambar tidak ditemukan.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const sourceDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!sourceDataUrl) {
        reject(new Error('Data gambar tidak valid.'));
        return;
      }

      const img = new Image();
      img.onerror = () => {
        resolve(sourceDataUrl);
      };
      img.onload = () => {
        try {
          let targetWidth = img.naturalWidth || img.width || maxWidth;
          let targetHeight = img.naturalHeight || img.height || maxWidth;

          if (targetWidth > maxWidth) {
            const ratio = maxWidth / targetWidth;
            targetWidth = maxWidth;
            targetHeight = Math.max(1, Math.round(targetHeight * ratio));
          }

          const canvas = document.createElement('canvas');
          canvas.width = targetWidth;
          canvas.height = targetHeight;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(sourceDataUrl);
            return;
          }

          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetWidth, targetHeight);
          ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

          const compressed = canvas.toDataURL('image/jpeg', quality);
          resolve(compressed || sourceDataUrl);
        } catch {
          resolve(sourceDataUrl);
        }
      };
      img.src = sourceDataUrl;
    };

    reader.readAsDataURL(file);
  });
}

export function saveProductPhoto({
  productId,
  productName,
  farmerId,
  dataUrl,
}) {
  if (!isValidPersistedImageUrl(dataUrl)) return false;

  const idKey = normalizeIdKey(productId);
  const nameKey = normalizeNameKey(productName);
  if (!idKey && !nameKey) return false;

  const registry = readMediaRegistry(GLOBAL_PRODUCT_MEDIA_KEY);
  const record = {
    dataUrl,
    productId: productId ? String(productId) : null,
    productName: productName?.trim() || '',
    farmerId: farmerId ? String(farmerId) : null,
    updatedAt: new Date().toISOString(),
  };

  if (idKey) {
    registry[idKey] = record;
  }
  if (nameKey) {
    registry[nameKey] = record;
  }

  writeMediaRegistry(GLOBAL_PRODUCT_MEDIA_KEY, registry);
  return true;
}

export function getProductPhoto({ productId, productName, imageUrl } = {}) {
  if (isValidPersistedImageUrl(imageUrl)) {
    return imageUrl.trim();
  }

  const registry = readMediaRegistry(GLOBAL_PRODUCT_MEDIA_KEY);

  const idKey = normalizeIdKey(productId);
  if (idKey) {
    const byId = extractEntryUrl(registry[idKey]);
    if (byId) return byId;
  }

  const nameKey = normalizeNameKey(productName);
  if (nameKey) {
    const byName = extractEntryUrl(registry[nameKey]);
    if (byName) return byName;
  }

  return null;
}

export function saveProgressPhoto(progressId, dataUrl) {
  if (!progressId || !isValidPersistedImageUrl(dataUrl)) return false;

  const registry = readMediaRegistry(GLOBAL_PROGRESS_MEDIA_KEY);
  registry[String(progressId)] = {
    dataUrl,
    updatedAt: new Date().toISOString(),
  };
  writeMediaRegistry(GLOBAL_PROGRESS_MEDIA_KEY, registry);
  return true;
}

export function getProgressPhoto(progressId) {
  if (!progressId) return null;
  const registry = readMediaRegistry(GLOBAL_PROGRESS_MEDIA_KEY);
  return extractEntryUrl(registry[String(progressId)]);
}
