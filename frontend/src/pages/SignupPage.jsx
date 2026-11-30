import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { User, Mail, Lock, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import InputField from '../components/InputField';
import { useAuth } from '../hooks/useAuth';
import { registerUser } from '../services/authService';
import { getSafeRedirectPath } from '../utils/redirect';
import cinemaBg from '../assets/cinema-bg.jpg';

const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { label: 'At most 72 bytes (bcrypt limit)', test: (p) => new TextEncoder().encode(p).length <= 72 },
];

export default function SignupPage() {
  const { login } = useAuth();
  const navigate  = useNavigate();
  const location  = useLocation();
  const params    = new URLSearchParams(location.search);
  const redirectTo = getSafeRedirectPath(params.get('redirect'), '/');

  const [form, setForm]       = useState({ fullName: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors]   = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState({});

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: '' }));
    setServerError('');
  }

  function handleBlur(e) {
    setTouched((t) => ({ ...t, [e.target.name]: true }));
  }

  function validate() {
    const errs = {};
    if (!form.fullName.trim() || form.fullName.trim().length < 2) errs.fullName = 'Full name must be at least 2 characters.';
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = 'Enter a valid email address.';
    if (!form.password || form.password.length < 8) errs.password = 'Password must be at least 8 characters.';
    else if (new TextEncoder().encode(form.password).length > 72) errs.password = 'Password exceeds the 72-byte bcrypt limit.';
    if (form.password !== form.confirmPassword) errs.confirmPassword = 'Passwords do not match.';
    return errs;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); setTouched({ fullName: true, email: true, password: true, confirmPassword: true }); return; }

    setLoading(true);
    setServerError('');
    try {
      const data = await registerUser(form);
      login(data.user);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err.errors) setErrors(err.errors);
      else setServerError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  const showPasswordRules = touched.password && form.password.length > 0;

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden py-8">
      {/* Cinematic background */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${cinemaBg})`, filter: 'blur(7px) brightness(0.62)', transform: 'scale(1.06)' }}
        aria-hidden="true"
      />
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
          to={redirectTo !== '/' ? `/login?redirect=${encodeURIComponent(redirectTo)}` : '/login'}
          className="px-5 py-1.5 rounded-full text-sm font-semibold border transition-all"
          style={{ borderColor: '#E50914', color: '#fff' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(229,9,20,0.25)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
        >Login</Link>
      </nav>

      {/* Auth card */}
      <div
        className="cv-glass-card relative z-10 w-full max-w-sm mx-4 rounded-2xl px-8 py-9 flex flex-col items-center gap-5"
        style={{ boxShadow: '0 0 60px rgba(229,9,20,0.18), 0 32px 64px rgba(0,0,0,0.8)' }}
      >
        <h1 className="text-2xl font-bold tracking-tight">
          <span className="text-white">Create </span>
          <span style={{ color: '#E50914' }}>Account</span>
        </h1>

        {serverError && (
          <div className="w-full flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm"
            style={{ background: 'rgba(229,9,20,0.12)', border: '1px solid rgba(229,9,20,0.4)', color: '#FF2632' }}>
            <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="w-full flex flex-col gap-3.5" noValidate>
          <InputField
            name="fullName"
            type="text"
            placeholder="Name"
            icon={User}
            value={form.fullName}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.fullName}
            autoComplete="name"
            disabled={loading}
          />
          <InputField
            name="email"
            type="email"
            placeholder="Email"
            icon={Mail}
            value={form.email}
            onChange={handleChange}
            onBlur={handleBlur}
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
            onBlur={handleBlur}
            error={errors.password}
            autoComplete="new-password"
            disabled={loading}
          />

          {/* Real-time password requirements */}
          {showPasswordRules && (
            <ul className="flex flex-col gap-1 pl-1">
              {PASSWORD_RULES.map((rule) => {
                const ok = rule.test(form.password);
                return (
                  <li key={rule.label} className="flex items-center gap-2 text-xs"
                    style={{ color: ok ? '#4ade80' : '#A3A3A3' }}>
                    <CheckCircle2 size={12} style={{ color: ok ? '#4ade80' : 'rgba(255,255,255,0.3)' }} />
                    {rule.label}
                  </li>
                );
              })}
            </ul>
          )}

          <InputField
            name="confirmPassword"
            type="password"
            placeholder="Confirm Password"
            icon={Lock}
            value={form.confirmPassword}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.confirmPassword}
            autoComplete="new-password"
            disabled={loading}
          />

          <button
            type="submit"
            disabled={loading}
            className="cv-btn-primary w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm mt-1"
          >
            {loading ? <><Loader2 size={16} className="animate-spin" /> Creating account…</> : 'Create Account'}
          </button>
        </form>

        <div className="w-full flex flex-col items-center gap-3">
          <div className="w-full h-px" style={{ background: 'rgba(255,255,255,0.1)' }} />
          <p className="text-sm" style={{ color: '#A3A3A3' }}>
            Already have an account?{' '}
            <Link
              to={redirectTo !== '/' ? `/login?redirect=${encodeURIComponent(redirectTo)}` : '/login'}
              className="font-semibold transition-colors"
              style={{ color: '#E50914' }}
              onMouseEnter={(e) => (e.target.style.color = '#FF2632')}
              onMouseLeave={(e) => (e.target.style.color = '#E50914')}
            >Login</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
