import { REVIEWS_STORAGE_KEY } from './productHelpers';
import { isProductOwnedByUser } from './ownershipSync';

export const PRODUCT_COMMENTS_STORAGE_KEY = 'tanamin_product_comments';
export const COMMENTS_UPDATED_EVENT = 'tanamin-product-comments-updated';

function readCommentsArray() {
  try {
    const raw = localStorage.getItem(PRODUCT_COMMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCommentsArray(comments) {
  try {
    localStorage.setItem(
      PRODUCT_COMMENTS_STORAGE_KEY,
      JSON.stringify(Array.isArray(comments) ? comments : []),
    );
  } catch {
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(COMMENTS_UPDATED_EVENT));
  }
}

export function getCommentsByProduct(productId) {
  if (!productId) return [];
  const targetId = String(productId);
  return readCommentsArray()
    .filter((comment) => String(comment.productId) === targetId)
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

export function getCommentCountByProduct(productId) {
  return getCommentsByProduct(productId).length;
}

export function getLatestCommentByProduct(productId) {
  const comments = getCommentsByProduct(productId);
  return comments.length > 0 ? comments[0] : null;
}

export function buildCommentThreads(comments = []) {
  const safeList = Array.isArray(comments) ? comments : [];
  const repliesByParent = new Map();
  const rootComments = [];

  safeList.forEach((item) => {
    if (item.parentId) {
      const existing = repliesByParent.get(item.parentId) || [];
      existing.push(item);
      repliesByParent.set(item.parentId, existing);
    } else {
      rootComments.push(item);
    }
  });

  rootComments.sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
  );

  return rootComments.map((root) => {
    const replies = (repliesByParent.get(root.id) || []).sort(
      (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0),
    );
    return {
      ...root,
      replies,
    };
  });
}

export function addProductComment(payload) {
  const content = typeof payload?.content === 'string' ? payload.content.trim() : '';
  if (!payload?.productId || !content) {
    throw new Error('Komentar tidak boleh kosong.');
  }

  const newComment = {
    id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    productId: String(payload.productId),
    productName: payload.productName || 'Produk Pertanian',
    userId: payload.userId ? String(payload.userId) : 'guest',
    userName: payload.userName || 'Pengguna TANAMIN',
    userRole: payload.userRole || 'CUSTOMER',
    isProductOwner: Boolean(payload.isProductOwner),
    parentId: payload.parentId ? String(payload.parentId) : null,
    content,
    createdAt: new Date().toISOString(),
  };

  const current = readCommentsArray();
  writeCommentsArray([newComment, ...current]);
  return newComment;
}

export function deleteProductComment(commentId, userId) {
  if (!commentId || !userId) {
    return { deleted: false, comments: readCommentsArray() };
  }

  const current = readCommentsArray();
  const target = current.find((item) => item.id === commentId);
  if (!target || String(target.userId) !== String(userId)) {
    return { deleted: false, comments: current };
  }

  const next = current.filter(
    (item) => item.id !== commentId && item.parentId !== commentId,
  );
  writeCommentsArray(next);
  return { deleted: true, comments: next };
}

export function isUserProductOwner(user, product) {
  if (!user || user.role !== 'FARMER' || !product) return false;
  return isProductOwnedByUser(product, user);
}

export function formatRelativeCommentTime(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return 'Baru saja';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} menit lalu`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} hari lalu`;

  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatFullCommentDate(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';

  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getReviewsByProduct(product) {
  if (!product) {
    return { reviews: [], count: 0, averageRating: 0 };
  }

  try {
    const raw = localStorage.getItem(REVIEWS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const allReviews = Array.isArray(parsed) ? parsed : [];
    const normalizedName = product.name?.trim().toLowerCase() || '';

    const matched = allReviews.filter((review) => {
      if (review?.productId && String(review.productId) === String(product.id)) {
        return true;
      }
      if (Array.isArray(review?.items)) {
        return review.items.some(
          (item) =>
            (item?.productId &&
              String(item.productId) === String(product.id)) ||
            (normalizedName &&
              item?.name?.trim().toLowerCase() === normalizedName),
        );
      }
      return false;
    });

    const totalScore = matched.reduce(
      (sum, rev) => sum + Number(rev.rating || 0),
      0,
    );

    return {
      reviews: matched,
      count: matched.length,
      averageRating: matched.length > 0 ? totalScore / matched.length : 0,
    };
  } catch {
    return { reviews: [], count: 0, averageRating: 0 };
  }
}
