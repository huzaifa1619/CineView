import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronRight, Home, Mail, MapPin, Settings, Shield, Ticket, User } from 'lucide-react';
import { Link, NavLink, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useToasts } from '../components/Toasts';
import CustomerBackLink from '../components/CustomerBackLink';
import AccountAvatar from '../components/AccountAvatar';
import { AccountButton, AccountError, memberDate } from '../components/account/AccountControls';
import PersonalInformation from '../components/account/PersonalInformation';
import SecuritySettings from '../components/account/SecuritySettings';
import CinemaPreferences from '../components/account/CinemaPreferences';
import AccountManagement from '../components/account/AccountManagement';
import { useAuth } from '../hooks/useAuth';
import { accountRequest, fetchAccount } from '../services/accountService';
import { returnState } from '../utils/customerNavigation';
import seats from '../assets/cinema-bg.jpg';
import '../styles/account.css';

const settings = [
  { slug: 'personal-information', label: 'Personal Information', icon: User },
  { slug: 'security', label: 'Security', icon: Shield },
  { slug: 'cinema-preferences', label: 'Cinema Preferences', icon: MapPin },
  { slug: 'management', label: 'Account Management', icon: Settings },
];

function AccountWorkspace({ section }) {
  const { user, session, isCurrentSession, updateProfile, endSession } = useAuth();
  const { notify } = useToasts();
  const navigate = useNavigate();
  const location = useLocation();
  const [loaded, setLoaded] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const nearby = useRef(null);
  const confirmSignOut = useRef(null);
  const current = loaded?.session === session ? loaded : null;

  useEffect(() => {
    const controller = new AbortController();
    fetchAccount(controller.signal).then((data) => {
      if (controller.signal.aborted || !isCurrentSession(session)) return;
      if (data.user.id !== session.user.id) throw new Error('Your session changed. Reload My Account and try again.');
      setLoaded({ session, binding: data.binding });
    }).catch((cause) => {
      if (!controller.signal.aborted && isCurrentSession(session)) setLoaded({ session, error: cause.message });
    });
    return () => controller.abort();
  }, [session, isCurrentSession, attempt]);

  async function request(path, method, body) {
    if (!isCurrentSession(session) || !current?.binding) throw new Error('Your session changed. Reload My Account and try again.');
    return accountRequest(current.binding, path, method, body);
  }

  function onRevoked(message) {
    if (!isCurrentSession(session)) return;
    endSession(session);
    notify(message);
    navigate('/login', { replace: true });
  }

  // Name and avatar updates keep the current server-side session and binding.
  function update(saved) {
    return updateProfile(saved, session);
  }

  return <>
    <Navbar nearby={nearby} confirmSignOut={confirmSignOut} />
    <main className="cv-account" style={{ '--account-cinema': 'url(' + seats + ')' }}>
      <div className="account-container">
        <CustomerBackLink fallback={section === 'personal-information' ? '/' : '/account'}
          className="mb-3" accept={(path) => !path.startsWith('/checkout') && path !== '/booking'} />
        <nav className="account-breadcrumb" aria-label="Breadcrumb">
          <Link to="/"><Home size={18} aria-hidden="true" />Home</Link><ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page">My Account</span>
        </nav>
        <header className="account-title"><h1>My Account</h1><p>Manage your profile, security, preferences and account.</p></header>
        <div className="account-layout">
          <aside className="account-sidebar">
            <div className="account-summary">
              <AccountAvatar user={user} />
              <div><h2>{user.fullName}</h2>
                <p><Mail size={16} aria-hidden="true" /> <span>{user.email}</span></p>
                <p><User size={16} aria-hidden="true" /> <span className="account-role">{user.role === 'admin' ? 'Administrator' : 'Customer account'}</span></p>
                <p><CalendarDays size={16} aria-hidden="true" /> <span>Member since {memberDate.format(new Date(user.createdAt))}</span></p>
              </div>
            </div>
            <Link className="account-booking-link" to="/my-bookings"><Ticket aria-hidden="true" />
              <span><strong>My Bookings</strong><small>View and manage your movie bookings</small></span><ChevronRight size={18} aria-hidden="true" />
            </Link>
            <nav className="account-nav" aria-label="Account settings">
              {settings.map(({ slug, label, icon: Icon }) => <NavLink end to={slug === 'personal-information' ? '/account' : '/account/' + slug}
                state={returnState(location)} key={slug}>
                <Icon size={21} aria-hidden="true" /><span>{label}</span><ChevronRight size={16} aria-hidden="true" />
              </NavLink>)}
            </nav>
          </aside>
          <section className="account-panel" aria-label={settings.find(({ slug }) => slug === section)?.label}>
            {current?.error && <div className="account-stack"><AccountError message={current.error} />
              <AccountButton onClick={() => { setLoaded(null); setAttempt(attempt + 1); }}>Try again</AccountButton></div>}
            {!current && <p role="status">Loading account settings…</p>}
            {current?.binding && <>
              {section === 'personal-information' && <PersonalInformation user={user} request={request} update={update} confirmSignOut={confirmSignOut} />}
              {section === 'security' && <SecuritySettings key={location.key} user={user} request={request} onRevoked={onRevoked}
                startEmail={new URLSearchParams(location.search).get('change') === 'email'} />}
              {section === 'cinema-preferences' && <CinemaPreferences browse={() => nearby.current?.open()} />}
              {section === 'management' && <AccountManagement user={user} request={request} onRevoked={onRevoked} />}
            </>}
          </section>
        </div>
      </div>
    </main>
  </>;
}

export default function AccountPage() {
  const { section = 'personal-information' } = useParams();
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (!settings.some(({ slug }) => slug === section)) return <Navigate to="/account" replace />;
  if (section === 'personal-information' && pathname === '/account/personal-information') return <Navigate to="/account" replace />;
  return <AccountWorkspace key={user.id} section={section} />;
}
