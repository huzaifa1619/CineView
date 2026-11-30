import { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, User, Search, ChevronDown, Menu, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import BrandLogo from './BrandLogo';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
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
    setSearchOpen(false);
    setMobileMenuOpen(false);
    navigate(trimmed ? `/movies?q=${encodeURIComponent(trimmed)}` : '/movies');
  }

  const navLinkClass = ({ isActive }) =>
    `relative py-1 text-sm font-medium transition-colors duration-150 ${
      isActive ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
    }`;

  return (
    <header
      className="fixed top-0 left-0 right-0 z-40"
      style={{
        background: 'rgba(8, 8, 8, 0.78)',
        backdropFilter: 'blur(14px)',
        borderBottom: '1px solid rgba(255, 255, 255, 0.07)',
      }}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between px-6 md:px-10 h-16">
        <Link to="/" className="flex-shrink-0">
          <BrandLogo size="sm" />
        </Link>

        {/* Center Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-8" aria-label="Primary navigation">
          <NavLink to="/" end className={navLinkClass}>
            {({ isActive }) => (
              <>
                Home
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-1 h-0.5 rounded-full bg-[#E50914]" />
                )}
              </>
            )}
          </NavLink>
          <NavLink to="/movies" className={navLinkClass}>
            {({ isActive }) => (
              <>
                Movies
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-1 h-0.5 rounded-full bg-[#E50914]" />
                )}
              </>
            )}
          </NavLink>
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-3">
          {searchOpen ? (
            <form onSubmit={handleSearchSubmit} className="hidden sm:flex items-center gap-1.5">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search movies..."
                autoFocus
                className="cv-input rounded-full px-3.5 py-1.5 text-xs w-44"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="p-1.5 text-neutral-400 hover:text-white"
              >
                <X size={16} />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search movies"
              className="hidden sm:flex p-2 rounded-full text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <Search size={17} />
            </button>
          )}

          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen((o) => !o)}
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-full text-sm font-medium border border-white/15 bg-white/5 hover:bg-white/10 text-white transition-colors"
                aria-expanded={dropdownOpen}
                aria-haspopup="menu"
              >
                <User size={15} className="text-[#E50914]" />
                <span className="hidden sm:inline max-w-[140px] truncate">{user.fullName}</span>
                <ChevronDown size={14} className="text-neutral-400" />
              </button>

              {dropdownOpen && (
                <div
                  role="menu"
                  className="cv-glass-card absolute right-0 mt-2 w-56 rounded-xl p-2 z-50"
                >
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
              )}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2.5">
              <Link
                to="/login"
                className="px-4 py-1.5 rounded-full text-sm font-medium text-[#A3A3A3] hover:text-white transition-colors"
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="px-4 py-1.5 rounded-full text-sm font-semibold text-white border transition-all duration-150"
                style={{ borderColor: '#E50914', background: 'rgba(229,9,20,0.2)' }}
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
            className="md:hidden p-2 rounded-lg text-neutral-300 hover:text-white hover:bg-white/10"
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-white/10 px-6 py-4 space-y-3 bg-[#080808]/95">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search movies..."
              className="cv-input w-full rounded-lg px-3 py-2 text-sm"
            />
            <button type="submit" className="cv-btn-primary px-3 py-2 rounded-lg text-xs font-semibold">
              Go
            </button>
          </form>
          <div className="flex flex-col gap-2">
            <Link to="/" onClick={() => setMobileMenuOpen(false)} className="text-sm text-white py-1">
              Home
            </Link>
            <Link to="/movies" onClick={() => setMobileMenuOpen(false)} className="text-sm text-white py-1">
              Movies
            </Link>
            {!user && (
              <div className="flex gap-2 pt-2">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 text-center py-2 rounded-lg border border-white/20 text-sm text-white"
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 text-center py-2 rounded-lg text-sm font-semibold text-white bg-[#E50914]"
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
