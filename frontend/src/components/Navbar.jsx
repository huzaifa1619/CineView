import { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Clapperboard,
  ChevronDown,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import BrandLogo from './BrandLogo';
import NearbyCinemas from './NearbyCinemas';

function getUserInitials(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const GLASS_PILL_STYLE = {
  background: 'rgba(14, 14, 18, 0.82)',
  backdropFilter: 'blur(18px)',
  WebkitBackdropFilter: 'blur(18px)',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  boxShadow: '0 8px 28px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
};

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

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

  async function handleLogout() {
    setDropdownOpen(false);
    setMobileMenuOpen(false);
    await logout();
    navigate('/');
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

  const initials = getUserInitials(user?.fullName);

  return (
    <header
      className="pointer-events-none fixed inset-x-0 top-3 z-40 px-[3.5%]"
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
          className="pointer-events-auto relative flex items-center gap-2 px-2 py-1.5 rounded-full"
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

          <NearbyCinemas onOpen={() => { setDropdownOpen(false); setMobileMenuOpen(false); }} />
          <span className="hidden sm:block w-px h-5 bg-white/10" aria-hidden="true" />

          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                ref={profileButton}
                type="button"
                onClick={() => { setMobileMenuOpen(false); setDropdownOpen((o) => !o); }}
                className="flex items-center gap-2 pl-1 pr-2 py-0.5 rounded-full text-sm font-medium hover:bg-white/[0.07] text-white transition-colors"
                aria-expanded={dropdownOpen}
                aria-haspopup="menu"
                aria-label={`Account menu for ${user.fullName}`}
              >
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white flex-shrink-0"
                  style={{
                    background: 'linear-gradient(135deg, #E50914 0%, #8A060D 100%)',
                    border: '1px solid rgba(255, 77, 88, 0.55)',
                  }}
                >
                  {initials}
                </span>
                <span className="hidden lg:inline max-w-[120px] truncate text-xs font-semibold">
                  {user.fullName}
                </span>
                <ChevronDown size={13} className="text-neutral-400 flex-shrink-0" />
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 top-full mt-4 w-56 z-50">
                  <div role="menu" className="cv-glass-card rounded-xl p-2">
                    <div className="px-3 py-2 border-b border-white/10 mb-1">
                      <p className="text-xs font-semibold text-white truncate">{user.fullName}</p>
                      <p className="text-[11px] text-neutral-400 truncate">{user.email}</p>
                    </div>
                    {user.role === 'admin' && (
                      <Link to="/admin/dashboard" role="menuitem" onClick={() => setDropdownOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-white hover:bg-white/10 focus-visible:bg-white/10">
                        <LayoutDashboard size={14} aria-hidden="true" /> Admin Panel
                      </Link>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#FF2632] hover:bg-white/10 transition-colors"
                    >
                      <LogOut size={14} /> Logout
                    </button>
                  </div>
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
            className="md:hidden p-1.5 rounded-full text-neutral-300 hover:text-white hover:bg-white/10"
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
