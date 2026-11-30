import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import BrandLogo from './BrandLogo';
import { LogOut, User } from 'lucide-react';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate         = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <nav
      className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-6 md:px-10 h-16"
      style={{ background: 'rgba(8,8,8,0.72)', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}
    >
      <Link to="/" className="flex-shrink-0">
        <BrandLogo size="sm" />
      </Link>

      <div className="hidden md:flex items-center gap-8">
        {[['/', 'Home'], ['/booking', 'Book Now']].map(([path, label]) => (
          <Link
            key={path}
            to={path}
            className="text-sm font-medium transition-colors duration-150"
            style={{ color: '#A3A3A3' }}
            onMouseEnter={(e) => (e.target.style.color = '#fff')}
            onMouseLeave={(e) => (e.target.style.color = '#A3A3A3')}
          >
            {label}
          </Link>
        ))}
      </div>

      <div className="flex items-center gap-3">
        {user ? (
          <>
            <span className="hidden sm:flex items-center gap-2 text-sm" style={{ color: '#A3A3A3' }}>
              <User size={15} /> {user.fullName}
            </span>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-medium border transition-colors duration-150"
              style={{ borderColor: 'rgba(229,9,20,0.6)', color: '#E50914' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(229,9,20,0.12)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <LogOut size={14} /> Logout
            </button>
          </>
        ) : (
          <>
            <Link
              to="/login"
              className="hidden sm:block text-sm font-medium transition-colors duration-150"
              style={{ color: '#A3A3A3' }}
              onMouseEnter={(e) => (e.target.style.color = '#fff')}
              onMouseLeave={(e) => (e.target.style.color = '#A3A3A3')}
            >
              Login
            </Link>
            <Link
              to="/signup"
              className="px-4 py-1.5 rounded-full text-sm font-semibold text-white border transition-all duration-150"
              style={{ borderColor: '#E50914', background: 'rgba(229,9,20,0.15)' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(229,9,20,0.3)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(229,9,20,0.15)'; }}
            >
              Sign Up
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}
