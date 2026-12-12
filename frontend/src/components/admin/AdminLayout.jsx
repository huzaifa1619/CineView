import { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Clapperboard,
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
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useScrollLock } from '../../hooks/useScrollLock';
import BrandLogo from '../BrandLogo';
import AccountAvatar from '../AccountAvatar';
import { AdminConfirm } from './AdminUi';
import '../../styles/admin.css';

const OPERATIONS = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: Home },
  { label: 'Movies', to: '/admin/movies', icon: Clapperboard },
  { label: 'Cinemas', to: '/admin/cinemas', icon: Building2 },
  { label: 'Showtimes', to: '/admin/showtimes', icon: CalendarClock },
];
const BUSINESS = [
  { label: 'Users', to: '/admin/users', icon: Users },
  { label: 'Bookings', to: '/admin/bookings', icon: Ticket },
  { label: 'Reports & Analytics', to: '/admin/reports', icon: BarChart3 },
];
const groups = [['Operations', OPERATIONS], ['Business', BUSINESS]];

export default function AdminLayout({ children, pageTitle, heading, draft }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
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
        if (dropdownRef.current?.contains(document.activeElement)) dropdownRef.current.querySelector('button')?.focus();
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
    setDropdownOpen(false);
  }, [location.pathname]);

  const currentNav =
    [...OPERATIONS, ...BUSINESS].find((item) => location.pathname.startsWith(item.to)) || OPERATIONS[0];
  const breadcrumbLabel = pageTitle || currentNav.label;

  async function handleLogout() {
    setDropdownOpen(false);
    await logout();
    navigate('/login', { replace: true });
  }

  function requestLogout() {
    if (draft?.saving) return;
    if (draft?.dirty) { setDropdownOpen(false); setConfirmLogout(true); }
    else handleLogout();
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
        className={`admin-sidebar fixed inset-y-0 left-0 z-50 shrink-0 overflow-y-auto transition-transform duration-200 motion-reduce:transition-none lg:visible lg:translate-x-0 ${
          sidebarOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        }`}
      >
        <div>
          {/* Brand Header */}
          <div className="admin-brand flex items-center justify-between">
            <Link to="/admin/dashboard" onClick={() => setSidebarOpen(false)} className="flex flex-col gap-0.5">
              <BrandLogo size="md" />
              <span className="pl-11 text-xs font-medium text-zinc-300">
                Admin Portal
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
          <nav className="admin-nav" aria-label="Admin navigation">
            {groups.map(([group, items]) => <div key={group} className="admin-nav-group" role="group" aria-label={group}>
              <p aria-hidden="true" className="admin-nav-label">{group}</p>
              {items.map(({ label, to, icon: Icon }) => (
                <NavLink key={to} to={to} onClick={() => setSidebarOpen(false)} className="admin-nav-link">
                  <Icon size={20} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>)}
          </nav>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col" ref={contentRef}>
        {/* Top Header */}
        <header className={`admin-header ${heading ? 'admin-header--dashboard' : 'sticky top-0'}`}>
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

            {heading || <nav className="flex items-center gap-2 text-sm text-zinc-400 truncate" aria-label="Breadcrumb">
              <Link
                to="/admin/dashboard"
                className="hover:text-white transition-colors flex items-center"
                title="Admin Dashboard"
              >
                <Home className="w-4 h-4" />
              </Link>
              <span className="text-zinc-600">/</span>
              <span className="text-white font-medium truncate">{breadcrumbLabel}</span>
            </nav>}
          </div>

          <div className="flex items-center gap-3">
            <span className="admin-website-link">
              <Link to="/" className="admin-button admin-button--secondary">
                <ExternalLink size={14} aria-hidden="true" /> View Customer Website
              </Link>
            </span>

            {/* Admin Profile Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen((v) => !v)}
                aria-label="Administrator account"
                aria-expanded={dropdownOpen}
                className="admin-profile"
              >
                <AccountAvatar user={user} className="admin-profile-avatar" />
                <div className="hidden sm:flex flex-col items-start leading-tight">
                  <span className="text-xs font-semibold text-white">{user?.fullName || 'Admin'}</span>
                  <span className="text-[10px] text-zinc-400">Administrator</span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              </button>

              {dropdownOpen && (
                <div className="admin-profile-menu absolute right-0 z-50 mt-2.5 w-56 rounded-xl py-2">
                  <div className="px-4 py-2.5 border-b border-white/[0.07]">
                    <p className="text-sm font-semibold text-white truncate">{user?.fullName}</p>
                    <p className="text-xs text-zinc-400 truncate">{user?.email}</p>
                  </div>
                  <Link
                    to="/"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2 px-4 py-2.5 text-sm text-zinc-300 hover:text-white hover:bg-white/[0.05]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    View Customer Website
                  </Link>
                  <Link to="/account" onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2 px-4 py-2.5 text-sm text-zinc-300 hover:bg-white/[0.05] hover:text-white">
                    <User className="w-3.5 h-3.5" aria-hidden="true" /> My Account
                  </Link>
                  <button
                    type="button"
                    onClick={requestLogout}
                    disabled={draft?.saving}
                    className="w-full flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-red-300 hover:bg-red-500/10 transition-colors"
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
        <main className={`admin-content flex-1 ${heading ? 'admin-content--dashboard' : ''}`}>
          {children}
        </main>
      </div>
      {confirmLogout && <AdminConfirm title="Discard edits and log out?" onCancel={() => setConfirmLogout(false)} onConfirm={handleLogout}>
        Your unsaved changes will be lost.
      </AdminConfirm>}
    </div>
  );
}
