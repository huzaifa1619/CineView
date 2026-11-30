/**
 * Validates that a redirect target is a safe internal application path.
 * Rejects protocol-relative URLs (//evil.com), external URLs (https://...),
 * backslashes, and non-slash prefixes to prevent open-redirect vulnerabilities.
 */
export function getSafeRedirectPath(rawRedirect, fallback = '/') {
  if (typeof rawRedirect !== 'string') {
    return fallback;
  }

  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/')) {
    return fallback;
  }

  if (trimmed.startsWith('//') || trimmed.includes('\\')) {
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

  return trimmed;
}
