import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import BrandLogo from '../components/BrandLogo';
import { Ticket, Info, LogOut } from 'lucide-react';

/**
 * MODULE 1 — Booking Demo Page
 * This is a temporary protected page that demonstrates authentication redirection.
 * Actual seat selection and booking will be implemented in Module 4.
 */
export default function BookingDemoPage() {
  const { user, logout } = useAuth();

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'linear-gradient(135deg, #080808 0%, #121212 100%)' }}
    >
      <nav
        className="flex items-center justify-between px-8 h-16 border-b"
        style={{ borderColor: 'rgba(255,255,255,0.08)', background: 'rgba(8,8,8,0.8)', backdropFilter: 'blur(12px)' }}
      >
        <Link to="/"><BrandLogo size="sm" /></Link>
        <div className="flex items-center gap-4">
          <span className="text-sm" style={{ color: '#A3A3A3' }}>
            {user?.fullName}
          </span>
          <button
            onClick={logout}
            className="flex items-center gap-2 text-sm transition-colors"
            style={{ color: '#A3A3A3' }}
            onMouseEnter={(e) => (e.currentTarget.style.color = '#E50914')}
            onMouseLeave={(e) => (e.currentTarget.style.color = '#A3A3A3')}
          >
            <LogOut size={15} /> Logout
          </button>
        </div>
      </nav>

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
        {/* Demo banner */}
        <div
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold mb-8 uppercase tracking-widest"
          style={{ background: 'rgba(229,9,20,0.15)', border: '1px solid rgba(229,9,20,0.5)', color: '#E50914' }}
        >
          <Info size={12} /> Module 1 — Authentication Demo
        </div>

        <div
          className="cv-glass-card rounded-2xl px-8 py-10 max-w-lg w-full flex flex-col items-center gap-5"
        >
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center"
            style={{ background: 'rgba(229,9,20,0.15)', border: '1px solid rgba(229,9,20,0.3)' }}
          >
            <Ticket size={30} style={{ color: '#E50914' }} />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-white mb-2">Protected Route Demo</h1>
            <p className="text-sm leading-relaxed" style={{ color: '#A3A3A3' }}>
              You are authenticated as{' '}
              <span className="font-semibold text-white">{user?.fullName}</span>{' '}
              (<span style={{ color: '#E50914' }}>{user?.role}</span>).
            </p>
            <p className="text-sm mt-2" style={{ color: '#A3A3A3' }}>
              The interactive seat map, showtime selection, and payment flow will be built in Modules 3–5.
              This page confirms that unauthenticated users are redirected here after login.
            </p>
          </div>

          <div className="w-full h-px" style={{ background: 'rgba(255,255,255,0.1)' }} />

          <div className="flex flex-col sm:flex-row gap-3 w-full">
            <Link
              to="/"
              className="flex-1 text-center py-2.5 rounded-xl text-sm font-semibold border transition-all"
              style={{ borderColor: 'rgba(255,255,255,0.2)', color: '#fff', background: 'rgba(255,255,255,0.06)' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
            >
              Back to Home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
