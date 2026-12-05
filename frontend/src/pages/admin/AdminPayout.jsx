import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FileImage,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { formatRupiah } from '../../utils/productHelpers';
import {
  ADMIN_PAYOUTS_KEY,
  formatDateTimeId,
  formatOrderCode,
  loadAdminPayouts,
  markPayoutTransferred,
  resolveFarmerBankInfo,
  scanLocalFarmerBankProfiles,
} from '../../utils/adminHelpers';
import { SYNCED_ORDERS_KEY } from '../../utils/locationSync';
import {
  ORDER_FEES_STORAGE_KEY,
  ORDER_FEES_UPDATED_EVENT,
  ORDER_SYNC_UPDATED_EVENT,
  getSyncedOrder,
  resolveOrderFinancials,
} from '../../utils/orderSync';

const PAYOUT_TABS = [
  { key: 'ALL', label: 'Semua Transaksi' },
  { key: 'READY', label: 'Siap Payout' },
  { key: 'TRANSFERRED', label: 'Sudah Dicairkan' },
];

const BANK_OPTIONS = ['BCA', 'BRI', 'BNI', 'Mandiri', 'BSI'];

export default function AdminPayout() {
  const proofInputRef = useRef(null);

  const [payouts, setPayouts] = useState(() => loadAdminPayouts());
  const [localFarmerProfiles, setLocalFarmerProfiles] = useState(() =>
    scanLocalFarmerBankProfiles(),
  );
  const [activeTab, setActiveTab] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState(null);

  const [selectedPayout, setSelectedPayout] = useState(null);
  const [bankName, setBankName] = useState('BCA');
  const [bankAccount, setBankAccount] = useState('');
  const [bankHolder, setBankHolder] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [transferProofPreview, setTransferProofPreview] = useState('');
  const [copiedAccount, setCopiedAccount] = useState(false);

  const [previewProofItem, setPreviewProofItem] = useState(null);

  const showToast = useCallback((message) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshLocalState = useCallback(() => {
    setPayouts(loadAdminPayouts());
    setLocalFarmerProfiles(scanLocalFarmerBankProfiles());
  }, []);

  useEffect(() => {
    refreshLocalState();
    const onStorage = (event) => {
      if (
        !event.key ||
        event.key === ADMIN_PAYOUTS_KEY ||
        event.key === SYNCED_ORDERS_KEY ||
        event.key === ORDER_FEES_STORAGE_KEY
      ) {
        refreshLocalState();
      }
    };
    window.addEventListener(ORDER_SYNC_UPDATED_EVENT, refreshLocalState);
    window.addEventListener(ORDER_FEES_UPDATED_EVENT, refreshLocalState);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ORDER_SYNC_UPDATED_EVENT, refreshLocalState);
      window.removeEventListener(ORDER_FEES_UPDATED_EVENT, refreshLocalState);
      window.removeEventListener('storage', onStorage);
    };
  }, [refreshLocalState]);

  const enrichedPayouts = useMemo(
    () =>
      payouts.map((item) => {
        const synced = getSyncedOrder(item.orderId);
        const financials = resolveOrderFinancials(item, synced);
        const resolved = resolveFarmerBankInfo(item, localFarmerProfiles);
        return {
          ...item,
          bankName: resolved.bankName,
          bankAccount: resolved.bankAccount,
          bankHolder: resolved.bankHolder,
          farmName: resolved.farmName || item.farmName || 'Kebun Mitra',
          farmerName: resolved.farmerName || item.farmerName || 'Mitra Petani',
          matchedFromProfile: resolved.matchedFromProfile,
          deliveryMethod: financials.method,
          financials,
        };
      }),
    [payouts, localFarmerProfiles],
  );

  const readyQueue = useMemo(
    () => enrichedPayouts.filter((item) => item.status === 'READY'),
    [enrichedPayouts],
  );

  const transferredHistory = useMemo(
    () =>
      enrichedPayouts
        .filter((item) => item.status === 'TRANSFERRED')
        .sort(
          (a, b) =>
            new Date(b.transferredAt || b.createdAt || 0) -
            new Date(a.transferredAt || a.createdAt || 0),
        ),
    [enrichedPayouts],
  );

  const matchesSearch = useCallback(
    (item) => {
      const query = searchQuery.trim().toLowerCase();
      if (!query) return true;
      const haystack = [
        item.orderId,
        formatOrderCode(item.orderId),
        item.farmerName,
        item.farmName,
        item.bankName,
        item.bankAccount,
        item.bankHolder,
        item.itemsSummary,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    },
    [searchQuery],
  );

  const visibleReadyQueue = useMemo(
    () => readyQueue.filter(matchesSearch),
    [readyQueue, matchesSearch],
  );

  const visibleHistory = useMemo(
    () => transferredHistory.filter(matchesSearch),
    [transferredHistory, matchesSearch],
  );

  const totalReadyAmount = useMemo(
    () =>
      readyQueue.reduce(
        (sum, item) => sum + Number(item.financials?.farmerNetPayout ?? item.amount ?? 0),
        0,
      ),
    [readyQueue],
  );

  const totalTransferredAmount = useMemo(
    () =>
      transferredHistory.reduce(
        (sum, item) => sum + Number(item.financials?.farmerNetPayout ?? item.amount ?? 0),
        0,
      ),
    [transferredHistory],
  );

  const totalAdminRevenue = useMemo(
    () =>
      enrichedPayouts.reduce(
        (sum, item) => sum + Number(item.financials?.adminRevenue || 0),
        0,
      ),
    [enrichedPayouts],
  );

  const openPayoutModal = (item) => {
    setSelectedPayout(item);
    setBankName(item.bankName || 'BCA');
    setBankAccount(item.bankAccount || '');
    setBankHolder(item.bankHolder || item.farmerName || '');
    setTransferNote('');
    setTransferProofPreview('');
    setCopiedAccount(false);
  };

  const closePayoutModal = () => {
    setSelectedPayout(null);
    setTransferProofPreview('');
    setTransferNote('');
    setCopiedAccount(false);
  };

  const handleCopyAccount = async () => {
    if (!bankAccount) return;
    try {
      await navigator.clipboard.writeText(bankAccount);
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
    }
  };

  const handleProofFileChange = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setTransferProofPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmTransfer = (event) => {
    event.preventDefault();
    if (!selectedPayout) return;

    const updated = markPayoutTransferred(selectedPayout.id, {
      bankName: bankName.trim(),
      bankAccount: bankAccount.trim(),
      bankHolder: bankHolder.trim(),
      transferProofPreview,
      transferNote: transferNote.trim(),
    });

    setPayouts(updated);
    const code = formatOrderCode(selectedPayout.orderId);
    const farmer = selectedPayout.farmerName;
    closePayoutModal();
    showToast(
      `Pencairan dana untuk pesanan ${code} (${farmer}) berhasil ditandai sebagai Selesai Ditransfer.`,
    );
  };

  const showReadySection = activeTab === 'ALL' || activeTab === 'READY';
  const showHistorySection = activeTab === 'ALL' || activeTab === 'TRANSFERRED';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {toast && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 flex max-w-md items-start gap-3 rounded-2xl border border-[#1E4D2B] bg-[#1E4D2B] px-5 py-4 text-sm text-white shadow-md"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#EBF2EC]" />
          <p className="font-medium leading-relaxed">{toast}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 rounded-lg p-0.5 text-white/80 hover:bg-white/15"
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
              <Banknote className="h-3.5 w-3.5" />
              Payout Escrow Manual
            </span>
            <h1 className="font-display mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Pencairan Dana Petani (Payout Escrow)
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#EBF2EC]/90">
              Transfer dana hasil penjualan dari rekening escrow TANAMIN ke
              rekening bank mitra petani secara transparan dan tercatat.
            </p>
          </div>
          <button
            type="button"
            onClick={refreshLocalState}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#1E4D2B] transition-colors hover:bg-[#EBF2EC]"
          >
            <RefreshCw className="h-4 w-4" />
            Sinkronkan Data
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-[#5A655D]">
            Antrean Siap Payout
          </p>
          <p className="font-display mt-2 text-3xl font-extrabold tracking-tight text-[#18221B] tabular-nums">
            {readyQueue.length}
          </p>
          <p className="mt-1 text-[11px] text-[#5A655D]">
            Pesanan menunggu transfer ke petani
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-[#5A655D]">
            Sudah Dicairkan
          </p>
          <p className="font-display mt-2 text-3xl font-extrabold tracking-tight text-[#1E4D2B] tabular-nums">
            {transferredHistory.length}
          </p>
          <p className="mt-1 text-[11px] text-[#5A655D]">
            Transaksi berstatus Selesai Ditransfer
          </p>
        </div>

        <div className="rounded-2xl border-2 border-[#1E4D2B] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#1E4D2B]">
              Nominal Siap Cair
            </p>
            <Wallet className="h-4 w-4 text-[#1E4D2B]" />
          </div>
          <p className="font-display mt-2 text-2xl font-extrabold tracking-tight text-[#18221B] tabular-nums">
            {formatRupiah(totalReadyAmount)}
          </p>
          <p className="mt-1 text-[11px] text-[#5A655D]">
            Dana di rekening penampung siap transfer
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E1D6] bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-[#5A655D]">
            Total Sudah Ditransfer
          </p>
          <p className="font-display mt-2 text-2xl font-extrabold tracking-tight text-[#18221B] tabular-nums">
            {formatRupiah(totalTransferredAmount)}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-[#1E4D2B] tabular-nums">
            Pendapatan Admin: {formatRupiah(totalAdminRevenue)}
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div
          className="inline-flex flex-wrap gap-2 rounded-2xl border border-[#E6E1D6] bg-white p-1.5 shadow-2xs"
          role="tablist"
          aria-label="Filter status pencairan dana"
        >
          {PAYOUT_TABS.map((tab) => {
            const count =
              tab.key === 'ALL'
                ? enrichedPayouts.length
                : tab.key === 'READY'
                  ? readyQueue.length
                  : transferredHistory.length;

            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
                  activeTab === tab.key
                    ? 'bg-[#1E4D2B] text-white shadow-2xs'
                    : 'text-[#5A655D] hover:bg-[#EBF2EC] hover:text-[#1E4D2B]'
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                    activeTab === tab.key
                      ? 'bg-white/20 text-white'
                      : 'bg-[#F7F4EE] text-[#18221B]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A655D]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode pesanan, petani, bank, atau rekening..."
            className="w-full rounded-xl border border-[#E6E1D6] bg-white py-2.5 pr-4 pl-10 text-sm text-[#18221B] placeholder:text-[#5A655D]/70 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15"
          />
        </div>
      </div>

      {showReadySection && (
        <section className="mt-6 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
          <div className="border-b border-[#E6E1D6] pb-4">
            <h2 className="font-display text-xl font-extrabold tracking-tight text-[#18221B]">
              Antrean Pencairan Dana (Siap Payout)
            </h2>
            <p className="mt-0.5 text-sm text-[#5A655D]">
              Daftar pesanan terverifikasi yang siap dicairkan ke rekening bank
              petani. Data rekening otomatis dibaca dari profil mitra bila
              tersedia.
            </p>
          </div>

          {visibleReadyQueue.length === 0 ? (
            <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/60 px-6 py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2EC] text-[#1E4D2B]">
                <Banknote className="h-6 w-6" />
              </span>
              <h3 className="font-display mt-3 text-lg font-bold tracking-tight text-[#18221B]">
                {searchQuery.trim()
                  ? 'Tidak Ada Antrean Payout yang Cocok'
                  : 'Belum Ada Antrean Pencairan Dana'}
              </h3>
              <p className="mt-1 max-w-md text-sm text-[#5A655D]">
                {searchQuery.trim()
                  ? 'Coba kata kunci pencarian lain untuk menemukan pesanan atau rekening petani.'
                  : 'Pesanan yang pembayarannya disetujui pada menu Verifikasi Pembayaran akan otomatis masuk ke antrean pencairan dana di sini.'}
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E6E1D6] text-[11px] font-bold uppercase tracking-wider text-[#5A655D]">
                    <th className="py-3 pr-4">ID Pesanan</th>
                    <th className="py-3 pr-4">Petani &amp; Kebun</th>
                    <th className="py-3 pr-4">Info Rekening Tujuan</th>
                    <th className="py-3 pr-4">Rincian &amp; Total Cair Petani</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1D6]/70">
                  {visibleReadyQueue.map((item) => {
                    const fin = item.financials;
                    const isDelivery = item.deliveryMethod === 'DELIVERY';
                    return (
                      <tr
                        key={item.id}
                        className="transition-colors hover:bg-[#F7F4EE]/60"
                      >
                        <td className="py-4 pr-4 tabular-nums">
                          <p className="font-bold text-[#18221B]">
                            {formatOrderCode(item.orderId)}
                          </p>
                          <p className="text-[11px] text-[#5A655D]">
                            {formatDateTimeId(item.createdAt)}
                          </p>
                          <span className="mt-1 inline-flex rounded-full border border-[#1E4D2B]/15 bg-[#EBF2EC] px-2 py-0.5 text-[10px] font-bold text-[#1E4D2B]">
                            {isDelivery ? 'Diantar ke Alamat' : 'Ambil di Kebun'}
                          </span>
                        </td>
                        <td className="py-4 pr-4">
                          <p className="font-semibold text-[#18221B]">
                            {item.farmerName}
                          </p>
                          <p className="text-xs text-[#5A655D]">{item.farmName}</p>
                          {item.itemsSummary && (
                            <p className="mt-0.5 max-w-[220px] truncate text-[11px] text-[#5A655D]">
                              {item.itemsSummary}
                            </p>
                          )}
                        </td>
                        <td className="py-4 pr-4 tabular-nums">
                          {item.bankAccount ? (
                            <div>
                              <p className="font-semibold text-[#18221B]">
                                {item.bankName || 'Bank'} · {item.bankAccount}
                              </p>
                              <p className="text-xs text-[#5A655D]">
                                a.n. {item.bankHolder || item.farmerName}
                              </p>
                            </div>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              Rekening belum diisi petani
                            </span>
                          )}
                        </td>
                        <td className="py-4 pr-4 tabular-nums">
                          <p className="font-display text-base font-extrabold text-[#18221B]">
                            {formatRupiah(fin.farmerNetPayout)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#5A655D]">
                            Escrow {formatRupiah(fin.grandTotal)} · Pot. Layanan{' '}
                            -{formatRupiah(fin.serviceFee)} · Komisi 3% -
                            {formatRupiah(fin.platformCommission)}
                          </p>
                          {(isDelivery || fin.shippingFee > 0) && (
                            <p className="text-[11px] font-medium text-[#1E4D2B]">
                              Penggantian Ongkir: +{formatRupiah(fin.shippingFee)}
                            </p>
                          )}
                          <span className="mt-1.5 inline-flex items-center rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-bold text-[#1E4D2B]">
                            Pendapatan Admin: {formatRupiah(fin.adminRevenue)}
                          </span>
                        </td>
                        <td className="py-4 pr-4">
                          <span className="inline-flex items-center rounded-full bg-[#1E4D2B]/12 px-3 py-1 text-xs font-bold text-[#1E4D2B]">
                            Siap Payout
                          </span>
                        </td>
                        <td className="py-4 text-right">
                          <button
                            type="button"
                            onClick={() => openPayoutModal(item)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#1E4D2B] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#163A20]"
                          >
                            Proses Payout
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
      )}

      {showHistorySection && (
        <section className="mt-8 rounded-3xl border border-[#E6E1D6] bg-white p-6 shadow-xs">
          <div className="border-b border-[#E6E1D6] pb-4">
            <h2 className="font-display text-xl font-extrabold tracking-tight text-[#18221B]">
              Riwayat Pencairan Dana Terbaru
            </h2>
            <p className="mt-0.5 text-sm text-[#5A655D]">
              Daftar transaksi yang telah selesai ditransfer ke rekening mitra
              petani.
            </p>
          </div>

          {visibleHistory.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-[#E6E1D6] bg-[#F7F4EE]/60 px-6 py-10 text-center">
              <p className="text-sm font-semibold text-[#18221B]">
                Belum ada riwayat pencairan dana.
              </p>
              <p className="mt-1 text-xs text-[#5A655D]">
                Setelah Anda mengonfirmasi transfer payout ke petani, riwayatnya
                akan tersimpan secara otomatis di sini.
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E6E1D6] text-[11px] font-bold uppercase tracking-wider text-[#5A655D]">
                    <th className="py-3 pr-4">Tanggal &amp; Waktu</th>
                    <th className="py-3 pr-4">ID Pesanan</th>
                    <th className="py-3 pr-4">Petani &amp; Bank Tujuan</th>
                    <th className="py-3 pr-4">Nominal Ditransfer</th>
                    <th className="py-3 pr-4">Status Payout</th>
                    <th className="py-3 text-right">Bukti</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1D6]/70">
                  {visibleHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F7F4EE]/50">
                      <td className="py-3.5 pr-4 text-xs text-[#5A655D] tabular-nums">
                        {formatDateTimeId(item.transferredAt || item.createdAt)}
                      </td>
                      <td className="py-3.5 pr-4 font-bold text-[#18221B] tabular-nums">
                        {formatOrderCode(item.orderId)}
                        <span className="mt-1 block w-fit rounded-full border border-[#1E4D2B]/15 bg-[#EBF2EC] px-2 py-0.5 text-[10px] font-bold text-[#1E4D2B]">
                          {item.deliveryMethod === 'DELIVERY'
                            ? 'Diantar ke Alamat'
                            : 'Ambil di Kebun'}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 tabular-nums">
                        <p className="font-semibold text-[#18221B]">
                          {item.farmerName}{' '}
                          {item.bankName ? `· ${item.bankName}` : ''}
                        </p>
                        <p className="text-xs text-[#5A655D]">
                          {item.bankAccount
                            ? `${item.bankAccount} (a.n. ${item.bankHolder || item.farmerName})`
                            : item.farmName}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4 tabular-nums">
                        <p className="font-bold text-[#18221B]">
                          {formatRupiah(item.financials.farmerNetPayout)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#5A655D]">
                          Escrow {formatRupiah(item.financials.grandTotal)}
                        </p>
                        <span className="mt-1 inline-flex items-center rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-2 py-0.5 text-[10px] font-bold text-[#1E4D2B]">
                          Pendapatan Admin:{' '}
                          {formatRupiah(item.financials.adminRevenue)}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4">
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#1E4D2B]/20 bg-[#EBF2EC] px-3 py-1 text-xs font-bold text-[#1E4D2B]">
                          <Check className="h-3.5 w-3.5" />
                          Selesai Ditransfer
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        {item.transferProofPreview ? (
                          <button
                            type="button"
                            onClick={() => setPreviewProofItem(item)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#E6E1D6] bg-white px-3 py-1 text-xs font-semibold text-[#1E4D2B] hover:bg-[#EBF2EC]"
                          >
                            <FileImage className="h-3.5 w-3.5" />
                            Lihat Bukti
                          </button>
                        ) : (
                          <span className="text-xs text-[#5A655D]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {selectedPayout && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18221B]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payout-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePayoutModal();
          }}
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#E6E1D6] bg-white shadow-lg">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E6E1D6] bg-white px-6 py-4">
              <div>
                <h2
                  id="payout-modal-title"
                  className="font-display text-xl font-extrabold tracking-tight text-[#18221B]"
                >
                  Konfirmasi Transfer Payout
                </h2>
                <p className="mt-0.5 text-xs text-[#5A655D] tabular-nums">
                  Pesanan {formatOrderCode(selectedPayout.orderId)} ·{' '}
                  {selectedPayout.farmerName}
                </p>
              </div>
              <button
                type="button"
                onClick={closePayoutModal}
                className="rounded-xl border border-[#E6E1D6] p-2 text-[#5A655D] hover:bg-[#F7F4EE] hover:text-[#18221B]"
                aria-label="Tutup modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmTransfer} className="space-y-5 p-6">
              <div className="rounded-2xl border border-[#1E4D2B]/25 bg-[#EBF2EC]/70 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#1E4D2B]">
                      Total Cair ke Rekening Petani
                    </p>
                    <p className="font-display mt-1 text-3xl font-extrabold tracking-tight text-[#18221B] tabular-nums">
                      {formatRupiah(selectedPayout.financials.farmerNetPayout)}
                    </p>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-[#1E4D2B] px-3 py-1 text-xs font-bold text-white tabular-nums">
                    Pendapatan Admin:{' '}
                    {formatRupiah(selectedPayout.financials.adminRevenue)}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#5A655D]">
                  Kebun: {selectedPayout.farmName} ·{' '}
                  {selectedPayout.itemsSummary}
                </p>

                <dl className="mt-4 space-y-1.5 border-t border-[#1E4D2B]/15 pt-3 text-xs">
                  <div className="flex items-center justify-between gap-2 text-[#18221B]">
                    <dt className="font-medium text-[#5A655D]">
                      Total Escrow Masuk
                    </dt>
                    <dd className="font-bold tabular-nums">
                      {formatRupiah(selectedPayout.financials.grandTotal)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#5A655D]">
                      Potongan Biaya Layanan (Admin)
                    </dt>
                    <dd className="font-semibold text-red-700 tabular-nums">
                      -{formatRupiah(selectedPayout.financials.serviceFee)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#5A655D]">
                      Potongan Komisi Platform 3% (Admin)
                    </dt>
                    <dd className="font-semibold text-red-700 tabular-nums">
                      -
                      {formatRupiah(
                        selectedPayout.financials.platformCommission,
                      )}
                    </dd>
                  </div>
                  {(selectedPayout.deliveryMethod === 'DELIVERY' ||
                    selectedPayout.financials.shippingFee > 0) && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#5A655D]">
                        Penggantian Ongkir ke Petani (diteruskan 100%)
                      </dt>
                      <dd className="font-semibold text-[#1E4D2B] tabular-nums">
                        {formatRupiah(selectedPayout.financials.shippingFee)}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 border-t border-[#1E4D2B]/15 pt-2 text-sm">
                    <dt className="font-extrabold text-[#18221B]">
                      Total Cair ke Rekening Petani
                    </dt>
                    <dd className="font-display font-extrabold text-[#1E4D2B] tabular-nums">
                      {formatRupiah(selectedPayout.financials.farmerNetPayout)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-2xl border border-[#E6E1D6] bg-[#F7F4EE]/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display flex items-center gap-2 text-sm font-bold tracking-tight text-[#18221B]">
                    <Building2 className="h-4 w-4 text-[#1E4D2B]" />
                    Rincian Rekening Tujuan Petani
                  </h3>
                  {bankAccount && (
                    <button
                      type="button"
                      onClick={handleCopyAccount}
                      className="inline-flex items-center gap-1 rounded-full border border-[#E6E1D6] bg-white px-3 py-1 text-[11px] font-bold text-[#1E4D2B] hover:bg-[#EBF2EC]"
                    >
                      {copiedAccount ? (
                        <>
                          <Check className="h-3 w-3" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Salin No. Rek
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="payout-bank"
                      className="block text-xs font-semibold text-[#5A655D]"
                    >
                      Nama Bank
                    </label>
                    <select
                      id="payout-bank"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E6E1D6] bg-white px-3 py-2 text-sm text-[#18221B] focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15"
                    >
                      {BANK_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="payout-account"
                      className="block text-xs font-semibold text-[#5A655D]"
                    >
                      Nomor Rekening
                    </label>
                    <input
                      id="payout-account"
                      type="text"
                      required
                      value={bankAccount}
                      onChange={(e) => setBankAccount(e.target.value)}
                      placeholder="Masukkan nomor rekening petani"
                      className="mt-1 w-full rounded-xl border border-[#E6E1D6] bg-white px-3 py-2 text-sm text-[#18221B] tabular-nums placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="payout-holder"
                      className="block text-xs font-semibold text-[#5A655D]"
                    >
                      Nama Pemilik Rekening
                    </label>
                    <input
                      id="payout-holder"
                      type="text"
                      required
                      value={bankHolder}
                      onChange={(e) => setBankHolder(e.target.value)}
                      placeholder="Nama sesuai buku tabungan petani"
                      className="mt-1 w-full rounded-xl border border-[#E6E1D6] bg-white px-3 py-2 text-sm text-[#18221B] placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#18221B]">
                  Unggah Bukti Transfer Admin ke Petani (Opsional)
                </label>
                <input
                  ref={proofInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    handleProofFileChange(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {transferProofPreview ? (
                  <div className="mt-2 overflow-hidden rounded-2xl border border-[#E6E1D6] bg-[#EAE5DC] p-3">
                    <img
                      src={transferProofPreview}
                      alt="Pratinjau bukti transfer payout"
                      className="max-h-52 w-full rounded-xl object-contain"
                    />
                    <div className="mt-2.5 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setTransferProofPreview('')}
                        className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-white px-3 py-1 text-xs font-bold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus Gambar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => proofInputRef.current?.click()}
                    className="mt-2 flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#1E4D2B]/40 bg-[#F7F4EE]/70 px-4 py-7 text-center transition-colors hover:bg-[#EBF2EC]/70"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#1E4D2B] shadow-2xs">
                      <Camera className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-bold text-[#18221B]">
                      Klik untuk memilih tangkapan layar bukti transfer
                    </span>
                    <span className="text-[11px] text-[#5A655D]">
                      Format JPG, PNG, atau WebP
                    </span>
                  </button>
                )}
              </div>

              <div>
                <label
                  htmlFor="payout-note"
                  className="block text-xs font-semibold text-[#5A655D]"
                >
                  Catatan Transfer (Opsional)
                </label>
                <input
                  id="payout-note"
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="Contoh: Transfer via BI-FAST berhasil"
                  className="mt-1 w-full rounded-xl border border-[#E6E1D6] bg-[#F7F4EE]/50 px-3.5 py-2.5 text-sm text-[#18221B] placeholder:text-[#5A655D]/60 focus:border-[#1E4D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E4D2B]/15"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E6E1D6] pt-4">
                <button
                  type="button"
                  onClick={closePayoutModal}
                  className="rounded-full border border-[#E6E1D6] bg-white px-5 py-2.5 text-sm font-bold text-[#5A655D] hover:bg-[#F7F4EE]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-full bg-[#1E4D2B] px-6 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#163A20]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Konfirmasi Sudah Ditransfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewProofItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18221B]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewProofItem(null);
          }}
        >
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#E6E1D6] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E6E1D6] px-5 py-4">
              <div>
                <h3 className="font-display text-lg font-bold tracking-tight text-[#18221B]">
                  Bukti Transfer Payout
                </h3>
                <p className="text-xs text-[#5A655D] tabular-nums">
                  {formatOrderCode(previewProofItem.orderId)} ·{' '}
                  {formatRupiah(previewProofItem.amount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProofItem(null)}
                className="rounded-xl border border-[#E6E1D6] p-1.5 text-[#5A655D] hover:bg-[#F7F4EE]"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-[#EAE5DC] p-4">
              <img
                src={previewProofItem.transferProofPreview}
                alt={`Bukti transfer payout ${formatOrderCode(previewProofItem.orderId)}`}
                className="max-h-[420px] w-full rounded-xl object-contain"
              />
            </div>
            {previewProofItem.transferNote && (
              <p className="border-t border-[#E6E1D6] px-5 py-3 text-xs text-[#5A655D]">
                Catatan: {previewProofItem.transferNote}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
