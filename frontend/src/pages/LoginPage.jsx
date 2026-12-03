import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { Mail, Lock, Loader2, AlertCircle } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import InputField from '../components/InputField';
import { useAuth } from '../hooks/useAuth';
import { loginUser } from '../services/authService';
import { getSafeRedirectPath } from '../utils/redirect';
import cinemaBg from '../assets/cinema-bg.jpg';

export default function LoginPage() {
  const { login }    = useAuth();
  const navigate     = useNavigate();
  const location     = useLocation();
  const params       = new URLSearchParams(location.search);
  const redirectTo   = getSafeRedirectPath(params.get('redirect'), '/');

  const [form, setForm]         = useState({ email: '', password: '' });
  const [errors, setErrors]     = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading]   = useState(false);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: '' }));
    setServerError('');
  }

  function validate() {
    const errs = {};
    if (!form.email.trim()) errs.email = 'Email is required.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = 'Enter a valid email address.';
    if (!form.password) errs.password = 'Password is required.';
    return errs;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setLoading(true);
    setServerError('');
    try {
      const data = await loginUser({ email: form.email, password: form.password });
      login(data.user);
      const hasExplicitRedirect = Boolean(params.get('redirect'));
      const destination =
        !hasExplicitRedirect && data.user?.role === 'admin' ? '/admin/dashboard' : redirectTo;
      navigate(destination, { replace: true });
    } catch (err) {
      if (err.errors) {
        setErrors(err.errors);
      } else {
        setServerError(err.message || 'Login failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden">
      {/* Cinematic background */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${cinemaBg})`, filter: 'blur(7px) brightness(0.62)', transform: 'scale(1.06)' }}
        aria-hidden="true"
      />
      {/* Dark overlay with subtle red bottom vignette */}
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(to bottom, rgba(8,8,8,0.32) 0%, rgba(8,8,8,0.52) 100%)' }}
        aria-hidden="true"
      />

      {/* Navbar */}
      <nav className="absolute top-0 left-0 right-0 flex items-center justify-between px-8 h-16 z-20">
        <Link to="/"><BrandLogo size="sm" /></Link>
        <div className="hidden md:flex items-center gap-7">
          {[['/', 'Home'], ['/booking', 'Book Now']].map(([p, l]) => (
            <Link key={p} to={p} className="text-sm font-medium transition-colors" style={{ color: '#A3A3A3' }}
              onMouseEnter={(e) => (e.target.style.color = '#fff')}
              onMouseLeave={(e) => (e.target.style.color = '#A3A3A3')}
            >{l}</Link>
          ))}
        </div>
        <Link
          to={redirectTo !== '/' ? `/signup?redirect=${encodeURIComponent(redirectTo)}` : '/signup'}
          className="px-5 py-1.5 rounded-full text-sm font-semibold text-white border transition-all"
          style={{ borderColor: '#E50914' }}
          onMouseEnter={(e) => { e.currentTarget.style.background='rgba(229,9,20,0.25)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background='transparent'; }}
        >Sign Up</Link>
      </nav>

      {/* Auth card */}
      <div
        className="cv-glass-card relative z-10 w-full max-w-sm mx-4 rounded-2xl px-8 py-10 flex flex-col items-center gap-6"
        style={{ boxShadow: '0 0 60px rgba(229,9,20,0.18), 0 32px 64px rgba(0,0,0,0.8)' }}
      >
        <BrandLogo size="md" />

        {serverError && (
          <div className="w-full flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm"
            style={{ background: 'rgba(229,9,20,0.12)', border: '1px solid rgba(229,9,20,0.4)', color: '#FF2632' }}>
            <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="w-full flex flex-col gap-4" noValidate>
          <InputField
            name="email"
            type="email"
            placeholder="Email"
            icon={Mail}
            value={form.email}
            onChange={handleChange}
            error={errors.email}
            autoComplete="email"
            disabled={loading}
          />
          <InputField
            name="password"
            type="password"
            placeholder="Password"
            icon={Lock}
            value={form.password}
            onChange={handleChange}
            error={errors.password}
            autoComplete="current-password"
            disabled={loading}
          />

          <button
            type="submit"
            disabled={loading}
            className="cv-btn-primary w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm mt-1"
          >
            {loading ? <><Loader2 size={16} className="animate-spin" /> Signing in…</> : 'Login'}
          </button>
        </form>

        <div className="w-full flex flex-col items-center gap-3">
          <div className="w-full h-px" style={{ background: 'rgba(255,255,255,0.1)' }} />
          <p className="text-sm" style={{ color: '#A3A3A3' }}>
            Don't have an account?{' '}
            <Link
              to={redirectTo !== '/' ? `/signup?redirect=${encodeURIComponent(redirectTo)}` : '/signup'}
              className="font-semibold transition-colors"
              style={{ color: '#E50914' }}
              onMouseEnter={(e) => (e.target.style.color = '#FF2632')}
              onMouseLeave={(e) => (e.target.style.color = '#E50914')}
            >
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
