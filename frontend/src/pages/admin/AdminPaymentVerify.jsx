import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileImage,
  Loader2,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { formatRupiah } from '../../utils/productHelpers';
import {
  appendPaymentVerifyHistory,
  formatDateTimeId,
  formatOrderCode,
  loadPaymentVerifyHistory,
} from '../../utils/adminHelpers';
import { syncProductOwnersFromAdminStock } from '../../utils/ownershipSync';
import {
  markOrderPaymentApprovedByAdmin,
  markOrderPaymentRejectedByAdmin,
  getSyncedOrder,
  parseOrderShipping,
  resolveOrderFinancials,
} from '../../utils/orderSync';

const QUICK_REJECTION_REASONS = [
  'Nominal transfer tidak sesuai dengan total pesanan',
  'Foto struk buram atau informasi transfer tidak terbaca',
  'Rekening tujuan transfer bukan rekening resmi TANAMIN',
];

export default function AdminPaymentVerify() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [pendingPayments, setPendingPayments] = useState([]);
  const [productFarmerMap, setProductFarmerMap] = useState({});
  const [verifyHistory, setVerifyHistory] = useState(() =>
    loadPaymentVerifyHistory(),
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const [selectedPayment, setSelectedPayment] = useState(null);
  const [proofUrl, setProofUrl] = useState('');
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState('');
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [submittingAction, setSubmittingAction] = useState('');

  const proofUrlRef = useRef('');

  const revokeCurrentProofUrl = useCallback(() => {
    if (proofUrlRef.current) {
      URL.revokeObjectURL(proofUrlRef.current);
      proofUrlRef.current = '';
    }
    setProofUrl('');
  }, []);

  useEffect(() => {
    return () => {
      if (proofUrlRef.current) {
        URL.revokeObjectURL(proofUrlRef.current);
        proofUrlRef.current = '';
      }
    };
  }, []);

  const showToast = useCallback((message, tone = 'success') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadPendingPayments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [paymentsRes, stockRes] = await Promise.allSettled([
        api.get('/admin/payments/pending'),
        api.get('/admin/products/stock'),
      ]);

      if (paymentsRes.status === 'fulfilled') {
        const list = Array.isArray(paymentsRes.value.data?.data)
          ? paymentsRes.value.data.data
          : [];
        setPendingPayments(list);
      } else {
        throw paymentsRes.reason;
      }

      if (stockRes.status === 'fulfilled') {
        const products = Array.isArray(stockRes.value.data?.data)
          ? stockRes.value.data.data
          : [];
        syncProductOwnersFromAdminStock(products);
        const map = {};
        products.forEach((product) => {
          if (product?.id && product?.farmer) {
            map[product.id] = {
              farmerId: product.farmer.id,
              farmerProfileId: product.farmer.id,
              farmerUserId: product.farmer.user?.id || null,
              productType: product.type || null,
              farmName: product.farmer.farmName,
              location: product.farmer.location,
              farmerName: product.farmer.user?.name || '',
              farmerEmail: product.farmer.user?.email || '',
            };
          }
        });
        setProductFarmerMap(map);
      }
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'Gagal memuat daftar bukti pembayaran yang menunggu verifikasi.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPendingPayments();
  }, [loadPendingPayments]);

  const loadProofImage = useCallback(
    async (paymentId) => {
      revokeCurrentProofUrl();
      setProofLoading(true);
      setProofError('');

      try {
        const res = await api.get(`/admin/payments/${paymentId}/proof`, {
          responseType: 'blob',
        });

        if (!res.data || (res.data.type && !res.data.type.startsWith('image/'))) {
          throw new Error('Format berkas bukti transfer tidak valid.');
        }

        const imageUrl = URL.createObjectURL(res.data);
        proofUrlRef.current = imageUrl;
        setProofUrl(imageUrl);
      } catch (err) {
        setProofError(
          getApiErrorMessage(
            err,
            'Gambar bukti transfer tidak dapat dimuat. Pastikan file tersedia di server.',
          ),
        );
      } finally {
        setProofLoading(false);
      }
    },
    [revokeCurrentProofUrl],
  );

  const openProofModal = useCallback(
    (payment) => {
      setSelectedPayment(payment);
      setShowRejectForm(false);
      setRejectionReason('');
      setActionError('');
      setSubmittingAction('');
      loadProofImage(payment.id);
    },
    [loadProofImage],
  );

  const closeProofModal = useCallback(() => {
    revokeCurrentProofUrl();
    setSelectedPayment(null);
    setShowRejectForm(false);
    setRejectionReason('');
    setActionError('');
    setSubmittingAction('');
  }, [revokeCurrentProofUrl]);

  useEffect(() => {
    const inspectId = searchParams.get('inspect');
    if (!inspectId || loading || pendingPayments.length === 0) return;

    const match = pendingPayments.find((item) => item.id === inspectId);
    if (match) {
      openProofModal(match);
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('inspect');
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams, loading, pendingPayments, openProofModal]);

  const resolvePaymentFarmerMeta = (payment) => {
    const firstItem = payment?.order?.items?.[0];
    const productId = firstItem?.productId || firstItem?.product?.id;
    return productId ? productFarmerMap[productId] || {} : {};
  };

  const handleApprovePayment = async () => {
    if (!selectedPayment) return;
    setSubmittingAction('APPROVED');
    setActionError('');

    try {
      const response = await api.patch(
        `/admin/payments/${selectedPayment.id}/status`,
        { status: 'APPROVED' },
      );

      const farmerMeta = resolvePaymentFarmerMeta(selectedPayment);
      markOrderPaymentApprovedByAdmin(selectedPayment, farmerMeta);

      const updatedHistory = appendPaymentVerifyHistory({
        paymentId: selectedPayment.id,
        orderId: selectedPayment.orderId,
        customerName: selectedPayment.order?.customer?.name || 'Pembeli',
        amount: Number(
          selectedPayment.amount || selectedPayment.order?.totalAmount || 0,
        ),
        decision: 'APPROVED',
        reason: 'Nominal & bukti transfer valid (Diteruskan ke Petani)',
        adminName: user?.name || 'Admin Tanamin',
      });
      setVerifyHistory(updatedHistory);

      setPendingPayments((prev) =>
        prev.filter((item) => item.id !== selectedPayment.id),
      );
      const orderCode = formatOrderCode(selectedPayment.orderId);
      closeProofModal();
      showToast(
        response.data?.message ||
          `Pembayaran pesanan ${orderCode} berhasil disetujui dan diteruskan ke Petani untuk diproses.`,
        'success',
      );
    } catch (err) {
      setActionError(
        getApiErrorMessage(err, 'Gagal menyetujui pembayaran. Coba lagi.'),
      );
    } finally {
      setSubmittingAction('');
    }
  };

  const handleRejectPayment = async (event) => {
    event.preventDefault();
    if (!selectedPayment) return;

    const trimmedReason = rejectionReason.trim();
    if (!trimmedReason) {
      setActionError('Alasan penolakan wajib diisi sebelum mengirim keputusan.');
      return;
    }

    setSubmittingAction('REJECTED');
    setActionError('');

    try {
      const response = await api.patch(
        `/admin/payments/${selectedPayment.id}/status`,
        {
          status: 'REJECTED',
          rejectionReason: trimmedReason,
        },
      );

      markOrderPaymentRejectedByAdmin(selectedPayment, trimmedReason);

      const updatedHistory = appendPaymentVerifyHistory({
        paymentId: selectedPayment.id,
        orderId: selectedPayment.orderId,
        customerName: selectedPayment.order?.customer?.name || 'Pembeli',
        amount: Number(
          selectedPayment.amount || selectedPayment.order?.totalAmount || 0,
        ),
        decision: 'REJECTED',
        reason: trimmedReason,
        adminName: user?.name || 'Admin Tanamin',
      });
      setVerifyHistory(updatedHistory);

      setPendingPayments((prev) =>
        prev.filter((item) => item.id !== selectedPayment.id),
      );
      const orderCode = formatOrderCode(selectedPayment.orderId);
      closeProofModal();
      showToast(
        response.data?.message ||
          `Pembayaran pesanan ${orderCode} ditolak dengan alasan tercatat.`,
        'neutral',
      );
    } catch (err) {
      setActionError(
        getApiErrorMessage(err, 'Gagal mengirim penolakan pembayaran.'),
      );
    } finally {
      setSubmittingAction('');
    }
  };

  const filteredPayments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return pendingPayments;
    return pendingPayments.filter((payment) => {
      const itemsText = (payment.order?.items || [])
        .map((item) => item.product?.name || '')
        .join(' ');
      const haystack = [
        payment.id,
        payment.orderId,
        formatOrderCode(payment.orderId),
        payment.order?.customer?.name,
        payment.order?.customer?.email,
        itemsText,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [pendingPayments, searchQuery]);

  const totalPendingAmount = useMemo(
    () =>
      pendingPayments.reduce(
        (sum, item) => sum + Number(item.amount || item.order?.totalAmount || 0),
        0,
      ),
    [pendingPayments],
  );

  const selectedPaymentFinancials = useMemo(() => {
    if (!selectedPayment) return null;
    const syncedMeta = getSyncedOrder(selectedPayment.orderId);
    return resolveOrderFinancials(selectedPayment, syncedMeta);
  }, [selectedPayment]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {toast && (
        <div
          role="status"
          className={`fixed right-5 bottom-5 z-50 flex max-w-md items-start gap-3 rounded-2xl border px-5 py-4 text-sm shadow-md ${
            toast.tone === 'success'
              ? 'border-[#1E4D2B] bg-[#1E4D2B] text-white'
              : 'border-[#E6E1D6] bg-white text-[#18221B]'
          }`}
        >
          <CheckCircle2
            className={`mt-0.5 h-5 w-5 shrink-0 ${
              toast.tone === 'success' ? 'text-[#EBF2EC]' : 'text-[#1E4D2B]'
            }`}
          />
          <p className="font-medium leading-relaxed">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 rounded-lg p-0.5 opacity-80 hover:opacity-100"
            aria-label="Tutup notifikasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="relative isolate overflow-hidden rounded-3xl border border-[#1E4D2B] bg-[#1E4D2B] p-6 text-white shadow-xs sm:p-8">
        <img
          src="/images/hero-farmer.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-[82%_center] sm:object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#163A20]/95 via-[#1E4D2B]/82 to-[#1E4D2B]/60" />
        <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#EBF2EC]">
              <CreditCard className="h-3.5 w-3.5" />
              Rekening Penampung Escrow
            </span>
            <h1 className="font-display mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Verifikasi Pembayaran Manual (Escrow)
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#EBF2EC]/90">
              Periksa bukti transfer dari pembeli dan cocokkan nominalnya dengan
              mutasi rekening penampung TANAMIN sebelum pesanan diproses petani.
            </p>
          </div>
          <button
            type="button"
            onClick={loadPendingPayments}
            disabled={loading}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC] disabled:opacity-70"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Segarkan Antrean
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="relative lg:col-span-6">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#5A655D]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari ID pesanan, ID pembayaran, nama pembeli, atau komoditas..."
            className="h-full w-full rounded-2xl border border-[#E6E1D6] bg-white py-3 pr-4 pl-11 text-sm text-[#18221B] placeholder:text-[#5A655D]/70 shadow-2xs focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15"
          />
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-[#E6E1D6] bg-white px-5 py-3.5 shadow-2xs lg:col-span-3">
          <div>
            <p className="text-xs font-semibold text-[#5A655D]">
              Antrean Verifikasi
            </p>
            <p className="font-display mt-0.5 text-xl font-extrabold text-[#18221B] tabular-nums">
              {loading ? '—' : `${pendingPayments.length} Bukti`}
            </p>
          </div>
          <Receipt className="h-5 w-5 text-[#1E4D2B]" />
        </div>
        <div className="flex items-center justify-between rounded-2xl border-2 border-[#1E4D2B] bg-white px-5 py-3.5 shadow-2xs lg:col-span-3">
          <div>
            <p className="text-xs font-bold text-[#1E4D2B]">
              Total Nominal Pending
            </p>
            <p className="font-display mt-0.5 text-xl font-extrabold text-[#18221B] tabular-nums">
              {loading ? '—' : formatRupiah(totalPendingAmount)}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <section className="mt-6 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
        <div className="border-b border-[#E6E1D6] pb-4">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-[#18221B]">
            Daftar Pesanan Menunggu Verifikasi Pembayaran
          </h2>
          <p className="mt-0.5 text-sm text-[#5A655D]">
            Klik tombol <strong>Cek Struk</strong> untuk melihat foto bukti
            transfer terproteksi dan menetapkan keputusan verifikasi.
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14">
            <Loader2 className="h-7 w-7 animate-spin text-[#1E4D2B]" />
            <p className="text-sm font-medium text-[#5A655D]">
              Memuat antrean verifikasi pembayaran...
            </p>
          </div>
        ) : filteredPayments.length === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/60 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <h3 className="font-display mt-3 text-lg font-bold tracking-tight text-[#18221B]">
              {searchQuery.trim()
                ? 'Tidak Ada Pembayaran yang Cocok'
                : 'Belum Ada Bukti Pembayaran Menunggu Verifikasi'}
            </h3>
            <p className="mt-1 max-w-md text-sm text-[#5A655D]">
              {searchQuery.trim()
                ? 'Coba kata kunci lain untuk mencari kode pesanan atau nama pembeli.'
                : 'Seluruh pembayaran saat ini sudah diverifikasi. Bukti transfer baru yang diunggah pembeli akan langsung tampil di tabel ini.'}
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6E1D6] text-[11px] font-bold uppercase tracking-wider text-[#5A655D]">
                  <th className="py-3 pr-4">ID Pesanan / Pembayaran</th>
                  <th className="py-3 pr-4">Pembeli</th>
                  <th className="py-3 pr-4">Daftar Komoditas</th>
                  <th className="py-3 pr-4">Total Transfer</th>
                  <th className="py-3 pr-4">Waktu Unggah</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E1D6]/70">
                {filteredPayments.map((payment) => {
                  const paymentOrderMeta = getSyncedOrder(payment.orderId);
                  const shippingInfo = parseOrderShipping(paymentOrderMeta?.shippingAddress || payment.order?.shippingAddress);
                  const isDelivery = paymentOrderMeta?.deliveryMethod === 'DELIVERY' || shippingInfo.method === 'DELIVERY';
                  const financials = resolveOrderFinancials(payment, paymentOrderMeta);
                  const items = payment.order?.items || [];
                  const itemsSummary = items
                    .map(
                      (item) =>
                        `${item.product?.name || 'Produk'} ×${item.quantity}`,
                    )
                    .join(', ');
                  const farmerMeta = resolvePaymentFarmerMeta(payment);

                  return (
                    <tr
                      key={payment.id}
                      className="transition-colors hover:bg-[#F7F4EE]/60"
                    >
                      <td className="py-4 pr-4 tabular-nums">
                        <p className="font-bold text-[#18221B]">
                          {formatOrderCode(payment.orderId)}
                        </p>
                        <p
                          className="max-w-[140px] truncate text-[11px] text-[#5A655D]"
                          title={payment.id}
                        >
                          Pay: {payment.id}
                        </p>
                      </td>
                      <td className="py-4 pr-4">
                        <p className="font-semibold text-[#18221B]">
                          {payment.order?.customer?.name || 'Pembeli'}
                        </p>
                        <p className="text-xs text-[#5A655D]">
                          {payment.order?.customer?.email || '-'}
                        </p>
                        <span className="mt-1 inline-flex rounded-full border border-[#1E4D2B]/15 bg-[#EBF2EC] px-2 py-0.5 text-[10px] font-bold text-[#1E4D2B]">{isDelivery ? 'Diantar ke Alamat' : 'Ambil di Kebun'}</span>
                      </td>
                      <td className="max-w-[240px] py-4 pr-4">
                        <p
                          className="truncate font-medium text-[#18221B]"
                          title={itemsSummary}
                        >
                          {itemsSummary || 'Pesanan Komoditas'}
                        </p>
                        {farmerMeta.farmName && (
                          <p className="truncate text-xs text-[#5A655D]">
                            {farmerMeta.farmName}
                          </p>
                        )}
                      </td>
                      <td className="py-4 pr-4 tabular-nums">
                        <p className="font-bold text-[#18221B]">
                          {formatRupiah(
                            payment.amount || payment.order?.totalAmount,
                          )}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-[#5A655D]">
                          Subtotal {formatRupiah(financials.subtotal)} + Ongkir{' '}
                          {formatRupiah(financials.shippingFee)} + Layanan{' '}
                          {formatRupiah(financials.serviceFee)}
                        </p>
                      </td>
                      <td className="py-4 pr-4 text-xs text-[#5A655D] tabular-nums">
                        {formatDateTimeId(payment.createdAt)}
                      </td>
                      <td className="py-4 pr-4">
                        <span className="inline-flex items-center rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-3 py-1 text-xs font-semibold text-[#1E4D2B]">
                          Menunggu Verifikasi
                        </span>
                      </td>
                      <td className="py-4 text-right">
                        <button
                          type="button"
                          onClick={() => openProofModal(payment)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20]"
                        >
                          <FileImage className="h-3.5 w-3.5" />
                          Cek Struk
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-8 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
        <div className="border-b border-[#E6E1D6] pb-4">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-[#18221B]">
            Riwayat Verifikasi Pembayaran Terbaru
          </h2>
          <p className="mt-0.5 text-sm text-[#5A655D]">
            Catatan verifikasi pembayaran yang telah diputuskan pada sesi
            perangkat ini.
          </p>
        </div>

        {verifyHistory.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/60 px-6 py-10 text-center">
            <p className="text-sm font-semibold text-[#18221B]">
              Belum ada riwayat verifikasi pembayaran.
            </p>
            <p className="mt-1 text-xs text-[#5A655D]">
              Keputusan persetujuan maupun penolakan struk transfer akan
              otomatis tercatat di sini.
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6E1D6] text-[11px] font-bold uppercase tracking-wider text-[#5A655D]">
                  <th className="py-3 pr-4">Tanggal &amp; Waktu</th>
                  <th className="py-3 pr-4">Kode Pesanan</th>
                  <th className="py-3 pr-4">Pembeli &amp; Nominal</th>
                  <th className="py-3 pr-4">Keputusan Verifikasi</th>
                  <th className="py-3 pr-4">Alasan / Catatan</th>
                  <th className="py-3">Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E1D6]/70">
                {verifyHistory.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F7F4EE]/50">
                    <td className="py-3 pr-4 text-xs text-[#5A655D] tabular-nums">
                      {formatDateTimeId(log.timestamp)}
                    </td>
                    <td className="py-3 pr-4 font-bold text-[#18221B] tabular-nums">
                      {formatOrderCode(log.orderId)}
                    </td>
                    <td className="py-3 pr-4 font-medium text-[#18221B] tabular-nums">
                      {log.customerName} · {formatRupiah(log.amount)}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-bold ${
                          log.decision === 'APPROVED'
                            ? 'border border-[#1E4D2B]/20 bg-[#EBF2EC] text-[#1E4D2B]'
                            : 'border border-red-200 bg-red-50 text-red-700'
                        }`}
                      >
                        {log.decision === 'APPROVED'
                          ? 'Valid (Disetujui)'
                          : 'Ditolak'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#5A655D]">
                      {log.reason || '-'}
                    </td>
                    <td className="py-3 text-xs font-medium text-[#5A655D]">
                      {log.adminName || 'Admin Tanamin'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedPayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18221B]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="proof-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submittingAction) {
              closeProofModal();
            }
          }}
        >
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-[#E6E1D6] bg-white shadow-lg">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E6E1D6] bg-white px-6 py-4">
              <div>
                <h2
                  id="proof-modal-title"
                  className="font-display text-xl font-extrabold tracking-tight text-[#18221B]"
                >
                  Cek Bukti Transfer &amp; Verifikasi
                </h2>
                <p className="mt-0.5 text-xs text-[#5A655D] tabular-nums">
                  Pesanan {formatOrderCode(selectedPayment.orderId)} · ID Bayar{' '}
                  {selectedPayment.id}
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(submittingAction)}
                onClick={closeProofModal}
                className="rounded-xl border border-[#E6E1D6] p-2 text-[#5A655D] transition-colors hover:bg-[#F7F4EE] hover:text-[#18221B]"
                aria-label="Tutup modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold tracking-tight text-[#18221B]">
                    Lampiran Struk Transfer
                  </h3>
                  {proofUrl && (
                    <a
                      href={proofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#1E4D2B] hover:underline"
                    >
                      Buka Ukuran Penuh
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                <div className="mt-2.5 flex min-h-[340px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-[#E6E1D6] bg-[#EAE5DC] p-3">
                  {proofLoading ? (
                    <div className="flex flex-col items-center gap-3 py-10 text-center">
                      <Loader2 className="h-8 w-8 animate-spin text-[#1E4D2B]" />
                      <p className="text-xs font-semibold text-[#5A655D]">
                        Mengunduh bukti transfer secara aman...
                      </p>
                    </div>
                  ) : proofError ? (
                    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-red-600 shadow-2xs">
                        <ShieldAlert className="h-6 w-6" />
                      </span>
                      <p className="text-sm font-bold text-[#18221B]">
                        Gambar Struk Gagal Dimuat
                      </p>
                      <p className="max-w-xs text-xs leading-relaxed text-[#5A655D]">
                        {proofError}
                      </p>
                      <button
                        type="button"
                        onClick={() => loadProofImage(selectedPayment.id)}
                        className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-[#1E4D2B] bg-white px-4 py-1.5 text-xs font-bold text-[#1E4D2B] hover:bg-[#EBF2EC]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Coba Muat Ulang
                      </button>
                    </div>
                  ) : proofUrl ? (
                    <img
                      src={proofUrl}
                      alt={`Bukti transfer pesanan ${formatOrderCode(selectedPayment.orderId)}`}
                      className="max-h-[420px] w-full rounded-xl object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 py-10 text-center text-[#5A655D]">
                      <FileImage className="h-8 w-8 opacity-60" />
                      <p className="text-xs font-medium">
                        Pratinjau bukti transfer tidak tersedia.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col justify-between gap-5 lg:col-span-6">
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/70 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#5A655D]">
                      Nominal Wajib Diterima
                    </p>
                    <p className="font-display mt-1 text-2xl font-extrabold tracking-tight text-[#1E4D2B] tabular-nums">
                      {formatRupiah(
                        selectedPayment.amount ||
                          selectedPayment.order?.totalAmount,
                      )}
                    </p>
                    <p className="mt-1 text-xs text-[#5A655D] tabular-nums">
                      Diunggah pada{' '}
                      {formatDateTimeId(selectedPayment.createdAt)}
                    </p>
                    {selectedPaymentFinancials && (
                      <dl className="mt-3 space-y-1 border-t border-[#E6E1D6] pt-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2 text-[#5A655D]">
                          <dt>Subtotal Komoditas</dt>
                          <dd className="font-semibold text-[#18221B] tabular-nums">
                            {formatRupiah(selectedPaymentFinancials.subtotal)}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[#5A655D]">
                          <dt>
                            Biaya Ongkir
                            {selectedPaymentFinancials.method === 'DELIVERY'
                              ? selectedPaymentFinancials.distanceKm !== null &&
                                !selectedPaymentFinancials.isEstimatedFlat
                                ? ` (${selectedPaymentFinancials.distanceKm} km)`
                                : selectedPaymentFinancials.shippingFee > 0
                                  ? ' (Estimasi Flat)'
                                  : ''
                              : ' (Ambil di Kebun)'}
                          </dt>
                          <dd
                            className={`font-semibold tabular-nums ${
                              selectedPaymentFinancials.method !== 'DELIVERY'
                                ? 'text-[#1E4D2B]'
                                : 'text-[#18221B]'
                            }`}
                          >
                            {selectedPaymentFinancials.method !== 'DELIVERY'
                              ? 'Gratis'
                              : formatRupiah(
                                  selectedPaymentFinancials.shippingFee,
                                )}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[#5A655D]">
                          <dt>Biaya Layanan</dt>
                          <dd className="font-semibold text-[#18221B] tabular-nums">
                            {formatRupiah(selectedPaymentFinancials.serviceFee)}
                          </dd>
                        </div>
                      </dl>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[#E6E1D6] bg-white p-4">
                    <h3 className="font-display text-sm font-bold tracking-tight text-[#18221B]">
                      Rincian Pemesan &amp; Komoditas
                    </h3>
                    <dl className="mt-3 space-y-2 text-xs">
                      <div className="flex justify-between gap-3">
                        <dt className="text-[#5A655D]">Nama Pembeli</dt>
                        <dd className="text-right font-bold text-[#18221B]">
                          {selectedPayment.order?.customer?.name || '-'}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-[#5A655D]">Email</dt>
                        <dd className="text-right font-medium text-[#18221B]">
                          {selectedPayment.order?.customer?.email || '-'}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-[#5A655D]">ID Order</dt>
                        <dd className="text-right font-semibold text-[#18221B] tabular-nums">
                          {selectedPayment.orderId}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-3 border-t border-[#E6E1D6] pt-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#5A655D]">
                        Item Pesanan
                      </p>
                      <ul className="mt-2 space-y-1.5 text-xs">
                        {(selectedPayment.order?.items || []).length === 0 ? (
                          <li className="text-[#5A655D]">
                            Tidak ada rincian item.
                          </li>
                        ) : (
                          selectedPayment.order.items.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-center justify-between gap-3"
                            >
                              <span className="font-medium text-[#18221B]">
                                {item.product?.name || 'Komoditas'} ×{' '}
                                <span className="tabular-nums">
                                  {item.quantity}
                                </span>
                              </span>
                              <span className="font-bold text-[#18221B] tabular-nums">
                                {formatRupiah(item.subtotal)}
                              </span>
                            </li>
                          ))
                        )}
                      </ul>
                    </div>
                  </div>
                </div>

                {actionError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{actionError}</span>
                  </div>
                )}

                {!showRejectForm ? (
                  <div className="space-y-2.5 border-t border-[#E6E1D6] pt-4">
                    <button
                      type="button"
                      disabled={Boolean(submittingAction)}
                      onClick={handleApprovePayment}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[#1E4D2B] px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#163A20] disabled:cursor-not-allowed disabled:opacity-65"
                    >
                      {submittingAction === 'APPROVED' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" />
                      )}
                      {submittingAction === 'APPROVED'
                        ? 'Menyetujui Pembayaran...'
                        : 'Setujui Pembayaran'}
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(submittingAction)}
                      onClick={() => {
                        setShowRejectForm(true);
                        setActionError('');
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-full border border-red-200 bg-red-50 px-5 py-2.5 text-sm font-bold text-red-700 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-65"
                    >
                      <XCircle className="h-4 w-4" />
                      Tolak Pembayaran
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleRejectPayment}
                    className="space-y-3 rounded-2xl border border-red-200 bg-red-50/60 p-4"
                  >
                    <div>
                      <label
                        htmlFor="rejection-reason"
                        className="block text-xs font-bold text-red-800"
                      >
                        Alasan Penolakan (Wajib)
                      </label>
                      <textarea
                        id="rejection-reason"
                        rows={3}
                        required
                        value={rejectionReason}
                        onChange={(e) => {
                          setRejectionReason(e.target.value);
                          if (actionError) setActionError('');
                        }}
                        placeholder="Contoh: Nominal transfer tidak sesuai atau foto struk buram..."
                        className="mt-1.5 w-full rounded-xl border border-red-200 bg-white px-3.5 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/65 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-200"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_REJECTION_REASONS.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => {
                            setRejectionReason(suggestion);
                            if (actionError) setActionError('');
                          }}
                          className="rounded-full border border-red-200 bg-white px-2.5 py-1 text-[11px] font-medium text-red-700 transition-colors hover:bg-red-100"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={Boolean(submittingAction)}
                        onClick={() => {
                          setShowRejectForm(false);
                          setActionError('');
                        }}
                        className="rounded-full border border-[#E6E1D6] bg-white px-4 py-2 text-xs font-bold text-[#5A655D] hover:bg-[#F7F4EE]"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={Boolean(submittingAction)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-65"
                      >
                        {submittingAction === 'REJECTED' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        {submittingAction === 'REJECTED'
                          ? 'Mengirim Penolakan...'
                          : 'Kirim Penolakan'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
