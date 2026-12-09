/**
 * Centralized URL and environment-variable sanitization utilities.
 * Strips unintended whitespace, carriage returns, newlines, and control
 * characters so canonical tags, Open Graph tags, sitemaps, and JSON-LD
 * never emit malformed URLs.
 */

export const DEFAULT_SITE_URL = 'https://ajithgrowth.com';

const CONTROL_AND_WHITESPACE_RE = /[\u0000-\u001F\u007F\s]+/g;

export function sanitizeEnvValue(value?: string | null): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t\u0000-\u001F\u007F]+/g, '').trim();
}

export function sanitizeBaseUrl(rawUrl?: string | null, fallback = DEFAULT_SITE_URL): string {
  const cleaned = typeof rawUrl === 'string'
    ? rawUrl.replace(CONTROL_AND_WHITESPACE_RE, '')
    : '';
  const candidate = cleaned || fallback;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallback;
    }
    return `${parsed.protocol}//${parsed.host}`.replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

export function normalizeUrl(pathOrUrl?: string | null, baseUrl = DEFAULT_SITE_URL): string {
  const cleanBase = sanitizeBaseUrl(baseUrl);
  if (!pathOrUrl || typeof pathOrUrl !== 'string') return cleanBase;

  const cleaned = pathOrUrl.replace(/[\r\n\t\u0000-\u001F\u007F]+/g, '').trim();
  if (!cleaned) return cleanBase;

  try {
    const resolved = /^https?:\/\//i.test(cleaned)
      ? new URL(cleaned)
      : new URL(cleaned.startsWith('/') ? cleaned : `/${cleaned}`, `${cleanBase}/`);

    const normalizedPathname = resolved.pathname === '/'
      ? ''
      : resolved.pathname.replace(/\/+$/, '');

    return `${resolved.protocol}//${resolved.host}${normalizedPathname}${resolved.search}${resolved.hash}`;
  } catch {
    return cleanBase;
  }
}
