import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  CornerDownRight,
  LogIn,
  MessageSquare,
  Send,
  ShieldCheck,
  Sprout,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  COMMENTS_UPDATED_EVENT,
  PRODUCT_COMMENTS_STORAGE_KEY,
  addProductComment,
  buildCommentThreads,
  deleteProductComment,
  formatFullCommentDate,
  formatRelativeCommentTime,
  getCommentsByProduct,
  isUserProductOwner,
} from '../utils/commentSync';

function RoleBadge({ comment }) {
  if (comment.isProductOwner) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#1E4D2B] px-2.5 py-0.5 text-[11px] font-bold text-white">
        <Sprout className="h-3 w-3 shrink-0" />
        Mitra Petani • Pemilik Kebun
      </span>
    );
  }

  if (comment.userRole === 'FARMER') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E4D2B]">
        <Sprout className="h-3 w-3 shrink-0" />
        Mitra Petani
      </span>
    );
  }

  if (comment.userRole === 'ADMIN') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#18221B]">
        <ShieldCheck className="h-3 w-3 shrink-0 text-[#1E4D2B]" />
        Administrator
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full border border-[#E6E1D6] bg-[#F7F4EE] px-2.5 py-0.5 text-[11px] font-medium text-[#5A655D]">
      Pembeli
    </span>
  );
}

export default function ProductCommentsSection({
  product,
  forceProductOwner = false,
  compact = false,
}) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  const [comments, setComments] = useState(() =>
    getCommentsByProduct(product?.id),
  );
  const [newContent, setNewContent] = useState('');
  const [formError, setFormError] = useState('');
  const [replyingToId, setReplyingToId] = useState(null);
  const [replyContent, setReplyContent] = useState('');
  const [replyError, setReplyError] = useState('');

  const syncComments = useCallback(() => {
    setComments(getCommentsByProduct(product?.id));
  }, [product?.id]);

  useEffect(() => {
    syncComments();
  }, [syncComments]);

  useEffect(() => {
    const handleCustomUpdate = () => syncComments();
    const handleStorageUpdate = (event) => {
      if (!event.key || event.key === PRODUCT_COMMENTS_STORAGE_KEY) {
        syncComments();
      }
    };

    window.addEventListener(COMMENTS_UPDATED_EVENT, handleCustomUpdate);
    window.addEventListener('storage', handleStorageUpdate);
    return () => {
      window.removeEventListener(COMMENTS_UPDATED_EVENT, handleCustomUpdate);
      window.removeEventListener('storage', handleStorageUpdate);
    };
  }, [syncComments]);

  const isOwner = useMemo(
    () =>
      Boolean(
        isAuthenticated &&
          user?.role === 'FARMER' &&
          (forceProductOwner || isUserProductOwner(user, product)),
      ),
    [isAuthenticated, user, forceProductOwner, product],
  );

  const threads = useMemo(() => buildCommentThreads(comments), [comments]);

  const handleSubmitComment = (event) => {
    event.preventDefault();
    if (!isAuthenticated || !user || !product?.id) return;

    const trimmed = newContent.trim();
    if (!trimmed) {
      setFormError('Tulis pertanyaan atau komentar Anda terlebih dahulu.');
      return;
    }

    try {
      addProductComment({
        productId: product.id,
        productName: product.name,
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        isProductOwner: isOwner,
        parentId: null,
        content: trimmed,
      });
      setNewContent('');
      setFormError('');
      syncComments();
    } catch (err) {
      setFormError(err.message || 'Gagal mengirim komentar.');
    }
  };

  const handleSubmitReply = (event, parentId) => {
    event.preventDefault();
    if (!isAuthenticated || !user || !product?.id) return;

    const trimmed = replyContent.trim();
    if (!trimmed) {
      setReplyError('Isi balasan tidak boleh kosong.');
      return;
    }

    try {
      addProductComment({
        productId: product.id,
        productName: product.name,
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        isProductOwner: isOwner,
        parentId,
        content: trimmed,
      });
      setReplyContent('');
      setReplyError('');
      setReplyingToId(null);
      syncComments();
    } catch (err) {
      setReplyError(err.message || 'Gagal mengirim balasan.');
    }
  };

  const handleDelete = (commentId) => {
    if (!user?.id) return;
    deleteProductComment(commentId, user.id);
    if (replyingToId === commentId) {
      setReplyingToId(null);
      setReplyContent('');
      setReplyError('');
    }
    syncComments();
  };

  const userInitial = (user?.name || 'T').slice(0, 1).toUpperCase();

  return (
    <div className="space-y-6">
      {isAuthenticated && user ? (
        <form
          onSubmit={handleSubmitComment}
          className={`rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/70 ${
            compact ? 'p-4' : 'p-5'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                isOwner
                  ? 'bg-[#1E4D2B] text-white'
                  : 'border border-[#1E4D2B]/20 bg-[#EBF2EC] text-[#1E4D2B]'
              }`}
              aria-hidden="true"
            >
              {userInitial}
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-[#18221B]">
                  {user.name}
                </span>
                {isOwner && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#1E4D2B] px-2.5 py-0.5 text-[11px] font-bold text-white">
                    <Sprout className="h-3 w-3" />
                    Mitra Petani • Pemilik Kebun
                  </span>
                )}
              </div>

              <textarea
                rows={compact ? 2 : 3}
                value={newContent}
                onChange={(e) => {
                  setNewContent(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder={
                  isOwner
                    ? 'Tulis informasi panen tambahan atau jawaban untuk calon pembeli komoditas ini...'
                    : 'Tulis pertanyaan seputar kualitas panen, jadwal ambil di kebun, atau komentar untuk produk ini...'
                }
                aria-label="Tulis komentar produk"
                className="mt-2.5 w-full rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15"
              />

              {formError && (
                <p className="mt-1.5 text-xs font-medium text-red-600">
                  {formError}
                </p>
              )}

              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="text-[11px] text-[#5A655D] tabular-nums">
                  {comments.length} Komentar pada produk ini
                </span>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-full bg-[#1E4D2B] px-5 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20] sm:text-sm"
                >
                  <Send className="h-3.5 w-3.5" />
                  Kirim Komentar
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/80 p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2EC] text-[#1E4D2B]">
              <MessageSquare className="h-5 w-5" />
            </span>
            <div>
              <p className="font-display text-sm font-bold tracking-tight text-[#18221B]">
                Ingin bertanya langsung seputar komoditas ini?
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#5A655D]">
                Masuk ke akun TANAMIN Anda untuk menulis pertanyaan, berdiskusi
                dengan petani, atau membalas komentar.
              </p>
            </div>
          </div>
          <Link
            to="/login"
            state={{ from: location }}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#1E4D2B] px-5 py-2.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20]"
          >
            <LogIn className="h-3.5 w-3.5" />
            Masuk untuk Berkomentar
          </Link>
        </div>
      )}

      {threads.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/50 px-6 py-10 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
            <MessageSquare className="h-5 w-5" />
          </span>
          <h3 className="font-display mt-3 text-base font-bold tracking-tight text-[#18221B]">
            Belum Ada Komentar (0 Komentar)
          </h3>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-[#5A655D] sm:text-sm">
            {isOwner
              ? 'Belum ada pertanyaan atau komentar dari calon pembeli untuk produk ini.'
              : 'Jadilah yang pertama bertanya mengenai kualitas panen, metode budidaya, atau jadwal pengambilan di kebun.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {threads.map((comment) => {
            const canDeleteRoot =
              isAuthenticated &&
              user?.id &&
              String(comment.userId) === String(user.id);
            const isReplyingHere = replyingToId === comment.id;
            const authorInitial = (comment.userName || 'U')
              .slice(0, 1)
              .toUpperCase();

            return (
              <article
                key={comment.id}
                className="rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-2xs sm:p-5"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      comment.isProductOwner
                        ? 'bg-[#1E4D2B] text-white'
                        : 'border border-[#E6E1D6] bg-[#EBF2EC] text-[#1E4D2B]'
                    }`}
                  >
                    {authorInitial}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#18221B]">
                          {comment.userName}
                        </span>
                        <RoleBadge comment={comment} />
                      </div>
                      <time
                        dateTime={comment.createdAt}
                        title={formatFullCommentDate(comment.createdAt)}
                        className="text-xs text-[#5A655D] tabular-nums"
                      >
                        {formatRelativeCommentTime(comment.createdAt)}
                      </time>
                    </div>

                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#18221B]">
                      {comment.content}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      {isAuthenticated ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (isReplyingHere) {
                              setReplyingToId(null);
                              setReplyContent('');
                              setReplyError('');
                            } else {
                              setReplyingToId(comment.id);
                              setReplyContent('');
                              setReplyError('');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4D2B] transition-colors hover:text-[#163A20]"
                        >
                          <CornerDownRight className="h-3.5 w-3.5" />
                          {isReplyingHere ? 'Batal Balas' : 'Balas'}
                        </button>
                      ) : (
                        <Link
                          to="/login"
                          state={{ from: location }}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A655D] hover:text-[#1E4D2B]"
                        >
                          <CornerDownRight className="h-3.5 w-3.5" />
                          Masuk untuk membalas
                        </Link>
                      )}

                      {canDeleteRoot && (
                        <button
                          type="button"
                          onClick={() => handleDelete(comment.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 transition-colors hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus
                        </button>
                      )}
                    </div>

                    {isReplyingHere && isAuthenticated && (
                      <form
                        onSubmit={(e) => handleSubmitReply(e, comment.id)}
                        className="mt-3.5 rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/80 p-3"
                      >
                        <textarea
                          rows={2}
                          autoFocus
                          value={replyContent}
                          onChange={(e) => {
                            setReplyContent(e.target.value);
                            if (replyError) setReplyError('');
                          }}
                          placeholder={`Balas komentar ${comment.userName}...`}
                          className="w-full rounded-lg border border-[#E6E1D6] bg-white px-3 py-2 text-xs text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15 sm:text-sm"
                        />
                        {replyError && (
                          <p className="mt-1 text-xs font-medium text-red-600">
                            {replyError}
                          </p>
                        )}
                        <div className="mt-2 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingToId(null);
                              setReplyContent('');
                              setReplyError('');
                            }}
                            className="rounded-full border border-[#E6E1D6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#5A655D] hover:bg-[#F7F4EE]"
                          >
                            Batal
                          </button>
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#163A20]"
                          >
                            <Send className="h-3 w-3" />
                            Kirim Balasan
                          </button>
                        </div>
                      </form>
                    )}

                    {comment.replies.length > 0 && (
                      <div className="mt-4 space-y-3 border-l-2 border-[#E6E1D6] pl-4">
                        {comment.replies.map((reply) => {
                          const canDeleteReply =
                            isAuthenticated &&
                            user?.id &&
                            String(reply.userId) === String(user.id);
                          const replyInitial = (reply.userName || 'U')
                            .slice(0, 1)
                            .toUpperCase();

                          return (
                            <div
                              key={reply.id}
                              className={`rounded-xl border p-3.5 ${
                                reply.isProductOwner
                                  ? 'border-[#1E4D2B]/25 bg-[#EBF2EC]/65'
                                  : 'border-[#E6E1D6] bg-[#F7F4EE]/60'
                              }`}
                            >
                              <div className="flex items-start gap-2.5">
                                <span
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                                    reply.isProductOwner
                                      ? 'bg-[#1E4D2B] text-white'
                                      : 'bg-white text-[#1E4D2B] border border-[#E6E1D6]'
                                  }`}
                                >
                                  {replyInitial}
                                </span>

                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-xs font-bold text-[#18221B] sm:text-sm">
                                        {reply.userName}
                                      </span>
                                      <RoleBadge comment={reply} />
                                    </div>
                                    <time
                                      dateTime={reply.createdAt}
                                      title={formatFullCommentDate(
                                        reply.createdAt,
                                      )}
                                      className="text-[11px] text-[#5A655D] tabular-nums"
                                    >
                                      {formatRelativeCommentTime(
                                        reply.createdAt,
                                      )}
                                    </time>
                                  </div>

                                  <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-[#18221B] sm:text-sm">
                                    {reply.content}
                                  </p>

                                  {canDeleteReply && (
                                    <div className="mt-2">
                                      <button
                                        type="button"
                                        onClick={() => handleDelete(reply.id)}
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:text-red-700"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                        Hapus
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
