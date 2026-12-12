const customerPath = /^\/(?:movies(?:\/\d+)?|cinemas\/\d+|booking|checkout(?:\/\d+)?|my-bookings|booking-confirmation\/CV-[A-Z0-9]+|tickets\/CV-[A-Z0-9]+|account(?:\/[a-z-]+)?|verify-ticket\/[\w-]+)?\/?$/i;

export function locationPath({ pathname, search = '', hash = '' }) {
  return pathname + search + hash;
}

export function safeCustomerPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\x00-\x1f\x7f]/.test(value)) return null;
  const url = new URL(value, window.location.origin);
  if (url.origin !== window.location.origin || !customerPath.test(url.pathname)) return null;
  return url.pathname + url.search + url.hash;
}

export function returnState(location) {
  return { customerBack: { to: locationPath(location), index: window.history.state?.idx } };
}

export function getCustomerBack(location, accept) {
  const back = location.state?.customerBack;
  const to = safeCustomerPath(back?.to);
  const pathname = to?.split(/[?#]/)[0];
  if (!pathname || pathname === location.pathname || (accept && !accept(pathname))) return null;
  return { to, canPop: Number.isInteger(back.index) && back.index === window.history.state?.idx - 1 };
}
