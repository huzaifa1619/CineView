import { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  Clapperboard,
  ChevronDown,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  User,
  Menu,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import BrandLogo from './BrandLogo';
import AccountAvatar from './AccountAvatar';
import NearbyCinemas from './NearbyCinemas';
import { returnState } from '../utils/customerNavigation';

const GLASS_PILL_STYLE = {
  background: 'rgba(14, 14, 18, 0.82)',
  backdropFilter: 'blur(18px)',
  WebkitBackdropFilter: 'blur(18px)',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  boxShadow: '0 8px 28px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
};

export default function Navbar({ nearby, confirmSignOut } = {}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;
  const menu = useRef(null);
  const profileMenu = [
    { to: '/account', label: 'My Account', icon: User, active: pathname.startsWith('/account') && pathname !== '/account/cinema-preferences' },
    { to: '/my-bookings', label: 'My Bookings', icon: Ticket, active: pathname === '/my-bookings' },
    { to: '/account/cinema-preferences', label: 'Preferred Cinema', icon: MapPin, active: pathname === '/account/cinema-preferences' },
  ];

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const dropdownRef = useRef(null);
  const profileButton = useRef(null);

  useEffect(() => {
    function onScroll() {
      setIsScrolled(window.scrollY > 20);
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    function handleEscape(event) {
      if (event.key !== 'Escape') return;
      if (dropdownRef.current?.contains(document.activeElement)) profileButton.current?.focus();
      setDropdownOpen(false);
      setMobileMenuOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    if (dropdownOpen) menu.current?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [dropdownOpen]);

  function moveMenuFocus(event) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = [...menu.current.querySelectorAll('[role="menuitem"]')];
    const current = items.indexOf(document.activeElement);
    const next = { Home: 0, End: items.length - 1, ArrowDown: (current + 1) % items.length,
      ArrowUp: (current - 1 + items.length) % items.length }[event.key];
    items[next]?.focus();
  }

  function handleLogout() {
    profileButton.current?.focus();
    setDropdownOpen(false);
    setMobileMenuOpen(false);
    async function signOut() {
      await logout();
      navigate('/');
    }
    if (confirmSignOut?.current) confirmSignOut.current(signOut);
    else void signOut();
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setMobileMenuOpen(false);
    navigate(trimmed ? `/movies?q=${encodeURIComponent(trimmed)}` : '/movies');
  }

  const navLinkClass = ({ isActive }) =>
    `inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold border transition-all duration-150 ${
      isActive
        ? 'text-white bg-[#E50914]/25 border-[#E50914]/65 shadow-[0_0_12px_rgba(229,9,20,0.2)]'
        : 'text-neutral-300 border-transparent hover:text-white hover:bg-white/[0.07]'
    }`;

  const menuItem = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-white hover:bg-red-500/15 focus-visible:outline focus-visible:outline-red-400';

  return (
    <header
      className={`pointer-events-none fixed inset-x-0 top-3 px-[3.5%] ${dropdownOpen ? 'z-[95]' : 'z-40'}`}
    >
      <div className="w-full flex items-center justify-between gap-3">
        {/* Left: Independent CineView Logo */}
        <Link
          to="/"
          aria-label="CineView home"
          data-scrolled={isScrolled}
          className="pointer-events-auto -ml-2 shrink-0 rounded-full border border-transparent px-2 py-1.5 transition-[background-color,border-color,box-shadow,backdrop-filter] duration-200 motion-reduce:transition-none"
          style={isScrolled ? GLASS_PILL_STYLE : undefined}
        >
          <BrandLogo size="sm" />
        </Link>

        {/* Center: Independent Rounded Glass Navigation Pill */}
        <nav
          className="pointer-events-auto hidden md:flex items-center gap-1 px-2 py-1.5 rounded-full"
          style={GLASS_PILL_STYLE}
          aria-label="Primary navigation"
        >
          <NavLink to="/" end className={navLinkClass}>
            <Home size={14} className="flex-shrink-0" />
            <span>Home</span>
          </NavLink>
          <NavLink to="/movies" className={navLinkClass}>
            <Clapperboard size={14} className="flex-shrink-0" />
            <span>Movies</span>
          </NavLink>
          {user && (
            <NavLink to="/my-bookings" className={navLinkClass}>
              <Ticket size={14} className="flex-shrink-0" />
              <span>My Bookings</span>
            </NavLink>
          )}
        </nav>

        {/* Right: Separate Rounded Glass Container for Search & Profile/Auth */}
        <div
          className="pointer-events-auto relative flex min-w-0 items-center gap-2 px-2 py-1.5 rounded-full"
          style={GLASS_PILL_STYLE}
        >
          <form onSubmit={handleSearchSubmit} className="hidden sm:flex items-center relative">
            <Search
              size={14}
              className="absolute left-3 text-neutral-400 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search movies..."
              aria-label="Search movies"
              className="pl-8 pr-3 py-1.5 rounded-full text-xs text-white placeholder-neutral-400 w-32 md:w-40 lg:w-48 bg-white/[0.06] border border-white/10 focus:outline-none focus:border-[#E50914] transition-colors"
            />
          </form>

          <NearbyCinemas openHandle={nearby} onOpen={() => { setDropdownOpen(false); setMobileMenuOpen(false); }} />
          <span className="hidden sm:block w-px h-5 bg-white/10" aria-hidden="true" />

          {user ? (
            <div className="relative min-w-0" ref={dropdownRef} onBlur={(event) => {
              if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setDropdownOpen(false);
            }}>
              <button
                ref={profileButton}
                type="button"
                onClick={() => { setMobileMenuOpen(false); setDropdownOpen((o) => !o); }}
                className="flex w-full min-w-0 items-center gap-2 pl-1 pr-2 py-0.5 rounded-full text-sm font-medium hover:bg-white/[0.07] text-white transition-colors"
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setDropdownOpen(true); }
                }}
                aria-expanded={dropdownOpen}
                aria-haspopup="menu"
                aria-label={`Account menu for ${user.fullName}`}
              >
                <AccountAvatar user={user} className="size-7 text-[11px]" />
                <span className="max-w-[72px] sm:max-w-[95px] lg:max-w-[138px] truncate text-xs font-semibold">
                  {user.fullName}
                </span>
                <ChevronDown size={13} className="text-neutral-400 flex-shrink-0" />
              </button>

              {dropdownOpen && (
                <div ref={menu} role="menu" aria-label="Account options" onKeyDown={moveMenuFocus}
                  className="absolute right-0 top-full mt-3 w-56 z-50 rounded-xl border border-white/15 bg-[#151216] p-1.5 shadow-[0_16px_46px_#000b] [animation:cv-profile-menu-in_.16s_ease-out] motion-reduce:animate-none">
                  {user.role === 'admin' && <Link to="/admin/dashboard" role="menuitem" tabIndex={-1}
                    onClick={() => setDropdownOpen(false)} className={menuItem}>
                    <LayoutDashboard size={16} aria-hidden="true" /> Admin Panel
                  </Link>}
                  {profileMenu.map(({ to, label, icon: Icon, active }) => <Link key={to} to={to} state={returnState(location)} role="menuitem" tabIndex={-1}
                    onClick={() => { profileButton.current?.focus(); setDropdownOpen(false); }} aria-current={active ? 'page' : undefined}
                    className={menuItem + (active ? ' bg-red-500/20' : '')}>
                    <Icon size={16} aria-hidden="true" />{label}
                  </Link>)}
                  <div className="my-1 border-t border-white/10" role="separator" />
                  <button type="button" role="menuitem" tabIndex={-1} onClick={handleLogout} className={menuItem + ' text-red-200'}>
                    <LogOut size={16} aria-hidden="true" />Sign Out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5">
              <Link
                to="/login"
                className="px-3 py-1 rounded-full text-xs font-medium text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="px-3.5 py-1 rounded-full text-xs font-semibold text-white border transition-colors"
                style={{
                  borderColor: '#E50914',
                  background: 'rgba(229, 9, 20, 0.25)',
                }}
              >
                Sign Up
              </Link>
            </div>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => { setDropdownOpen(false); setMobileMenuOpen((v) => !v); }}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className="md:hidden shrink-0 p-1.5 rounded-full text-neutral-300 hover:text-white hover:bg-white/10"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="pointer-events-auto md:hidden w-full mt-2.5 rounded-2xl border px-4 py-4 space-y-3"
          style={{
            background: 'rgba(12, 12, 15, 0.96)',
            backdropFilter: 'blur(18px)',
            borderColor: 'rgba(255, 255, 255, 0.12)',
            boxShadow: '0 16px 40px rgba(0,0,0,0.7)',
          }}
        >
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 relative">
            <Search size={15} className="absolute left-3 text-neutral-400 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search movies..."
              className="cv-input w-full rounded-xl pl-9 pr-3 py-2 text-sm"
            />
            <button type="submit" className="cv-btn-primary px-4 py-2 rounded-xl text-xs font-semibold">
              Search
            </button>
          </form>

          <div className="flex flex-col gap-1.5 pt-1 border-t border-white/10">
            <NavLink
              to="/"
              end
              onClick={() => setMobileMenuOpen(false)}
              className={navLinkClass}
            >
              <Home size={15} />
              <span>Home</span>
            </NavLink>
            <NavLink
              to="/movies"
              onClick={() => setMobileMenuOpen(false)}
              className={navLinkClass}
            >
              <Clapperboard size={15} />
              <span>Movies</span>
            </NavLink>
            {user && (
              <NavLink
                to="/my-bookings"
                onClick={() => setMobileMenuOpen(false)}
                className={navLinkClass}
              >
                <Ticket size={15} />
                <span>My Bookings</span>
              </NavLink>
            )}

            {!user && (
              <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 text-center py-2 rounded-xl border border-white/15 text-sm text-white"
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 text-center py-2 rounded-xl text-sm font-semibold text-white bg-[#E50914]"
                >
                  Sign Up
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
