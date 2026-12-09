const DEFAULT_SITE_URL = 'https://ajithgrowth.com';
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
    const pathname = resolved.pathname === '/' ? '' : resolved.pathname.replace(/\/+$/, '');
    return `${resolved.protocol}//${resolved.host}${pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return cleanBase;
  }
}

export function getPreferredSiteUrl(): string {
  return sanitizeBaseUrl(
    process.env.SITE_URL || process.env.VITE_SITE_URL || DEFAULT_SITE_URL,
    DEFAULT_SITE_URL
  );
}

export function getRequestOrigin(headersObj?: Record<string, any>): string {
  const rawProto = String(headersObj?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const proto = rawProto === 'http' ? 'http' : 'https';
  const rawHost = String(headersObj?.['x-forwarded-host'] || headersObj?.host || '').split(',')[0].trim();
  if (!rawHost) return getPreferredSiteUrl();
  return sanitizeBaseUrl(`${proto}://${rawHost}`, getPreferredSiteUrl());
}

const SUPABASE_URL = sanitizeBaseUrl(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '',
  ''
);
const SUPABASE_ANON_KEY = sanitizeEnvValue(
  process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    ''
);

const isServerSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

const supabaseHeaders = {
  apikey: SUPABASE_ANON_KEY,
  Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
};

export interface SitemapArticleEntry {
  slug: string;
  updated_at?: string | null;
  published_at?: string | null;
}

export interface SitemapFetchResult {
  entries: SitemapArticleEntry[];
  cmsStatus: 'ok' | 'unconfigured' | 'degraded';
  error?: string;
}

export async function getPublishedArticleRecord(slug: string): Promise<any | null> {
  if (!isServerSupabaseConfigured) return null;
  try {
    const query = new URL('/rest/v1/published_articles', SUPABASE_URL);
    query.searchParams.set('select', '*');
    query.searchParams.set('slug', `eq.${slug}`);
    query.searchParams.set('limit', '1');
    const response = await fetch(query, { headers: supabaseHeaders });
    if (!response.ok) {
      console.error(`[cmsRuntime] getPublishedArticleRecord failed (${response.status}) for slug=${slug}`);
      return null;
    }
    const rows = await response.json();
    return Array.isArray(rows) ? rows[0] || null : null;
  } catch (error) {
    console.error(`[cmsRuntime] getPublishedArticleRecord threw for slug=${slug}`, error);
    return null;
  }
}

export async function getArticleRedirect(slug: string): Promise<string | null> {
  if (!isServerSupabaseConfigured) return null;
  try {
    const query = new URL('/rest/v1/article_redirects', SUPABASE_URL);
    query.searchParams.set('select', 'new_slug');
    query.searchParams.set('old_slug', `eq.${slug}`);
    query.searchParams.set('limit', '1');
    const response = await fetch(query, { headers: supabaseHeaders });
    if (!response.ok) return null;
    const rows = await response.json();
    return Array.isArray(rows) ? rows[0]?.new_slug || null : null;
  } catch (error) {
    console.error(`[cmsRuntime] getArticleRedirect threw for slug=${slug}`, error);
    return null;
  }
}

export async function getPublishedArticleEntries(): Promise<SitemapFetchResult> {
  if (!isServerSupabaseConfigured) {
    return { entries: [], cmsStatus: 'unconfigured' };
  }
  try {
    const query = new URL('/rest/v1/published_articles', SUPABASE_URL);
    query.searchParams.set('select', 'slug,updated_at,published_at');
    query.searchParams.set('noindex', 'eq.false');
    query.searchParams.set('order', 'published_at.desc');
    const response = await fetch(query, { headers: supabaseHeaders });
    if (!response.ok) {
      const msg = `Supabase published_articles query returned HTTP ${response.status}`;
      console.error(`[cmsRuntime] ${msg}`);
      return { entries: [], cmsStatus: 'degraded', error: msg };
    }
    const rows = await response.json();
    return {
      entries: Array.isArray(rows) ? rows : [],
      cmsStatus: 'ok',
    };
  } catch (error: any) {
    const msg = error?.message || 'Unknown Supabase error during sitemap generation';
    console.error('[cmsRuntime] getPublishedArticleEntries failed:', error);
    return { entries: [], cmsStatus: 'degraded', error: msg };
  }
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function toIsoDate(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

export function injectArticleSeo(html: string, article: any, preferredOrigin?: string): string {
  const baseUrl = sanitizeBaseUrl(preferredOrigin || getPreferredSiteUrl(), DEFAULT_SITE_URL);
  const canonical = normalizeUrl(
    article.canonical_override || `/insights/${article.slug}`,
    baseUrl
  );
  const title = sanitizeEnvValue(article.seo_title) || `${article.title} | Ajith Growth`;
  const description = sanitizeEnvValue(article.meta_description || article.excerpt || '');
  const selectedImage = article.og_image || article.featured_image || '/images/og-default.jpg';
  const image = normalizeUrl(selectedImage, baseUrl);
  const category = article.category || 'Business Strategy';
  const datePublished = article.published_at || article.created_at || undefined;
  const dateModified = article.updated_at || datePublished;
  const faqs = Array.isArray(article.faqs) ? article.faqs : [];
  const logoUrl = normalizeUrl('/images/ajith-growth-logo.png', baseUrl);

  const graph: Record<string, any>[] = [
    {
      '@type': ['Organization', 'ProfessionalService'],
      '@id': `${baseUrl}/#organization`,
      name: 'Ajith Growth',
      url: baseUrl,
      logo: {
        '@type': 'ImageObject',
        '@id': `${baseUrl}/#logo`,
        url: logoUrl,
        contentUrl: logoUrl,
        caption: 'Ajith Growth',
      },
      email: 'ajithgrowth.consulting@gmail.com',
      telephone: '+91 78922 47558',
      founder: { '@type': 'Person', '@id': `${baseUrl}/#person` },
    },
    {
      '@type': 'Person',
      '@id': `${baseUrl}/#person`,
      name: article.author_name || 'Ajith B R',
      jobTitle: 'Google Growth Consultant & Founder',
      worksFor: { '@id': `${baseUrl}/#organization` },
      url: normalizeUrl('/about', baseUrl),
    },
    {
      '@type': 'WebSite',
      '@id': `${baseUrl}/#website`,
      url: baseUrl,
      name: 'Ajith Growth',
      publisher: { '@id': `${baseUrl}/#organization` },
    },
    {
      '@type': 'WebPage',
      '@id': `${canonical}#webpage`,
      url: canonical,
      name: title,
      description,
      isPartOf: { '@id': `${baseUrl}/#website` },
      about: { '@id': `${baseUrl}/#organization` },
    },
    {
      '@type': 'BlogPosting',
      '@id': `${canonical}#article`,
      headline: article.title,
      description,
      image: {
        '@type': 'ImageObject',
        url: image,
        contentUrl: image,
        caption: article.featured_image_alt || article.title,
      },
      datePublished,
      dateModified,
      articleSection: category,
      author: { '@id': `${baseUrl}/#person` },
      publisher: { '@id': `${baseUrl}/#organization` },
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonical}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: baseUrl },
        { '@type': 'ListItem', position: 2, name: 'Insights', item: normalizeUrl('/insights', baseUrl) },
        { '@type': 'ListItem', position: 3, name: article.title, item: canonical },
      ],
    },
  ];

  if (faqs.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonical}#faq`,
      mainEntity: faqs.map((faq: any) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: { '@type': 'Answer', text: faq.answer },
      })),
    });
  }

  // Strip existing page metadata AND existing JSON-LD script to prevent duplicates
  let clean = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name=["']description["'][^>]*>/gi, '')
    .replace(/<meta\s+name=["']robots["'][^>]*>/gi, '')
    .replace(/<link\s+rel=["']canonical["'][^>]*>/gi, '')
    .replace(/<meta\s+(?:property|name)=["'](?:og|twitter|article):[^"']+["'][^>]*>/gi, '')
    .replace(/<script\s+id=["']page-schema-jsonld["'][^>]*>[\s\S]*?<\/script>/gi, '');

  const robotsContent = article.noindex
    ? 'noindex, nofollow'
    : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  const tags = `
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="${robotsContent}" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(canonical)}" />
    <meta property="og:image" content="${escapeHtml(image)}" />
    <meta property="og:site_name" content="Ajith Growth" />
    ${datePublished ? `<meta property="article:published_time" content="${escapeHtml(datePublished)}" />` : ''}
    ${dateModified ? `<meta property="article:modified_time" content="${escapeHtml(dateModified)}" />` : ''}
    <meta property="article:author" content="${escapeHtml(article.author_name || 'Ajith B R')}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(image)}" />
    <script id="page-schema-jsonld" type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>
  `;

  clean = clean.replace('</head>', `${tags}\n  </head>`);

  const noscriptFallback = `<noscript>
      <header style="background: #0D1B2A; color: #FFFFFF; padding: 2rem 1rem; text-align: center;">
        <h1 style="font-size: 1.8rem; margin: 0 0 0.5rem 0;">${escapeHtml(article.title)}</h1>
        <p style="color: #94A3B8; margin: 0;">Ajith Growth | Growth Insights</p>
      </header>
      <main style="max-width: 800px; margin: 2rem auto; padding: 0 1rem; font-family: sans-serif; line-height: 1.6; color: #1E293B;">
        <p><strong>${escapeHtml(description)}</strong></p>
        <p><a href="/insights">Back to all Insights</a> | <a href="/contact">Book a Growth Consultation</a></p>
      </main>
    </noscript>`;

  if (/<noscript>[\s\S]*?<\/noscript>/i.test(clean)) {
    clean = clean.replace(/<noscript>[\s\S]*?<\/noscript>/i, noscriptFallback);
  }

  return clean;
}

const FALLBACK_STATIC_ROUTES: Array<{ path: string; lastmod: string }> = [
  { path: '/', lastmod: '2026-10-16' },
  { path: '/about', lastmod: '2026-11-26' },
  { path: '/services', lastmod: '2026-10-16' },
  { path: '/insights', lastmod: '2026-10-16' },
  { path: '/contact', lastmod: '2026-10-16' },
  { path: '/industries/construction', lastmod: '2026-10-16' },
  { path: '/industries/boutiques', lastmod: '2026-10-16' },
  { path: '/privacy', lastmod: '2026-06-01' },
  { path: '/terms', lastmod: '2026-06-01' },
];

export function mergeDynamicSitemap(
  staticXml: string,
  entries: SitemapArticleEntry[],
  preferredOrigin?: string
): string {
  const baseUrl = sanitizeBaseUrl(preferredOrigin || getPreferredSiteUrl(), DEFAULT_SITE_URL);
  const urlMap = new Map<string, string | null>();

  const pathFor = (url: string): string => {
    try {
      const pathname = new URL(url, `${baseUrl}/`).pathname.replace(/\/+$/, '');
      return pathname || '/';
    } catch {
      return '';
    }
  };

  // Parse existing static URL entries if staticXml is valid
  if (staticXml && staticXml.includes('<url>')) {
    const urlBlocks = staticXml.matchAll(/<url>([\s\S]*?)<\/url>/g);
    for (const match of urlBlocks) {
      const block = match[1];
      const locMatch = block.match(/<loc>([^<]+)<\/loc>/);
      if (!locMatch) continue;
      const path = pathFor(locMatch[1].trim());
      if (!path) continue;
      const lastmodMatch = block.match(/<lastmod>([^<]+)<\/lastmod>/);
      const lastmod = lastmodMatch ? toIsoDate(lastmodMatch[1].trim()) : null;
      urlMap.set(path, lastmod);
    }
  }

  // Ensure core static public routes are always present even if staticXml fetch failed
  if (urlMap.size === 0) {
    for (const route of FALLBACK_STATIC_ROUTES) {
      urlMap.set(route.path, route.lastmod);
    }
  }

  // Merge dynamic CMS articles and update lastmod when CMS has a newer meaningful update
  for (const entry of entries) {
    if (typeof entry.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(entry.slug)) {
      continue;
    }
    const path = `/insights/${entry.slug.toLowerCase()}`;
    const cmsDate = toIsoDate(entry.updated_at) || toIsoDate(entry.published_at);
    const existingDate = urlMap.get(path) || null;
    if (!urlMap.has(path)) {
      urlMap.set(path, cmsDate);
    } else if (cmsDate && (!existingDate || cmsDate > existingDate)) {
      urlMap.set(path, cmsDate);
    }
  }

  const urlsXml = Array.from(urlMap.entries())
    .map(([routePath, lastmod]) => {
      const loc = routePath === '/' ? baseUrl : normalizeUrl(routePath, baseUrl);
      const lastmodTag = lastmod ? `\n    <lastmod>${escapeHtml(lastmod)}</lastmod>` : '';
      return `  <url>\n    <loc>${escapeHtml(loc)}</loc>${lastmodTag}\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;
}
