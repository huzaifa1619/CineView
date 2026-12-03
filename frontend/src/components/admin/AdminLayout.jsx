import { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Film,
  Building2,
  CalendarClock,
  Ticket,
  Users,
  BarChart3,
  Home,
  ChevronDown,
  ExternalLink,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useScrollLock } from '../../hooks/useScrollLock';
import BrandLogo from '../BrandLogo';
import '../../styles/admin.css';

const NAV_ITEMS = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Movies', to: '/admin/movies', icon: Film },
  { label: 'Cinemas', to: '/admin/cinemas', icon: Building2 },
  { label: 'Showtimes', to: '/admin/showtimes', icon: CalendarClock },
  { label: 'Bookings', to: '/admin/bookings', icon: Ticket },
  { label: 'Users', to: '/admin/users', icon: Users },
  { label: 'Reports & Analytics', to: '/admin/reports', icon: BarChart3 },
];

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AdminLayout({ children, pageTitle }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const contentRef = useRef(null);
  const openMenu = useRef(null);
  const closeMenu = useRef(null);
  useScrollLock(sidebarOpen);

  useEffect(() => {
    if (!sidebarOpen) return;
    const content = contentRef.current;
    const trigger = openMenu.current;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) setSidebarOpen(false); };
    content.inert = true;
    closeMenu.current?.focus({ preventScroll: true });
    desktop.addEventListener('change', closeOnDesktop);
    closeOnDesktop();
    return () => {
      desktop.removeEventListener('change', closeOnDesktop);
      content.inert = false;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [sidebarOpen]);

  useEffect(() => {
    function handleOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
        setSidebarOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const currentNav =
    NAV_ITEMS.find((item) => location.pathname.startsWith(item.to)) || NAV_ITEMS[0];
  const breadcrumbLabel = pageTitle || currentNav.label;

  async function handleLogout() {
    setDropdownOpen(false);
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="admin-shell min-h-screen flex text-white font-sans">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        id="admin-sidebar"
        role={sidebarOpen ? 'dialog' : undefined}
        aria-modal={sidebarOpen ? true : undefined}
        aria-label={sidebarOpen ? 'Administrator menu' : undefined}
        className={`admin-sidebar fixed inset-y-0 left-0 z-50 w-60 shrink-0 overflow-y-auto transition-transform duration-200 lg:visible lg:translate-x-0 ${
          sidebarOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        }`}
      >
        <div>
          {/* Brand Header */}
          <div className="px-6 pt-6 pb-6 flex items-center justify-between border-b border-white/[0.06]">
            <Link to="/admin/dashboard" onClick={() => setSidebarOpen(false)} className="flex flex-col gap-0.5">
              <BrandLogo size="md" />
              <span className="text-xs font-medium text-zinc-400 pl-11">
                Admin Panel
              </span>
            </Link>
            <button
              ref={closeMenu}
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="px-3 py-5 space-y-1.5" aria-label="Admin navigation">
            {NAV_ITEMS.map(({ label, to, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? 'text-white bg-gradient-to-r from-[#E50914]/25 to-[#E50914]/10 border border-[#E50914]/40 shadow-[0_0_20px_rgba(229,9,20,0.18)]'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-[#FF3B47]' : 'text-zinc-400'}`} />
                    <span>{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col" ref={contentRef}>
        {/* Top Header */}
        <header
          className="sticky top-0 z-30 h-16 px-4 sm:px-6 flex items-center justify-between gap-4 backdrop-blur-md"
          style={{
            background: 'rgba(10, 10, 14, 0.86)',
            borderBottom: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              ref={openMenu}
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-white/5"
              aria-label="Open admin menu"
              aria-expanded={sidebarOpen}
              aria-controls="admin-sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav className="flex items-center gap-2 text-sm text-zinc-400 truncate" aria-label="Breadcrumb">
              <Link
                to="/admin/dashboard"
                className="hover:text-white transition-colors flex items-center"
                title="Admin Dashboard"
              >
                <Home className="w-4 h-4" />
              </Link>
              <span className="text-zinc-600">/</span>
              <span className="text-white font-medium truncate">{breadcrumbLabel}</span>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#E50914]" />
              <span>View Customer Website</span>
            </Link>

            {/* Admin Profile Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen((v) => !v)}
                aria-label="Administrator account"
                aria-expanded={dropdownOpen}
                className="flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] transition-colors"
              >
                <span className="w-8 h-8 rounded-full bg-[#E50914] text-white text-xs font-bold flex items-center justify-center shadow-[0_0_12px_rgba(229,9,20,0.4)]">
                  {getInitials(user?.fullName)}
                </span>
                <div className="hidden sm:flex flex-col items-start leading-tight">
                  <span className="text-xs font-semibold text-white">{user?.fullName || 'Admin'}</span>
                  <span className="text-[10px] text-zinc-400">Administrator</span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              </button>

              {dropdownOpen && (
                <div
                  className="absolute right-0 mt-2.5 w-56 rounded-xl py-2 z-50"
                  style={{
                    background: '#131318',
                    border: '1px solid rgba(255,255,255,0.1)',
                    boxShadow: '0 16px 40px rgba(0,0,0,0.75)',
                  }}
                >
                  <div className="px-4 py-2.5 border-b border-white/[0.07]">
                    <p className="text-sm font-semibold text-white truncate">{user?.fullName}</p>
                    <p className="text-xs text-zinc-400 truncate">{user?.email}</p>
                  </div>
                  <Link
                    to="/"
                    onClick={() => setDropdownOpen(false)}
                    className="sm:hidden flex items-center gap-2 px-4 py-2 text-xs text-zinc-300 hover:text-white hover:bg-white/[0.05]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    View Customer Website
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-4 py-2 text-xs font-medium text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1640px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
