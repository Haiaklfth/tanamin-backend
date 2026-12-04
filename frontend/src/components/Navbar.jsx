import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Banknote,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ShieldCheck,
  ShoppingBag,
  Sprout,
  TrendingUp,
  User,
  UserCircle2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath, getRoleLabel } from '../utils/productHelpers';
import { loadFarmerProfile } from '../utils/farmerHelpers';
import {
  CUSTOMER_PROFILE_KEY_PREFIX,
  CUSTOMER_PROFILE_UPDATED_EVENT,
  getCustomerProfile,
} from '../utils/customerProfileSync';
import TanaminLogo from './TanaminLogo';

const PUBLIC_SECTION_LINKS = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'titip-tanam', label: 'Titip Tanam' },
  { id: 'katalog-info', label: 'Hasil Tani' },
  { id: 'tentang-kami', label: 'Tentang Kami' },
];

const FARMER_NAV_LINKS = [
  { to: '/farmer/dashboard', label: 'Beranda', exact: true },
  { to: '/farmer/products', label: 'Produk Saya' },
  { to: '/farmer/orders', label: 'Pesanan Masuk' },
  { to: '/farmer/progress', label: 'Progres Tanam' },
  { to: '/farmer/profile', label: 'Profil Saya' },
];

const ADMIN_NAV_LINKS = [
  { to: '/admin/dashboard', label: 'Beranda', exact: true },
  { to: '/admin/approvals', label: 'Persetujuan' },
  { to: '/admin/payments', label: 'Verifikasi Pembayaran' },
  { to: '/admin/payouts', label: 'Pencairan Dana' },
];

export default function Navbar() {
  const { isAuthenticated, user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [activePublicSection, setActivePublicSection] = useState('beranda');
  const [isScrolled, setIsScrolled] = useState(false);
  const [farmerProfile, setFarmerProfile] = useState(() =>
    user?.role === 'FARMER' ? loadFarmerProfile(user) : null,
  );
  const [customerProfile, setCustomerProfile] = useState(() =>
    user?.role === 'CUSTOMER' ? getCustomerProfile(user) : null,
  );
  const profileDropdownRef = useRef(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname, location.search, location.hash]);

  useEffect(() => {
    if (user?.role !== 'FARMER') {
      setFarmerProfile(null);
      return;
    }

    const syncFarmerProfile = () => {
      setFarmerProfile(loadFarmerProfile(user));
    };

    syncFarmerProfile();
    window.addEventListener('tanamin-farmer-profile-updated', syncFarmerProfile);
    return () => {
      window.removeEventListener(
        'tanamin-farmer-profile-updated',
        syncFarmerProfile,
      );
    };
  }, [user, location.pathname]);

  useEffect(() => {
    if (user?.role !== 'CUSTOMER') {
      setCustomerProfile(null);
      return;
    }

    const syncCustomerProfile = () => {
      setCustomerProfile(getCustomerProfile(user));
    };

    const handleStorage = (event) => {
      if (
        !event.key ||
        event.key.startsWith(CUSTOMER_PROFILE_KEY_PREFIX)
      ) {
        syncCustomerProfile();
      }
    };

    syncCustomerProfile();
    window.addEventListener(
      CUSTOMER_PROFILE_UPDATED_EVENT,
      syncCustomerProfile,
    );
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(
        CUSTOMER_PROFILE_UPDATED_EVENT,
        syncCustomerProfile,
      );
      window.removeEventListener('storage', handleStorage);
    };
  }, [user, location.pathname]);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 24);

      if (location.pathname !== '/') return;

      const offset = 150;
      const sectionIds = ['titip-tanam', 'katalog-info', 'tentang-kami'];
      const positionedSections = sectionIds
        .map((id) => ({ id, el: document.getElementById(id) }))
        .filter((item) => Boolean(item.el))
        .sort((a, b) => a.el.offsetTop - b.el.offsetTop);

      let current = 'beranda';

      for (const { id, el } of positionedSections) {
        if (el.getBoundingClientRect().top <= offset) {
          current = id;
        }
      }

      setActivePublicSection(current);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname !== '/') return;
    const hashId = location.hash ? location.hash.slice(1) : 'beranda';
    if (PUBLIC_SECTION_LINKS.some((item) => item.id === hashId)) {
      setActivePublicSection(hashId);
    }
  }, [location.pathname, location.hash]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        profileDropdownRef.current &&
        !profileDropdownRef.current.contains(event.target)
      ) {
        setProfileMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const searchParams = new URLSearchParams(location.search);
  const currentTypeFilter = searchParams.get('type');
  const isCustomer = isAuthenticated && user?.role === 'CUSTOMER';
  const isFarmer = isAuthenticated && user?.role === 'FARMER';
  const isAdmin = isAuthenticated && user?.role === 'ADMIN';
  const isGuest = !isAuthenticated;

  const isCatalogPath =
    location.pathname === '/catalog' || location.pathname === '/katalog';
  const isProductDetailPath =
    location.pathname.startsWith('/products/') ||
    location.pathname.startsWith('/produk/');

  const isBerandaActive = isCustomer
    ? location.pathname === '/dashboard' || location.pathname === '/'
    : location.pathname === '/';
  const isTitipTanamActive = isCatalogPath && currentTypeFilter === 'PRE_ORDER';
  const isKatalogActive =
    (isCatalogPath && currentTypeFilter !== 'PRE_ORDER') || isProductDetailPath;
  const isOrdersActive =
    location.pathname === '/orders' || location.pathname === '/checkout';
  const isCustomerProfileActive = location.pathname === '/profile';

  const isFarmerLinkActive = (item) =>
    item.exact
      ? location.pathname === item.to ||
        location.pathname === '/dashboard/farmer'
      : location.pathname.startsWith(item.to);

  const isAdminLinkActive = (item) =>
    item.exact
      ? location.pathname === item.to ||
        location.pathname === '/dashboard/admin'
      : location.pathname.startsWith(item.to);

  const dashboardPath = getRoleDashboardPath(user?.role);

  const displayName =
    isFarmer && farmerProfile?.name
      ? farmerProfile.name
      : isCustomer && customerProfile?.fullName
        ? customerProfile.fullName
        : user?.name || 'User';
  const farmerStatusBadgeText = farmerProfile?.verified
    ? 'Mitra Terverifikasi'
    : 'Mitra Petani';
  const profileAvatarUrl = isFarmer
    ? farmerProfile?.avatarDataUrl || ''
    : isCustomer
      ? customerProfile?.avatarDataUrl || ''
      : '';

  const handlePublicSectionNav = (event, sectionId) => {
    setMobileMenuOpen(false);
    setActivePublicSection(sectionId);

    if (location.pathname === '/') {
      event.preventDefault();
      if (sectionId === 'beranda') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        const element = document.getElementById(sectionId);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
      if (window.history?.replaceState) {
        window.history.replaceState(null, '', `/#${sectionId}`);
      }
    }
  };

  const handleLogout = () => {
    logout();
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    navigate('/');
  };

  const isLandingPage = location.pathname === '/';
  const isPublicTransparent =
    isGuest && isLandingPage && !isScrolled && !mobileMenuOpen;
  const navLinkClass = (isActive) =>
    `relative whitespace-nowrap py-1.5 text-sm font-semibold transition-colors duration-200 ${
      isActive
        ? 'text-white after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:rounded-full after:bg-[#B8D7A8]'
        : 'text-white hover:text-[#D6EACB]'
    }`;

  const publicNavLinkClass = (isActive) =>
    `relative whitespace-nowrap py-1 text-sm font-medium transition-colors duration-300 ${
      isLandingPage
        ? isPublicTransparent
          ? isActive
            ? 'text-[#F5F4EE] after:absolute after:inset-x-0 after:-bottom-1 after:h-[1.5px] after:rounded-full after:bg-[#F5F4EE]'
            : 'text-[#F5F4EE]/80 hover:text-white'
          : isActive
            ? 'text-[#1E241E] after:absolute after:inset-x-0 after:-bottom-1 after:h-[1.5px] after:rounded-full after:bg-[#2F4231]'
            : 'text-[#636B62] hover:text-[#1E241E]'
        : isActive
          ? 'text-white after:absolute after:inset-x-0 after:-bottom-1 after:h-[1.5px] after:rounded-full after:bg-[#B8D7A8]'
          : 'text-white hover:text-[#D6EACB]'
    }`;

  const logoDestination = isAdmin
    ? '/admin/dashboard'
    : isFarmer
      ? '/farmer/dashboard'
      : isCustomer
        ? '/dashboard'
        : '/#beranda';

  if (isGuest) {
    return (
      <header
        className={`${
          isLandingPage ? 'fixed top-0 left-0 right-0' : 'sticky top-0'
        } z-50 w-full border-b transition-all duration-300 ease-out ${
          isLandingPage
            ? isPublicTransparent
              ? 'border-transparent bg-transparent'
              : 'border-[#E4E3DB] bg-[#F5F4EE]/92 shadow-[0_1px_12px_rgba(30,36,30,0.04)] backdrop-blur-md'
            : 'border-transparent bg-transparent'
        }`}
      >
        <div
          className={`flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 ${
            isLandingPage
              ? 'mx-auto max-w-6xl'
              : `mx-3 my-2.5 max-w-7xl rounded-2xl border border-white/35 shadow-xs transition-all duration-300 ease-out sm:mx-6 lg:mx-auto ${
                  isScrolled
                    ? 'bg-[#1E4D2B]/80 backdrop-blur-lg'
                    : 'bg-[#1E4D2B]'
                }`
          }`}
        >
          <Link
            to="/#beranda"
            onClick={(e) => handlePublicSectionNav(e, 'beranda')}
            className="flex shrink-0 items-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label="Beranda Tanamin"
          >
            <TanaminLogo inverse={!isLandingPage} />
          </Link>

          <nav
            className="hidden items-center gap-7 md:flex"
            aria-label="Navigasi utama"
          >
            {PUBLIC_SECTION_LINKS.map((item) => (
              <Link
                key={item.id}
                to={`/#${item.id}`}
                onClick={(e) => handlePublicSectionNav(e, item.id)}
                className={publicNavLinkClass(
                  location.pathname === '/' && activePublicSection === item.id,
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="hidden shrink-0 items-center gap-2.5 md:flex">
            <Link
              to="/login"
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-300 ${
                isLandingPage
                  ? isPublicTransparent
                    ? 'text-[#F5F4EE] hover:bg-white/15'
                    : 'text-[#1E241E] hover:bg-[#E7E9DF]'
                  : 'text-white hover:bg-white/15'
              }`}
            >
              Masuk
            </Link>
            <Link
              to="/register"
              className={`rounded-full px-5 py-2 text-sm font-medium transition-colors duration-300 ${
                isLandingPage
                  ? isPublicTransparent
                    ? 'bg-[#F5F4EE] text-[#1E241E] hover:bg-white'
                    : 'bg-[#2F4231] text-[#F5F4EE] hover:bg-[#223124]'
                  : 'bg-[#F5F4EE] text-[#1E4D2B] hover:bg-white'
              }`}
            >
              Daftar
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className={`inline-flex items-center justify-center rounded-xl border p-2 transition-colors duration-300 md:hidden ${
              isLandingPage
                ? isPublicTransparent
                  ? 'border-white/30 text-[#F5F4EE] hover:bg-white/15'
                  : 'border-[#DFDED5] text-[#1E241E] hover:bg-[#E7E9DF]'
                : 'border-white/35 text-white hover:bg-white/15'
            }`}
            aria-label={mobileMenuOpen ? 'Tutup menu' : 'Buka menu'}
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <div
            className={`border-t px-4 py-4 transition-all duration-300 ease-out md:hidden ${
              isLandingPage
                ? 'border-[#E4E3DB] bg-[#F5F4EE]'
              : !isScrolled
                  ? 'border-white/20 bg-[#1E4D2B]'
                  : 'border-white/20 bg-[#1E4D2B]/85 backdrop-blur-lg'
            }`}
          >
            <nav className="flex flex-col gap-1" aria-label="Navigasi seluler">
              {PUBLIC_SECTION_LINKS.map((item) => (
                <Link
                  key={item.id}
                  to={`/#${item.id}`}
                  onClick={(e) => handlePublicSectionNav(e, item.id)}
                  className={`rounded-xl px-3 py-2.5 text-sm font-medium ${
                    location.pathname === '/' && activePublicSection === item.id
                      ? isLandingPage
                        ? isPublicTransparent
                          ? 'bg-white/15 text-white'
                          : 'bg-[#E7E9DF] text-[#1E241E]'
                        : 'bg-white/20 text-white'
                      : isLandingPage
                        ? isPublicTransparent
                          ? 'text-[#F5F4EE]/85 hover:bg-white/10 hover:text-white'
                          : 'text-[#636B62] hover:bg-[#ECECE4] hover:text-[#1E241E]'
                        : 'text-white hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div
              className={`mt-4 grid grid-cols-2 gap-2.5 border-t pt-4 ${
                isLandingPage ? 'border-[#E4E3DB]' : 'border-white/20'
              }`}
            >
              <Link
                to="/login"
                className={`rounded-full py-2.5 text-center text-sm font-medium ${
                  isLandingPage
                    ? 'border border-[#2F4231] text-[#1E241E] hover:bg-[#E7E9DF]'
                    : 'border border-white/50 text-white hover:bg-white/10'
                }`}
              >
                Masuk
              </Link>
              <Link
                to="/register"
                className={`rounded-full py-2.5 text-center text-sm font-medium ${
                  isLandingPage
                    ? 'bg-[#2F4231] text-[#F5F4EE] hover:bg-[#223124]'
                    : 'bg-[#F5F4EE] text-[#1E4D2B] hover:bg-white'
                }`}
              >
                Daftar
              </Link>
            </div>
          </div>
        )}
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-40 w-full bg-transparent transition-all duration-300 ease-out">
      <div className="mx-auto max-w-7xl px-4 py-2.5 sm:px-6 lg:px-8">
        <div
          className={`flex items-center justify-between gap-4 rounded-2xl border border-white/35 px-4 py-2.5 shadow-xs transition-all duration-300 ease-out sm:px-6 ${
            isScrolled
              ? 'bg-[#1E4D2B]/80 backdrop-blur-lg'
              : 'bg-[#1E4D2B]'
          }`}
        >
          <Link
            to={logoDestination}
            onClick={(e) => {
              if (isGuest) handlePublicSectionNav(e, 'beranda');
            }}
            className="flex shrink-0 items-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label="Beranda Tanamin"
          >
            <TanaminLogo inverse />
          </Link>

          <nav
            className="hidden items-center gap-4 md:flex lg:gap-7"
            aria-label="Navigasi utama"
          >
            {isAdmin ? (
              <>
                {ADMIN_NAV_LINKS.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={navLinkClass(isAdminLinkActive(item))}
                  >
                    {item.label}
                  </Link>
                ))}
              </>
            ) : isFarmer ? (
              <>
                {FARMER_NAV_LINKS.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={navLinkClass(isFarmerLinkActive(item))}
                  >
                    {item.label}
                  </Link>
                ))}
              </>
            ) : isCustomer ? (
              <>
                <Link to="/dashboard" className={navLinkClass(isBerandaActive)}>
                  Beranda
                </Link>
                <Link to="/catalog" className={navLinkClass(isKatalogActive)}>
                  Katalog
                </Link>
                <Link
                  to="/catalog?type=PRE_ORDER"
                  className={navLinkClass(isTitipTanamActive)}
                >
                  Titip Tanam
                </Link>
                <Link to="/orders" className={navLinkClass(isOrdersActive)}>
                  Pesanan Saya
                </Link>
                <Link
                  to="/profile"
                  className={navLinkClass(isCustomerProfileActive)}
                >
                  Profil Saya
                </Link>
              </>
            ) : (
              <>
                {PUBLIC_SECTION_LINKS.map((item) => (
                  <Link
                    key={item.id}
                    to={`/#${item.id}`}
                    onClick={(e) => handlePublicSectionNav(e, item.id)}
                    className={navLinkClass(
                      location.pathname === '/' && activePublicSection === item.id,
                    )}
                  >
                    {item.label}
                  </Link>
                ))}
              </>
            )}
          </nav>

          <div className="hidden shrink-0 items-center gap-2.5 md:flex">
            {isGuest ? (
              <>
                <Link
                  to="/login"
                  className="rounded-xl border border-[#1E4D2B] bg-white px-5 py-2 text-sm font-semibold text-[#1E4D2B] transition-all duration-300 hover:bg-[#EBF2EC]"
                >
                  Masuk
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-[#1E4D2B] px-5 py-2 text-sm font-semibold text-white shadow-2xs transition-colors hover:bg-[#163A20]"
                >
                  Daftar
                </Link>
              </>
            ) : (
              <>
                <div className="relative" ref={profileDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((prev) => !prev)}
                    className="flex items-center gap-2.5 rounded-xl border border-white/25 bg-transparent px-3 py-1.5 text-left transition-colors hover:bg-white/10"
                    aria-expanded={profileMenuOpen}
                    aria-haspopup="menu"
                  >
                    {profileAvatarUrl ? (
                      <img
                        src={profileAvatarUrl}
                        alt={displayName}
                        className="h-8 w-8 rounded-full border border-white/35 object-cover"
                      />
                    ) : (
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-xs font-bold text-white">
                        {isAdmin ? (
                          <ShieldCheck className="h-4 w-4" />
                        ) : (
                          displayName.slice(0, 1).toUpperCase()
                        )}
                      </span>
                    )}
                    <span className="max-w-[140px]">
                      <span className="block truncate text-xs font-bold text-white">
                        {displayName}
                      </span>
                      {isAdmin ? (
                        <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white">
                          Administrator
                        </span>
                      ) : isFarmer ? (
                        <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white">
                          {farmerProfile?.verified ? (
                            <BadgeCheck className="h-3 w-3 shrink-0" />
                          ) : (
                            <Sprout className="h-3 w-3 shrink-0" />
                          )}
                          <span className="truncate">
                            {farmerStatusBadgeText}
                          </span>
                        </span>
                      ) : (
                        <span className="block text-[11px] font-medium text-white">
                          {getRoleLabel(user?.role)}
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-white transition-transform ${
                        profileMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {profileMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-64 origin-top-right rounded-2xl border border-[#E6E1D6] bg-white p-2 shadow-sm"
                    >
                      <div className="border-b border-[#E6E1D6] px-3 py-2.5">
                        <p className="truncate text-sm font-bold text-[#18221B]">
                          {displayName}
                        </p>
                        <p className="truncate text-xs text-[#5A655D]">
                          {isFarmer && farmerProfile?.farmName
                            ? farmerProfile.farmName
                            : user?.email}
                        </p>
                        <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E4D2B]">
                          {isAdmin ? (
                            <ShieldCheck className="h-3 w-3" />
                          ) : isFarmer ? (
                            farmerProfile?.verified ? (
                              <BadgeCheck className="h-3 w-3" />
                            ) : (
                              <Sprout className="h-3 w-3" />
                            )
                          ) : (
                            <User className="h-3 w-3" />
                          )}
                          {isFarmer
                            ? farmerStatusBadgeText
                            : getRoleLabel(user?.role)}
                        </span>
                      </div>

                      <div className="py-1.5">
                        {isAdmin ? (
                          <>
                            <Link
                              to="/admin/dashboard"
                              role="menuitem"
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                            >
                              <LayoutDashboard className="h-4 w-4" />
                              Beranda Admin
                            </Link>
                            <Link
                              to="/admin/approvals"
                              role="menuitem"
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                            >
                              <ClipboardCheck className="h-4 w-4" />
                              Persetujuan Petani &amp; Produk
                            </Link>
                            <Link
                              to="/admin/payments"
                              role="menuitem"
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                            >
                              <CreditCard className="h-4 w-4" />
                              Verifikasi Pembayaran
                            </Link>
                            <Link
                              to="/admin/payouts"
                              role="menuitem"
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                            >
                              <Banknote className="h-4 w-4" />
                              Pencairan Dana (Payout)
                            </Link>
                          </>
                        ) : isFarmer ? (
                          <>
                            <Link
                              to="/farmer/dashboard"
                              role="menuitem"
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                            >
                              <LayoutDashboard className="h-4 w-4" />
                              Beranda Petani
                            </Link>
                            <Link
                              to="/farmer/products"
                              role="menuitem"
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                            >
                              <Package className="h-4 w-4" />
                              Produk Saya
                            </Link>
                            <Link
                              to="/farmer/orders"
                              role="menuitem"
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                            >
                              <ClipboardList className="h-4 w-4" />
                              Pesanan Masuk
                            </Link>
                            <Link
                              to="/farmer/progress"
                              role="menuitem"
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                            >
                              <TrendingUp className="h-4 w-4" />
                              Progres Tanam
                            </Link>
                            <Link
                              to="/farmer/profile"
                              role="menuitem"
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                            >
                              <UserCircle2 className="h-4 w-4" />
                              Profil &amp; Rekening
                            </Link>
                          </>
                        ) : (
                          <>
                            <Link
                              to={dashboardPath}
                              role="menuitem"
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                            >
                              <LayoutDashboard className="h-4 w-4" />
                              Beranda Pembeli
                            </Link>
                            {isCustomer && (
                              <>
                                <Link
                                  to="/profile"
                                  role="menuitem"
                                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                                >
                                  <UserCircle2 className="h-4 w-4" />
                                  Profil Saya
                                </Link>
                                <Link
                                  to="/orders"
                                  role="menuitem"
                                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                                >
                                  <ShoppingBag className="h-4 w-4" />
                                  Riwayat Pesanan
                                </Link>
                                <Link
                                  to="/checkout"
                                  role="menuitem"
                                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                                >
                                  <CreditCard className="h-4 w-4" />
                                  Checkout
                                </Link>
                              </>
                            )}
                            <Link
                              to="/catalog"
                              role="menuitem"
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#18221B] transition-colors hover:bg-[#EBF2EC] hover:text-[#1E4D2B]"
                            >
                              <Package className="h-4 w-4" />
                              Jelajahi Katalog
                            </Link>
                          </>
                        )}
                      </div>

                      <div className="border-t border-[#E6E1D6] pt-1.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleLogout}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50"
                        >
                          <LogOut className="h-4 w-4" />
                          Keluar
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-100"
                    title="Keluar dari akun Administrator"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">Logout</span>
                  </button>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-xl border border-white/30 p-2 text-white transition-colors hover:bg-white/15 md:hidden"
            aria-label={mobileMenuOpen ? 'Tutup menu' : 'Buka menu'}
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="mt-2 rounded-2xl border border-white/35 bg-[#1E4D2B]/85 p-4 shadow-xs backdrop-blur-lg md:hidden">
            <nav className="flex flex-col gap-1" aria-label="Navigasi seluler">
              {isAdmin ? (
                <>
                  {ADMIN_NAV_LINKS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      className={`rounded-xl px-3 py-2.5 text-sm font-semibold ${
                        isAdminLinkActive(item)
                          ? 'bg-white/20 text-white'
                          : 'text-white hover:bg-white/10'
                      }`}
                    >
                      {item.label}
                    </Link>
                  ))}
                </>
              ) : isFarmer ? (
                <>
                  {FARMER_NAV_LINKS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      className={`rounded-xl px-3 py-2.5 text-sm font-semibold ${
                        isFarmerLinkActive(item)
                          ? 'bg-white/20 text-white'
                          : 'text-white hover:bg-white/10'
                      }`}
                    >
                      {item.label}
                    </Link>
                  ))}
                </>
              ) : isCustomer ? (
                <>
                  <Link
                    to="/dashboard"
                    className={`rounded-xl px-3 py-2.5 text-sm font-semibold ${
                      isBerandaActive
                        ? 'bg-white/20 text-white'
                        : 'text-white hover:bg-white/10'
                    }`}
                  >
                    Beranda
                  </Link>
                  <Link
                    to="/catalog"
                    className={`rounded-xl px-3 py-2.5 text-sm font-semibold ${
                      isKatalogActive
                        ? 'bg-white/20 text-white'
                        : 'text-white hover:bg-white/10'
                    }`}
                  >
                    Katalog
                  </Link>
                  <Link
                    to="/catalog?type=PRE_ORDER"
                    className={`rounded-xl px-3 py-2.5 text-sm font-semibold ${
                      isTitipTanamActive
                        ? 'bg-white/20 text-white'
                        : 'text-white hover:bg-white/10'
                    }`}
                  >
                    Titip Tanam
                  </Link>
                  <Link
                    to="/orders"
                    className={`rounded-xl px-3 py-2.5 text-sm font-semibold ${
                      isOrdersActive
                        ? 'bg-white/20 text-white'
                        : 'text-white hover:bg-white/10'
                    }`}
                  >
                    Pesanan Saya
                  </Link>
                  <Link
                    to="/profile"
                    className={`rounded-xl px-3 py-2.5 text-sm font-semibold ${
                      isCustomerProfileActive
                        ? 'bg-white/20 text-white'
                        : 'text-white hover:bg-white/10'
                    }`}
                  >
                    Profil Saya
                  </Link>
                </>
              ) : (
                <>
                  {PUBLIC_SECTION_LINKS.map((item) => (
                    <Link
                      key={item.id}
                      to={`/#${item.id}`}
                      onClick={(e) => handlePublicSectionNav(e, item.id)}
                      className={`rounded-xl px-3 py-2.5 text-sm font-semibold ${
                        location.pathname === '/' && activePublicSection === item.id
                          ? 'bg-white/20 text-white'
                          : 'text-white hover:bg-white/10'
                      }`}
                    >
                      {item.label}
                    </Link>
                  ))}
                </>
              )}
            </nav>

            <div className="mt-4 border-t border-white/20 pt-4">
              {isGuest ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    to="/login"
                    className="rounded-xl border border-[#1E4D2B] py-2.5 text-center text-sm font-semibold text-[#1E4D2B] hover:bg-[#EBF2EC]"
                  >
                    Masuk
                  </Link>
                  <Link
                    to="/register"
                    className="rounded-xl bg-[#1E4D2B] py-2.5 text-center text-sm font-semibold text-white hover:bg-[#163A20]"
                  >
                    Daftar
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-3 rounded-xl border border-white/20 bg-white/10 p-3">
                    {profileAvatarUrl ? (
                      <img
                        src={profileAvatarUrl}
                        alt={displayName}
                        className="h-9 w-9 rounded-full border border-white/35 object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-sm font-bold text-white">
                        {isAdmin ? (
                          <ShieldCheck className="h-4 w-4" />
                        ) : (
                          displayName.slice(0, 1).toUpperCase()
                        )}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        {displayName}
                      </p>
                      <span
                        className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          isAdmin
                            ? 'bg-white/15 text-white'
                            : 'bg-white/15 text-white'
                        }`}
                      >
                        {isAdmin ? (
                          <ShieldCheck className="h-3 w-3" />
                        ) : isFarmer ? (
                          farmerProfile?.verified ? (
                            <BadgeCheck className="h-3 w-3" />
                          ) : (
                            <Sprout className="h-3 w-3" />
                          )
                        ) : null}
                        {isFarmer
                          ? farmerStatusBadgeText
                          : getRoleLabel(user?.role)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-100"
                  >
                    <LogOut className="h-4 w-4" />
                    Keluar
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
