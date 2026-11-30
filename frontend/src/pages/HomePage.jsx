import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import BrandLogo from '../components/BrandLogo';
import { Ticket, ChevronRight, Film, Star, LogOut } from 'lucide-react';
import cinemaBg from '../assets/cinema-bg.jpg';

export default function HomePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="relative min-h-screen flex flex-col overflow-hidden">
      {/* Full-screen cinematic background */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${cinemaBg})`, filter: 'brightness(0.38)' }}
        aria-hidden="true"
      />
      {/* Gradient vignette: darker bottom so the hero text reads clearly */}
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(to bottom, rgba(8,8,8,0.3) 0%, rgba(8,8,8,0.0) 40%, rgba(8,8,8,0.75) 100%)' }}
        aria-hidden="true"
      />
      {/* Subtle red ambient glow at bottom */}
      <div
        className="absolute bottom-0 left-1/2 -translate-x-1/2 w-3/4 h-48 rounded-full"
        style={{ background: 'radial-gradient(ellipse, rgba(229,9,20,0.18) 0%, transparent 70%)', filter: 'blur(40px)' }}
        aria-hidden="true"
      />

      {/* ───────── Navbar ───────── */}
      <nav
        className="relative z-30 flex items-center justify-between px-6 md:px-12 h-16"
        style={{ background: 'rgba(8,8,8,0.6)', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}
      >
        <BrandLogo size="sm" />

        <div className="hidden md:flex items-center gap-8">
          {[['/', 'Home'], ['/booking', 'Book Now']].map(([p, l]) => (
            <Link key={p} to={p} className="text-sm font-medium transition-colors" style={{ color: '#A3A3A3' }}
              onMouseEnter={(e) => (e.target.style.color = '#fff')}
              onMouseLeave={(e) => (e.target.style.color = '#A3A3A3')}
            >{l}</Link>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <span className="hidden sm:inline text-sm font-medium" style={{ color: '#A3A3A3' }}>
                Welcome, <span className="text-white font-semibold">{user.fullName}</span>
              </span>
              <button
                onClick={logout}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-medium border transition-colors"
                style={{ borderColor: 'rgba(229,9,20,0.6)', color: '#E50914' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(229,9,20,0.12)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              >
                <LogOut size={14} /> Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-sm font-medium transition-colors" style={{ color: '#A3A3A3' }}
                onMouseEnter={(e) => (e.target.style.color = '#fff')}
                onMouseLeave={(e) => (e.target.style.color = '#A3A3A3')}
              >Login</Link>
              <Link
                to="/signup"
                className="px-4 py-1.5 rounded-full text-sm font-semibold text-white transition-all"
                style={{ background: 'rgba(229,9,20,0.85)', boxShadow: '0 0 20px rgba(229,9,20,0.4)' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#E50914'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(229,9,20,0.85)'; }}
              >Sign Up</Link>
            </>
          )}
        </div>
      </nav>

      {/* ───────── Hero ───────── */}
      <main className="relative z-20 flex flex-1 flex-col items-center justify-center text-center px-6 py-24">
        {/* Badge */}
        <div
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold mb-6"
          style={{ background: 'rgba(229,9,20,0.15)', border: '1px solid rgba(229,9,20,0.4)', color: '#E50914' }}
        >
          <Star size={11} fill="#E50914" />
          Premium Cinematic Experience
          <Star size={11} fill="#E50914" />
        </div>

        <h1 className="text-5xl md:text-7xl font-black tracking-tight leading-none mb-5 max-w-3xl">
          <span className="text-white">Your Cinema,</span>
          <br />
          <span style={{
            background: 'linear-gradient(90deg, #E50914, #FF2632)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}>Redefined.</span>
        </h1>

        <p className="text-base md:text-lg max-w-xl mb-10 leading-relaxed" style={{ color: '#A3A3A3' }}>
          Book tickets for the latest blockbusters in seconds. Premium seats, real-time availability,
          and a seamless experience from selection to show.
        </p>

        <div className="flex flex-col sm:flex-row items-center gap-4">
          <button
            onClick={() => navigate(user ? '/booking' : '/login?redirect=%2Fbooking')}
            className="cv-btn-primary flex items-center gap-2.5 px-8 py-3.5 rounded-full font-bold text-sm"
            style={{ fontSize: '0.95rem' }}
          >
            <Ticket size={18} />
            Book Now
            <ChevronRight size={16} />
          </button>
          {!user && (
            <Link
              to="/login"
              className="flex items-center gap-2 px-8 py-3.5 rounded-full font-semibold text-sm border transition-all duration-200"
              style={{ borderColor: 'rgba(255,255,255,0.25)', color: '#fff', background: 'rgba(255,255,255,0.06)' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
            >
              Sign In
            </Link>
          )}
        </div>

        {/* Feature chips */}
        <div className="flex flex-wrap justify-center gap-3 mt-16">
          {['Instant Booking', 'Real-Time Availability', 'Digital Tickets', 'All Major Cinemas'].map((f) => (
            <span
              key={f}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium"
              style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)', color: '#A3A3A3' }}
            >
              <Film size={10} style={{ color: '#E50914' }} />
              {f}
            </span>
          ))}
        </div>
      </main>
    </div>
  );
}
