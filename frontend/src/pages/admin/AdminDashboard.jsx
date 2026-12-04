import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { formatRupiah } from '../../utils/productHelpers';
import {
  computeEscrowMetrics,
  formatDateTimeId,
  formatOrderCode,
  formatTodayLongId,
  loadAdminPayouts,
} from '../../utils/adminHelpers';
import { syncProductOwnersFromAdminStock } from '../../utils/ownershipSync';
import {
  linkProductToFarmer,
  saveFarmLocation,
} from '../../utils/locationSync';

export default function AdminDashboard() {
  const { user } = useAuth();

  const [pendingFarmers, setPendingFarmers] = useState([]);
  const [pendingProducts, setPendingProducts] = useState([]);
  const [pendingPayments, setPendingPayments] = useState([]);
  const [payouts, setPayouts] = useState(() => loadAdminPayouts());
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const todayLabel = useMemo(() => formatTodayLongId(), []);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError('');
    setPayouts(loadAdminPayouts());

    try {
      const [farmersRes, productsRes, paymentsRes, stockRes] =
        await Promise.all([
          api.get('/admin/farmers/pending'),
          api.get('/admin/products/pending'),
          api.get('/admin/payments/pending'),
          api.get('/admin/products/stock').catch(() => ({ data: { data: [] } })),
        ]);

      setPendingFarmers(
        Array.isArray(farmersRes.data?.data) ? farmersRes.data.data : [],
      );
      setPendingProducts(
        Array.isArray(productsRes.data?.data) ? productsRes.data.data : [],
      );
      setPendingPayments(
        Array.isArray(paymentsRes.data?.data) ? paymentsRes.data.data : [],
      );

      const stockList = Array.isArray(stockRes.data?.data)
        ? stockRes.data.data
        : [];
      if (stockList.length > 0) {
        syncProductOwnersFromAdminStock(stockList);
        stockList.forEach((product) => {
          if (!product?.farmer) return;
          saveFarmLocation({
            farmerId: product.farmer.user?.id || null,
            farmerProfileId: product.farmer.id || product.farmerId,
            email: product.farmer.user?.email || '',
            farmerName: product.farmer.user?.name || '',
            farmName: product.farmer.farmName || '',
            address: product.farmer.location || '',
          });
          linkProductToFarmer({
            productId: product.id,
            productName: product.name,
            farmerId: product.farmer.user?.id || null,
            farmerProfileId: product.farmer.id || product.farmerId,
            email: product.farmer.user?.email || '',
            farmerName: product.farmer.user?.name || '',
            farmName: product.farmer.farmName || '',
            address: product.farmer.location || '',
          });
        });
      }
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'Gagal memuat ringkasan operasional dari server.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const escrowMetrics = useMemo(
    () => computeEscrowMetrics(pendingPayments, payouts),
    [pendingPayments, payouts],
  );

  const totalPendingApprovals = pendingFarmers.length + pendingProducts.length;

  const recentPayments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const sorted = [...pendingPayments].sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
    );
    const filtered = !query
      ? sorted
      : sorted.filter((payment) => {
          const customerName = payment.order?.customer?.name?.toLowerCase() || '';
          const orderCode = formatOrderCode(payment.orderId).toLowerCase();
          const rawOrderId = String(payment.orderId || '').toLowerCase();
          const itemsText = (payment.order?.items || [])
            .map((item) => item.product?.name || '')
            .join(' ')
            .toLowerCase();

          return (
            customerName.includes(query) ||
            orderCode.includes(query) ||
            rawOrderId.includes(query) ||
            itemsText.includes(query)
          );
        });
    return filtered.slice(0, 5);
  }, [pendingPayments, searchQuery]);

  const quickActions = [
    {
      title: 'Persetujuan Petani & Produk',
      description:
        'Verifikasi pendaftaran mitra petani baru dan kurasi produk sebelum tayang di katalog.',
      to: '/admin/approvals',
      badgeCount: totalPendingApprovals,
      badgeLabel:
        totalPendingApprovals > 0
          ? `${totalPendingApprovals} menunggu`
          : 'Tidak ada antrean',
      icon: ClipboardCheck,
      cta: 'Buka Persetujuan',
    },
    {
      title: 'Verifikasi Pembayaran Escrow',
      description:
        'Periksa bukti transfer pembeli secara manual dan cocokkan dengan mutasi rekening penampung.',
      to: '/admin/payments',
      badgeCount: pendingPayments.length,
      badgeLabel:
        pendingPayments.length > 0
          ? `${pendingPayments.length} menunggu`
          : 'Tidak ada antrean',
      icon: CreditCard,
      cta: 'Verifikasi Pembayaran',
    },
    {
      title: 'Pencairan Dana (Payout)',
      description:
        'Proses transfer dana hasil panen dari rekening escrow TANAMIN ke rekening mitra petani.',
      to: '/admin/payouts',
      badgeCount: escrowMetrics.readyPayoutCount,
      badgeLabel:
        escrowMetrics.readyPayoutCount > 0
          ? `${escrowMetrics.readyPayoutCount} siap transfer`
          : 'Tidak ada antrean',
      icon: Banknote,
      cta: 'Kelola Payout',
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="relative isolate overflow-hidden rounded-3xl border border-[#1E4D2B] bg-[#1E4D2B] p-6 text-white shadow-xs sm:p-8">
        <img
          src="/images/hero-farmer.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-[82%_center] sm:object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#163A20]/95 via-[#1E4D2B]/82 to-[#1E4D2B]/60" />
        <div className="relative z-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#EBF2EC]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Administrator TANAMIN
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/90 tabular-nums">
                <Calendar className="h-3.5 w-3.5" />
                {todayLabel}
              </span>
            </div>
            <h1 className="font-display mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Selamat Datang, {user?.name || 'Admin Tanamin'}!
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#EBF2EC]/90">
              Ringkasan operasional TANAMIN hari ini: kelola persetujuan mitra
              petani, kurasi produk, verifikasi pembayaran escrow, dan pencairan
              dana secara transparan.
            </p>
          </div>
          <button
            type="button"
            onClick={loadDashboardData}
            disabled={loading}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#1E4D2B] shadow-2xs transition-colors hover:bg-[#EBF2EC] disabled:opacity-70"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Segarkan Data
          </button>
        </div>
      </div>

      <div className="relative mt-6">
        <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#5A655D]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari kode pesanan, nama pembeli, atau komoditas pada antrean pembayaran..."
          className="w-full rounded-2xl border border-[#E6E1D6] bg-white py-3 pr-4 pl-11 text-sm text-[#18221B] placeholder:text-[#5A655D]/70 shadow-2xs focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadDashboardData}
            className="shrink-0 rounded-full border border-red-200 bg-white px-3.5 py-1 text-xs font-bold text-red-700 hover:bg-red-100"
          >
            Coba Lagi
          </button>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            <ClipboardCheck className="h-4 w-4 text-[#5A655D]" />
          </div>
          <p className="font-display mt-3 text-3xl font-extrabold tracking-tight text-[#18221B] tabular-nums">
            {loading ? '—' : totalPendingApprovals}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#5A655D]">
            Menunggu Persetujuan
          </p>
          <p className="mt-2 text-[11px] text-[#5A655D] tabular-nums">
            {loading
              ? 'Memuat...'
              : `${pendingFarmers.length} akun petani · ${pendingProducts.length} produk`}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            <CreditCard className="h-4 w-4 text-[#5A655D]" />
          </div>
          <p className="font-display mt-3 text-3xl font-extrabold tracking-tight text-[#18221B] tabular-nums">
            {loading ? '—' : pendingPayments.length}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#5A655D]">
            Menunggu Verifikasi Bayar
          </p>
          <p className="mt-2 text-[11px] text-[#5A655D]">
            Bukti transfer perlu diperiksa admin
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="h-2.5 w-2.5 rounded-full bg-[#1E4D2B]" />
            <Banknote className="h-4 w-4 text-[#5A655D]" />
          </div>
          <p className="font-display mt-3 text-3xl font-extrabold tracking-tight text-[#18221B] tabular-nums">
            {escrowMetrics.readyPayoutCount}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#5A655D]">
            Siap Payout
          </p>
          <p className="mt-2 text-[11px] text-[#5A655D] tabular-nums">
            {escrowMetrics.transferredPayoutCount} pencairan selesai dicatat
          </p>
        </div>

        <div className="rounded-2xl border-2 border-[#1E4D2B] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#1E4D2B]">
              Total Dana Escrow
            </span>
            <Wallet className="h-4 w-4 text-[#1E4D2B]" />
          </div>
          <p className="font-display mt-3 text-2xl font-extrabold tracking-tight text-[#18221B] tabular-nums sm:text-[26px]">
            {loading ? '—' : formatRupiah(escrowMetrics.totalEscrowAmount)}
          </p>
          <p className="mt-2 text-[11px] text-[#5A655D]">
            Dana tertahan &amp; menunggu verifikasi
          </p>
        </div>
      </div>

      <section className="mt-8" aria-labelledby="quick-actions-heading">
        <div className="flex items-center justify-between">
          <div>
            <h2
              id="quick-actions-heading"
              className="font-display text-xl font-extrabold tracking-tight text-[#18221B]"
            >
              Tindakan Cepat
            </h2>
            <p className="mt-0.5 text-sm text-[#5A655D]">
              Akses langsung ke modul operasional utama TANAMIN.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {quickActions.map((action) => {
            const IconComponent = action.icon;
            return (
              <Link
                key={action.to}
                to={action.to}
                className="group flex flex-col justify-between rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs transition-all hover:border-[#1E4D2B]/50 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B] transition-colors group-hover:bg-[#1E4D2B] group-hover:text-white">
                      <IconComponent className="h-5 w-5" />
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
                        action.badgeCount > 0
                          ? 'bg-[#1E4D2B] text-white'
                          : 'border border-[#E6E1D6] bg-[#F7F4EE] text-[#5A655D]'
                      }`}
                    >
                      {action.badgeLabel}
                    </span>
                  </div>
                  <h3 className="font-display mt-4 text-lg font-bold tracking-tight text-[#18221B]">
                    {action.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#5A655D]">
                    {action.description}
                  </p>
                </div>

                <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-[#1E4D2B] group-hover:text-[#163A20]">
                  <span>{action.cta}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section
        className="mt-8 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs"
        aria-labelledby="recent-payments-heading"
      >
        <div className="flex flex-col justify-between gap-3 border-b border-[#E6E1D6] pb-4 sm:flex-row sm:items-center">
          <div>
            <h2
              id="recent-payments-heading"
              className="font-display text-xl font-extrabold tracking-tight text-[#18221B]"
            >
              Antrean Verifikasi Pembayaran Terbaru
            </h2>
            <p className="mt-0.5 text-sm text-[#5A655D]">
              Menampilkan maksimal 5 bukti transfer terbaru yang menunggu
              validasi admin.
            </p>
          </div>
          <Link
            to="/admin/payments"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1E4D2B] hover:text-[#163A20]"
          >
            Lihat Semua Pembayaran
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14">
            <Loader2 className="h-7 w-7 animate-spin text-[#1E4D2B]" />
            <p className="text-sm font-medium text-[#5A655D]">
              Memuat antrean verifikasi pembayaran...
            </p>
          </div>
        ) : recentPayments.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/60 px-6 py-12 text-center mt-5">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <h3 className="font-display mt-3 text-base font-bold tracking-tight text-[#18221B]">
              {searchQuery.trim()
                ? 'Tidak Ada Pembayaran yang Cocok'
                : 'Belum Ada Antrean Verifikasi Pembayaran'}
            </h3>
            <p className="mt-1 max-w-md text-sm text-[#5A655D]">
              {searchQuery.trim()
                ? 'Coba kata kunci pencarian lain untuk menemukan kode pesanan atau nama pembeli.'
                : 'Saat pembeli mengunggah bukti transfer untuk pesanan baru, antrean verifikasi akan otomatis muncul di sini.'}
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6E1D6] text-[11px] font-bold uppercase tracking-wider text-[#5A655D]">
                  <th className="py-3 pr-4">Kode Pesanan</th>
                  <th className="py-3 pr-4">Pembeli</th>
                  <th className="py-3 pr-4">Daftar Komoditas</th>
                  <th className="py-3 pr-4">Total Bayar</th>
                  <th className="py-3 pr-4">Waktu Unggah</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E1D6]/70">
                {recentPayments.map((payment) => {
                  const itemsSummary = (payment.order?.items || [])
                    .map(
                      (item) =>
                        `${item.product?.name || 'Produk'} ×${item.quantity}`,
                    )
                    .join(', ');

                  return (
                    <tr
                      key={payment.id}
                      className="transition-colors hover:bg-[#F7F4EE]/60"
                    >
                      <td className="py-3.5 pr-4 font-bold text-[#18221B] tabular-nums">
                        {formatOrderCode(payment.orderId)}
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-[#18221B]">
                          {payment.order?.customer?.name || 'Pembeli'}
                        </p>
                        <p className="text-xs text-[#5A655D]">
                          {payment.order?.customer?.email || '-'}
                        </p>
                      </td>
                      <td className="max-w-[220px] py-3.5 pr-4 text-[#5A655D]">
                        <p className="truncate" title={itemsSummary}>
                          {itemsSummary || 'Komoditas Pertanian'}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4 font-bold text-[#18221B] tabular-nums">
                        {formatRupiah(
                          payment.amount || payment.order?.totalAmount,
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-[#5A655D] tabular-nums">
                        {formatDateTimeId(payment.createdAt)}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span className="inline-flex items-center rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-3 py-1 text-xs font-semibold text-[#1E4D2B]">
                          Menunggu Verifikasi
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <Link
                          to={`/admin/payments?inspect=${encodeURIComponent(payment.id)}`}
                          className="inline-flex items-center justify-center rounded-full bg-[#1E4D2B] px-4 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#163A20]"
                        >
                          Cek Struk
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
