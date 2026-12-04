import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  FALLBACK_WHATSAPP_NUMBER,
  getRoleDashboardPath,
  getRoleLabel,
} from '../utils/productHelpers';
import TanaminLogo from './TanaminLogo';

export default function Footer() {
  const { isAuthenticated, user } = useAuth();
  const dashboardPath = getRoleDashboardPath(user?.role);
  const isFarmer = isAuthenticated && user?.role === 'FARMER';
  const isAdmin = isAuthenticated && user?.role === 'ADMIN';

  const adminWhatsAppUrl = `https://wa.me/${FALLBACK_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    'Halo Admin TANAMIN, saya ingin bertanya mengenai layanan marketplace pertanian dan Titip Tanam.',
  )}`;

  return (
    <footer className="border-t border-[#E4E3DB] bg-[#F5F4EE] text-[#636B62]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link
              to={isAuthenticated ? dashboardPath : '/#beranda'}
              className="inline-block"
            >
              <TanaminLogo className="border-transparent bg-transparent px-0 py-0 shadow-none" />
            </Link>
            <div className="my-4 h-px w-40 bg-[#DFDED5]" />
            <p className="font-display text-sm font-bold tracking-tight text-[#1E241E]">
              Platform B2C Agrikultur &amp; Contract Farming
            </p>
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-[#636B62] sm:text-sm">
              Menghubungkan konsumen langsung dengan kebun petani lokal
              terverifikasi untuk ekosistem pangan segar yang adil dan
              transparan.
            </p>
          </div>

          <div className="md:col-span-3 md:col-start-7">
            <h3 className="font-display text-xs font-bold tracking-wider text-[#1E241E] uppercase">
              {isAdmin ? 'Menu Admin' : isFarmer ? 'Menu Petani' : 'Eksplorasi'}
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {isAdmin ? (
                <>
                  <li>
                    <Link
                      to="/admin/dashboard"
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Beranda Admin
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/admin/approvals"
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Approval Petani &amp; Produk
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/admin/payments"
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Verifikasi Pembayaran
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/admin/payouts"
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Pencairan Dana (Payout)
                    </Link>
                  </li>
                </>
              ) : isFarmer ? (
                <>
                  <li>
                    <Link
                      to="/farmer/dashboard"
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Beranda Petani
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/farmer/products"
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Produk Saya
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/farmer/orders"
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Pesanan Masuk
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/farmer/progress"
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Progres Tanam
                    </Link>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <Link
                      to={
                        isAuthenticated
                          ? '/catalog?type=PRE_ORDER'
                          : '/#titip-tanam'
                      }
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Titip Tanam
                    </Link>
                  </li>
                  <li>
                    <Link
                      to={
                        isAuthenticated
                          ? '/catalog?type=READY_STOCK'
                          : '/#katalog-info'
                      }
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Hasil Tani Siap Beli
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/#tentang-kami"
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Tentang Kami
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/#cara-kerja"
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Cara Kerja
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="font-display text-xs font-bold tracking-wider text-[#1E241E] uppercase">
              Bantuan &amp; Akun
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {isAuthenticated ? (
                <>
                  <li>
                    <Link
                      to={dashboardPath}
                      className="font-semibold text-[#2F4231] transition-colors hover:text-[#223124]"
                    >
                      Dashboard {getRoleLabel(user?.role)}
                    </Link>
                  </li>
                  {user?.role === 'CUSTOMER' && (
                    <li>
                      <Link
                        to="/orders"
                        className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                      >
                        Riwayat Pesanan
                      </Link>
                    </li>
                  )}
                  {isFarmer && (
                    <li>
                      <Link
                        to="/farmer/profile"
                        className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                      >
                        Profil &amp; Rekening Bank
                      </Link>
                    </li>
                  )}
                </>
              ) : (
                <>
                  <li>
                    <Link
                      to="/login"
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Masuk Akun
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/register"
                      className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                    >
                      Daftar Pembeli / Petani
                    </Link>
                  </li>
                </>
              )}
              <li>
                <a
                  href={adminWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#636B62] transition-colors hover:text-[#2F4231]"
                >
                  <MessageCircle className="h-4 w-4 text-[#2F4231]" />
                  Hubungi Admin
                </a>
              </li>
              <li>
                <Link
                  to="/syarat-ketentuan"
                  className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                >
                  Syarat &amp; Ketentuan
                </Link>
              </li>
              <li>
                <Link
                  to="/kebijakan-privasi"
                  className="text-[#636B62] transition-colors hover:text-[#2F4231]"
                >
                  Kebijakan Privasi
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-[#E4E3DB] pt-6 text-xs text-[#6E766D] sm:flex-row">
          <p className="tabular-nums">
            Copyright © 2026 Tanamin. All Rights Reserved.
          </p>
          <div className="flex items-center gap-3">
            <Link to="/syarat-ketentuan" className="hover:text-[#2F4231]">
              Syarat &amp; Ketentuan
            </Link>
            <span aria-hidden="true">|</span>
            <Link to="/kebijakan-privasi" className="hover:text-[#2F4231]">
              Kebijakan Privasi
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
