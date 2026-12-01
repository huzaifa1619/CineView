import { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Clapperboard,
  ChevronDown,
  Home,
  LogOut,
  Menu,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import BrandLogo from './BrandLogo';

function getUserInitials(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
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
    `inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold border transition-all duration-150 ${
      isActive
        ? 'text-white bg-[#E50914]/20 border-[#E50914]/55 shadow-[0_0_14px_rgba(229,9,20,0.24)]'
        : 'text-neutral-300 border-transparent hover:text-white hover:bg-white/[0.06]'
    }`;

  const initials = getUserInitials(user?.fullName);

  return (
    <header className="fixed top-3 left-0 right-0 z-40 px-3 sm:px-6 md:px-10 pointer-events-none">
      <div
        className="pointer-events-auto max-w-7xl mx-auto rounded-2xl h-[70px] sm:h-[74px] px-4 sm:px-6 flex items-center justify-between gap-3"
        style={{
          background:
            'linear-gradient(90deg, rgba(22, 10, 12, 0.90) 0%, rgba(12, 12, 15, 0.92) 50%, rgba(22, 10, 12, 0.90) 100%)',
          backdropFilter: 'blur(18px)',
          border: '1px solid rgba(229, 9, 20, 0.28)',
          boxShadow:
            '0 12px 36px rgba(0, 0, 0, 0.6), 0 0 28px rgba(229, 9, 20, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
        }}
      >
        {/* Left: Brand Logo + Divider */}
        <div className="flex items-center gap-4 flex-shrink-0">
          <Link to="/" className="flex-shrink-0">
            <BrandLogo size="sm" />
          </Link>
          <span className="hidden md:block w-px h-6 bg-white/10" aria-hidden="true" />
        </div>

        {/* Center Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-1.5 lg:gap-2.5" aria-label="Primary navigation">
          <NavLink to="/" end className={navLinkClass}>
            <Home size={15} className="flex-shrink-0" />
            <span>Home</span>
          </NavLink>
          <NavLink to="/movies" className={navLinkClass}>
            <Clapperboard size={15} className="flex-shrink-0" />
            <span>Movies</span>
          </NavLink>
          {user && (
            <NavLink to="/my-bookings" className={navLinkClass}>
              <Ticket size={15} className="flex-shrink-0" />
              <span>My Bookings</span>
            </NavLink>
          )}
        </nav>

        {/* Right: Compact Search Bar + Auth/Profile */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <form onSubmit={handleSearchSubmit} className="hidden sm:flex items-center relative">
            <Search
              size={15}
              className="absolute left-3.5 text-neutral-400 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search movies..."
              aria-label="Search movies"
              className="pl-9 pr-3.5 py-2 rounded-full text-xs text-white placeholder-neutral-400 w-36 md:w-44 lg:w-56 bg-white/[0.05] border border-white/15 focus:outline-none focus:border-[#E50914] transition-colors"
            />
          </form>

          <span className="hidden sm:block w-px h-6 bg-white/10" aria-hidden="true" />

          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen((o) => !o)}
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-full text-sm font-medium border border-white/15 bg-white/[0.04] hover:bg-white/10 text-white transition-colors"
                aria-expanded={dropdownOpen}
                aria-haspopup="menu"
                aria-label={`Account menu for ${user.fullName}`}
              >
                <span
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold text-white flex-shrink-0"
                  style={{
                    background: 'linear-gradient(135deg, #E50914 0%, #8A060D 100%)',
                    border: '1px solid rgba(255, 77, 88, 0.55)',
                    boxShadow: '0 0 12px rgba(229, 9, 20, 0.35)',
                  }}
                >
                  {initials}
                </span>
                <span className="hidden lg:inline max-w-[130px] truncate text-xs font-semibold">
                  {user.fullName}
                </span>
                <ChevronDown size={14} className="text-neutral-400 flex-shrink-0" />
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 top-full mt-6 w-56 z-50">
                  <div role="menu" className="cv-glass-card rounded-xl p-2">
                    <div className="px-3 py-2 border-b border-white/10 mb-1">
                      <p className="text-xs font-semibold text-white truncate">{user.fullName}</p>
                      <p className="text-[11px] text-neutral-400 truncate">{user.email}</p>
                    </div>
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
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/login"
                className="px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium text-neutral-300 hover:text-white hover:bg-white/5 transition-colors"
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold text-white border transition-all duration-150"
                style={{
                  borderColor: '#E50914',
                  background: 'rgba(229, 9, 20, 0.22)',
                  boxShadow: '0 0 12px rgba(229, 9, 20, 0.22)',
                }}
              >
                Sign Up
              </Link>
            </div>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-xl text-neutral-300 hover:text-white hover:bg-white/10"
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="pointer-events-auto md:hidden max-w-7xl mx-auto mt-2 rounded-2xl border px-4 py-4 space-y-3"
          style={{
            background: 'rgba(12, 12, 15, 0.96)',
            backdropFilter: 'blur(18px)',
            borderColor: 'rgba(229, 9, 20, 0.28)',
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
