/**
 * Validates that a redirect target is a safe internal application path.
 * Rejects protocol-relative URLs (//evil.com), external URLs (https://...),
 * backslashes, and non-slash prefixes to prevent open-redirect vulnerabilities.
 */
export function getSafeRedirectPath(rawRedirect, fallback = '/') {
  if (typeof rawRedirect !== 'string' || /[\\\x00-\x1f\x7f]/.test(rawRedirect)) {
    return fallback;
  }

  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return fallback;
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.includes('http:') ||
    lower.includes('https:') ||
    lower.includes('javascript:') ||
    lower.includes('data:')
  ) {
    return fallback;
  }

  const url = new URL(trimmed, window.location.origin);
  if (url.origin !== window.location.origin || url.pathname.startsWith('//')) return fallback;
  return url.pathname + url.search + url.hash;
}
