const DEFAULT_SITE_URL = 'https://www.ajithgrowth.com';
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
  if (/^(?:javascript|data|vbscript):/i.test(cleaned)) return cleanBase;

  try {
    const isAbsolute = /^https?:\/\//i.test(cleaned);
    const resolved = isAbsolute
      ? new URL(cleaned)
      : new URL(cleaned.startsWith('/') || cleaned.startsWith('#') ? cleaned : `/${cleaned}`, `${cleanBase}/`);
    const collapsedPath = resolved.pathname.replace(/\/{2,}/g, '/');
    const pathname =
      collapsedPath === '/'
        ? resolved.hash
          ? '/'
          : ''
        : collapsedPath.replace(/\/+$/, '');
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

export interface ArticleLookupResult {
  article: any | null;
  status: 'ok' | 'not_found' | 'unconfigured' | 'degraded';
}

export async function getPublishedArticleRecord(slug: string): Promise<ArticleLookupResult> {
  if (!isServerSupabaseConfigured) return { article: null, status: 'unconfigured' };
  try {
    const query = new URL('/rest/v1/published_articles', SUPABASE_URL);
    query.searchParams.set('select', '*');
    query.searchParams.set('slug', `eq.${slug}`);
    query.searchParams.set('limit', '1');
    const response = await fetch(query, { headers: supabaseHeaders });
    if (!response.ok) {
      console.error(`[cmsRuntime] getPublishedArticleRecord failed (${response.status}) for slug=${slug}`);
      return { article: null, status: 'degraded' };
    }
    const rows = await response.json();
    const record = Array.isArray(rows) ? rows[0] || null : null;
    return record ? { article: record, status: 'ok' } : { article: null, status: 'not_found' };
  } catch (error) {
    console.error(`[cmsRuntime] getPublishedArticleRecord threw for slug=${slug}`, error);
    return { article: null, status: 'degraded' };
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

function sanitizeHref(rawHref: string): string {
  const trimmed = rawHref.trim();
  if (!trimmed || /^(?:javascript|data|vbscript):/i.test(trimmed)) return '#';
  return escapeHtml(trimmed);
}

function renderInlineMarkdown(text: string): string {
  let out = escapeHtml(text);
  // Links [label](url)
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, url) => {
    return `<a href="${sanitizeHref(url)}">${label}</a>`;
  });
  // Bold **text** or __text__
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  // Italic *text*
  out = out.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
  // Inline code `code`
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  return out;
}

/**
 * Converts article Markdown into clean, XSS-safe semantic HTML for initial
 * crawler-accessible HTML inside <div id="root"> (no raw Markdown leakage).
 */
export function renderMarkdownToSemanticHtml(markdown?: string | null): string {
  if (!markdown || typeof markdown !== 'string') return '';
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const htmlBlocks: string[] = [];
  let inUl = false;
  let inOl = false;
  let inCode = false;
  let codeLines: string[] = [];
  let paraLines: string[] = [];

  const flushPara = () => {
    if (paraLines.length > 0) {
      htmlBlocks.push(`<p>${renderInlineMarkdown(paraLines.join(' '))}</p>`);
      paraLines = [];
    }
  };
  const closeLists = () => {
    if (inUl) {
      htmlBlocks.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      htmlBlocks.push('</ol>');
      inOl = false;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      flushPara();
      closeLists();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        htmlBlocks.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        inCode = false;
        codeLines = [];
      }
      continue;
    }
    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    if (!trimmed) {
      flushPara();
      closeLists();
      continue;
    }

    if (/^---+$|^\*\*\*+$/.test(trimmed)) {
      flushPara();
      closeLists();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{2,4})\s+(.+)$/);
    if (headingMatch) {
      flushPara();
      closeLists();
      const level = headingMatch[1].length;
      htmlBlocks.push(`<h${level}>${renderInlineMarkdown(headingMatch[2])}</h${level}>`);
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushPara();
      closeLists();
      htmlBlocks.push(`<blockquote><p>${renderInlineMarkdown(trimmed.slice(2))}</p></blockquote>`);
      continue;
    }

    const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      flushPara();
      if (inOl) {
        htmlBlocks.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlBlocks.push('<ul>');
        inUl = true;
      }
      htmlBlocks.push(`<li>${renderInlineMarkdown(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushPara();
      if (inUl) {
        htmlBlocks.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        htmlBlocks.push('<ol>');
        inOl = true;
      }
      htmlBlocks.push(`<li>${renderInlineMarkdown(olMatch[1])}</li>`);
      continue;
    }

    paraLines.push(trimmed);
  }

  flushPara();
  closeLists();
  if (inCode && codeLines.length > 0) {
    htmlBlocks.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }

  return htmlBlocks.join('\n');
}

function formatSchemaDateTime(value?: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = String(value).trim();
  if (!trimmed) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (!Number.isFinite(parsed.getTime())) return trimmed;
  const ist = new Date(parsed.getTime() + 330 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}:${pad(ist.getUTCSeconds())}+05:30`;
}

function toIsoDate(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

function parseQuickSummary(value?: string | string[] | null): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((s) => String(s).trim()).filter(Boolean);
  return String(value)
    .split('\n')
    .map((line) => line.replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean);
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
  const datePublished = formatSchemaDateTime(article.published_at || article.created_at);
  const dateModified = formatSchemaDateTime(article.updated_at) || datePublished;
  const authorName = article.author_name || 'Ajith B R';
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
      image: {
        '@type': 'ImageObject',
        '@id': `${baseUrl}/#business-image`,
        url: normalizeUrl('/images/ajith-founder-office.png', baseUrl),
        contentUrl: normalizeUrl('/images/ajith-founder-office.png', baseUrl),
        caption: 'Ajith Growth — Google Growth Consulting',
      },
      slogan: 'Turning Google Visibility Into Meaningful Business Growth',
      description:
        'For residential construction companies and selected premium bridal and designer boutiques. Ajith Growth connects Google Ads, SEO, local search, landing pages and conversion tracking to help the right customers discover your business, understand its value and take the next step.',
      email: 'ajithgrowth.consulting@gmail.com',
      telephone: '+91 78922 47558',
      address: {
        '@type': 'PostalAddress',
        streetAddress: '#106, 2nd Floor, 6th Main, Mahalakshmipuram',
        addressLocality: 'Bangalore',
        addressRegion: 'Karnataka',
        postalCode: '560086',
        addressCountry: 'IN',
      },
      founder: { '@type': 'Person', '@id': `${baseUrl}/#person` },
      knowsAbout: [
        'Google Ads Management',
        'SEO and Local SEO',
        'Google Business Profile Optimization',
        'GEO and AI Search Optimization',
        'Landing Page Optimization',
        'Conversion Tracking and Attribution',
        'Google Search Console',
        'GA4 and Performance Analytics',
        'Revenue Growth Consulting',
      ],
    },
    {
      '@type': 'Person',
      '@id': `${baseUrl}/#person`,
      name: authorName,
      jobTitle: 'Google Growth Consultant & Founder',
      worksFor: { '@id': `${baseUrl}/#organization` },
      url: normalizeUrl('/about', baseUrl),
      description:
        'Ajith is a technology and business professional focused on helping residential construction companies and selected premium bridal and designer boutiques build measurable growth systems through Google.',
      knowsAbout: [
        'Google Growth Consulting',
        'Residential Construction Growth Systems',
        'Premium Bridal and Designer Boutique Growth',
        'Search Strategy and AI Discoverability',
        'Conversion Attribution and Analytics',
      ],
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
      url: canonical,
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
    <meta property="article:author" content="${escapeHtml(authorName)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(image)}" />
    <script id="page-schema-jsonld" type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>
  `;

  clean = clean.replace('</head>', `${tags}\n  </head>`);

  // Build semantic, crawler-visible initial HTML directly inside <div id="root">
  // (React createRoot replaces #root cleanly on mount with zero hydration mismatch).
  const summaryPoints = parseQuickSummary(article.quick_summary);
  const summaryHtml =
    summaryPoints.length > 0
      ? `<section aria-label="Quick Summary"><h2>Quick Summary</h2><ul>${summaryPoints
          .map((pt) => `<li>${escapeHtml(pt)}</li>`)
          .join('')}</ul></section>`
      : '';

  const bodyHtml = renderMarkdownToSemanticHtml(article.content || '');
  const faqsHtml =
    faqs.length > 0
      ? `<section aria-label="Frequently Asked Questions"><h2>Frequently Asked Questions</h2>${faqs
          .map(
            (faq: any) =>
              `<div><h3>${escapeHtml(faq.question)}</h3><p>${escapeHtml(faq.answer)}</p></div>`
          )
          .join('')}</section>`
      : '';

  const publishedDateLabel = toIsoDate(datePublished);
  const modifiedDateLabel = toIsoDate(dateModified);

  const initialArticleHtml = `<main id="main-content" style="max-width:860px;margin:0 auto;padding:2rem 1rem;font-family:Inter,sans-serif;line-height:1.7;color:#1E293B;">
      <nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/insights">Insights</a> / <span>${escapeHtml(article.title)}</span></nav>
      <article>
        <header>
          <h1>${escapeHtml(article.title)}</h1>
          <p><strong>${escapeHtml(article.excerpt || description)}</strong></p>
          <p>By ${escapeHtml(authorName)}${publishedDateLabel ? ` • Published: ${escapeHtml(publishedDateLabel)}` : ''}${modifiedDateLabel && modifiedDateLabel !== publishedDateLabel ? ` • Updated: ${escapeHtml(modifiedDateLabel)}` : ''}</p>
        </header>
        ${summaryHtml}
        ${bodyHtml}
        ${faqsHtml}
        <footer>
          <p><a href="/insights">Back to all Insights</a> | <a href="/services">Explore Growth Services</a> | <a href="/industries/construction">Residential Construction Growth</a> | <a href="/contact">Book a Growth Consultation</a></p>
        </footer>
      </article>
    </main>`;

  if (/<div\s+id=["']root["'][^>]*>[\s\S]*?<\/div>/i.test(clean)) {
    clean = clean.replace(
      /<div\s+id=["']root["'][^>]*>[\s\S]*?<\/div>/i,
      `<div id="root">${initialArticleHtml}</div>`
    );
  }

  // Keep <noscript> lightweight so content is not duplicated
  if (/<noscript>[\s\S]*?<\/noscript>/i.test(clean)) {
    clean = clean.replace(
      /<noscript>[\s\S]*?<\/noscript>/i,
      `<noscript><p>JavaScript enhances interactive navigation on Ajith Growth. Full article content is displayed above.</p></noscript>`
    );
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
  preferredOrigin?: string,
  cmsStatus: 'ok' | 'unconfigured' | 'degraded' = 'ok'
): string {
  const baseUrl = sanitizeBaseUrl(preferredOrigin || getPreferredSiteUrl(), DEFAULT_SITE_URL);
  const urlMap = new Map<string, string | null>();
  const cmsIsAuthoritative = cmsStatus === 'ok';

  const pathFor = (url: string): string => {
    try {
      const pathname = new URL(url, `${baseUrl}/`).pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
      return pathname || '/';
    } catch {
      return '';
    }
  };

  // Parse existing static URL entries if staticXml is valid.
  // When Supabase CMS is healthy (cmsStatus === 'ok'), exclude build-time /insights/:slug
  // entries so unpublished, archived, deleted, or noindex CMS articles are immediately
  // removed from sitemap.xml without requiring a redeploy.
  if (staticXml && staticXml.includes('<url>')) {
    const urlBlocks = staticXml.matchAll(/<url>([\s\S]*?)<\/url>/g);
    for (const match of urlBlocks) {
      const block = match[1];
      const locMatch = block.match(/<loc>([^<]+)<\/loc>/);
      if (!locMatch) continue;
      const routePath = pathFor(locMatch[1].trim());
      if (!routePath) continue;
      if (cmsIsAuthoritative && routePath.startsWith('/insights/')) continue;
      const lastmodMatch = block.match(/<lastmod>([^<]+)<\/lastmod>/);
      const lastmod = lastmodMatch ? toIsoDate(lastmodMatch[1].trim()) : null;
      urlMap.set(routePath, lastmod);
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
    const routePath = `/insights/${entry.slug.toLowerCase()}`;
    const cmsDate = toIsoDate(entry.updated_at) || toIsoDate(entry.published_at);
    const existingDate = urlMap.get(routePath) || null;
    if (!urlMap.has(routePath)) {
      urlMap.set(routePath, cmsDate);
    } else if (cmsDate && (!existingDate || cmsDate > existingDate)) {
      urlMap.set(routePath, cmsDate);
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
