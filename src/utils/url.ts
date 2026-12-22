/**
 * Centralized URL and environment-variable sanitization utilities.
 * Strips unintended whitespace, carriage returns, newlines, literal escaped
 * newline sequences, percent-encoded control chars, and duplicate path slashes
 * so canonical tags, Open Graph tags, sitemaps, and JSON-LD never emit
 * malformed URLs.
 */

export const DEFAULT_SITE_URL = 'https://www.ajithgrowth.com';

const CONTROL_AND_WHITESPACE_RE = /[\u0000-\u001F\u007F\s]+/g;
const LITERAL_ESCAPED_CTRL_RE = /\\+[rnt]/gi;
const ENCODED_CTRL_RE = /%(?:0[9ad]|7f)/gi;

export function sanitizeEnvValue(value?: string | null): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(LITERAL_ESCAPED_CTRL_RE, '')
    .replace(/[\r\n\t\u0000-\u001F\u007F]+/g, '')
    .trim();
}

export function sanitizeBaseUrl(rawUrl?: string | null, fallback = DEFAULT_SITE_URL): string {
  const cleaned =
    typeof rawUrl === 'string'
      ? rawUrl
          .replace(LITERAL_ESCAPED_CTRL_RE, '')
          .replace(ENCODED_CTRL_RE, '')
          .replace(CONTROL_AND_WHITESPACE_RE, '')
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

  const cleaned = pathOrUrl
    .replace(LITERAL_ESCAPED_CTRL_RE, '')
    .replace(/[\r\n\t\u0000-\u001F\u007F]+/g, '')
    .trim();
  if (!cleaned) return cleanBase;

  if (/^(?:javascript|data|vbscript):/i.test(cleaned)) {
    return cleanBase;
  }

  try {
    const isAbsolute = /^https?:\/\//i.test(cleaned);
    const resolved = isAbsolute
      ? new URL(cleaned)
      : new URL(cleaned.startsWith('/') || cleaned.startsWith('#') ? cleaned : `/${cleaned}`, `${cleanBase}/`);

    const collapsedPath = resolved.pathname.replace(/\/{2,}/g, '/');
    const normalizedPathname =
      collapsedPath === '/'
        ? resolved.hash
          ? '/'
          : ''
        : collapsedPath.replace(/\/+$/, '');

    return `${resolved.protocol}//${resolved.host}${normalizedPathname}${resolved.search}${resolved.hash}`;
  } catch {
    return cleanBase;
  }
}

/**
 * Formats an article date/timestamp for Schema.org datePublished / dateModified.
 * - Full ISO timestamps (e.g. Supabase TIMESTAMPTZ) are normalized to ISO 8601 with
 *   explicit +05:30 (IST) timezone offset while preserving the exact real instant.
 * - Date-only historical strings (YYYY-MM-DD) are preserved truthfully without
 *   fabricating an invented publication time.
 */
export function formatSchemaDateTime(value?: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = String(value).trim();
  if (!trimmed) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (!Number.isFinite(parsed.getTime())) {
    return trimmed;
  }
  // Convert instant to IST (+05:30) ISO 8601 datetime without millisecond noise
  const istMs = parsed.getTime() + 330 * 60 * 1000;
  const ist = new Date(istMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}:${pad(ist.getUTCSeconds())}+05:30`;
}
