import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {DEFAULT_SITE_URL,
  normalizeUrl,
  sanitizeBaseUrl,
  sanitizeEnvValue,
  formatSchemaDateTime } from '../src/utils/url.ts';
import {
  injectArticleSeo,
  mergeDynamicSitemap,
  renderMarkdownToSemanticHtml,
} from '../server/cmsRuntime.ts';
import { buildPageSchemaGraph } from '../src/data/schemaBuilder.ts';

let passed = 0;

function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

console.log('Running Ajith Growth SEO & Implementation Verification Suite...\n');

// ---------------------------------------------------------------------------
// 1. Centralized URL Hygiene (Module B2 & B4)
// ---------------------------------------------------------------------------
test('strips trailing newline, CR, and whitespace from base URL', () => {
  assert.equal(sanitizeBaseUrl('https://www.ajithgrowth.com\n'), 'https://www.ajithgrowth.com');
  assert.equal(sanitizeBaseUrl('  https://ajithgrowth.com\r\n  '), 'https://ajithgrowth.com');
  assert.equal(sanitizeBaseUrl('https://www.ajithgrowth.com\\n'), 'https://www.ajithgrowth.com');
  assert.equal(sanitizeBaseUrl('https://www.ajithgrowth.com%0A'), 'https://www.ajithgrowth.com');
});

test('falls back safely on invalid or missing base URLs', () => {
  assert.equal(sanitizeBaseUrl(''), DEFAULT_SITE_URL);
  assert.equal(sanitizeBaseUrl(undefined), DEFAULT_SITE_URL);
  assert.equal(sanitizeBaseUrl('javascript:alert(1)'), DEFAULT_SITE_URL);
  assert.equal(sanitizeBaseUrl('not-a-valid-url'), DEFAULT_SITE_URL);
});

test('normalizes paths, duplicate slashes, trailing slashes, and entity fragments', () => {
  assert.equal(
    normalizeUrl('/insights//generative-engine-optimization-ai-search-builders/', 'https://www.ajithgrowth.com\n'),
    'https://www.ajithgrowth.com/insights/generative-engine-optimization-ai-search-builders'
  );
  assert.equal(
    normalizeUrl('/images//ajith-growth-logo.png', 'https://www.ajithgrowth.com'),
    'https://www.ajithgrowth.com/images/ajith-growth-logo.png'
  );
  assert.equal(
    normalizeUrl('/#organization', 'https://www.ajithgrowth.com'),
    'https://www.ajithgrowth.com/#organization'
  );
  assert.equal(
    normalizeUrl('/about/', 'https://www.ajithgrowth.com'),
    'https://www.ajithgrowth.com/about'
  );
  assert.equal(
    normalizeUrl('javascript:alert(1)', 'https://www.ajithgrowth.com'),
    'https://www.ajithgrowth.com'
  );
});

test('sanitizeEnvValue strips literal and raw control characters', () => {
  assert.equal(sanitizeEnvValue('G-TEST12345\\n\r\n'), 'G-TEST12345');
  assert.equal(sanitizeEnvValue(null), '');
});

// ---------------------------------------------------------------------------
// 2. Dynamic Sitemap & CMS Synchronization (Module C2, C4, C5)
// ---------------------------------------------------------------------------
const sampleStaticXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://www.ajithgrowth.com</loc><lastmod>2026-10-16</lastmod></url>
  <url><loc>https://www.ajithgrowth.com/about</loc><lastmod>2026-11-26</lastmod></url>
  <url><loc>https://www.ajithgrowth.com/insights/old-static-article</loc><lastmod>2026-10-16</lastmod></url>
</urlset>`;

test('sitemap excludes unpublished/deleted/noindex articles when CMS is healthy', () => {
  const xml = mergeDynamicSitemap(
    sampleStaticXml,
    [
      { slug: 'new-cms-article', updated_at: '2026-12-20T10:00:00Z' },
      { slug: 'generative-engine-optimization-ai-search-builders', published_at: '2026-10-16T00:00:00Z' },
    ],
    'https://www.ajithgrowth.com\n',
    'ok'
  );
  assert.ok(xml.includes('<loc>https://www.ajithgrowth.com/insights/new-cms-article</loc>'));
  assert.ok(xml.includes('<lastmod>2026-12-20</lastmod>'));
  assert.ok(!xml.includes('old-static-article'), 'Unpublished/removed static article must be excluded when CMS is ok');
  assert.ok(!xml.includes('\n/'), 'No newline characters allowed in sitemap URLs');
});

test('sitemap falls back to static articles when CMS is degraded', () => {
  const xml = mergeDynamicSitemap(sampleStaticXml, [], 'https://www.ajithgrowth.com', 'degraded');
  assert.ok(xml.includes('old-static-article'), 'Fallback sitemap must retain static articles during DB degradation');
});

// ---------------------------------------------------------------------------
// 3. Initial HTML Rendering & Article SEO Injection (Module D2, D3, F5)
// ---------------------------------------------------------------------------
test('renderMarkdownToSemanticHtml converts headings, lists, links cleanly without XSS', () => {
  const html = renderMarkdownToSemanticHtml(
    '## Section Title\n\nParagraph with [internal link](/services#local-seo) and **bold**.\n\n- Item 1\n- Item 2\n\n<script>alert(1)</script>'
  );
  assert.ok(html.includes('<h2>Section Title</h2>'));
  assert.ok(html.includes('<a href="/services#local-seo">internal link</a>'));
  assert.ok(html.includes('<strong>bold</strong>'));
  assert.ok(html.includes('<ul>\n<li>Item 1</li>'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
});

test('injectArticleSeo populates #root with semantic article HTML and clean JSON-LD', () => {
  const shell = '<!doctype html><html><head><title>Home</title></head><body><div id="root"></div><noscript>old</noscript></body></html>';
  const html = injectArticleSeo(
    shell,
    {
      title: 'Test Builder Article',
      slug: 'test-builder-article',
      excerpt: 'Clear summary for builders.',
      quick_summary: '- First point\n- Second point',
      content: '## Why It Matters\n\nBuilders need clean [Local SEO](/services#local-seo).',
      featured_image: '/images/article-local-seo.jpg',
      published_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-15T00:00:00Z',
      noindex: false,
      faqs: [{ question: 'Does it work?', answer: 'Yes, measurably.' }],
    },
    'https://www.ajithgrowth.com\n'
  );
  assert.ok(html.includes('<link rel="canonical" href="https://www.ajithgrowth.com/insights/test-builder-article" />'));
  assert.ok(html.includes('content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"'));
  assert.ok(html.includes('<h1>Test Builder Article</h1>'));
  assert.ok(html.includes('<h2>Why It Matters</h2>'));
  assert.ok(html.includes('<a href="/services#local-seo">Local SEO</a>'));
  assert.ok(!html.includes('ajithgrowth.com\\n'));
  assert.ok(!html.includes('<div id="root"></div>'), '#root must not be empty in initial HTML');

  const ldMatch = html.match(/<script id="page-schema-jsonld" type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, 'JSON-LD script must exist');
  const parsed = JSON.parse(ldMatch[1]);
  const blogPosting = parsed['@graph'].find((n: any) => n['@type'] === 'BlogPosting');
  assert.ok(blogPosting, 'BlogPosting entity must exist');
  assert.equal(blogPosting.url, 'https://www.ajithgrowth.com/insights/test-builder-article');
});

// ---------------------------------------------------------------------------
// 4. Page-Specific Structured Data (Module F4)
// ---------------------------------------------------------------------------
test('schemaBuilder emits AboutPage, ContactPage, CollectionPage+ItemList, and industry Services', () => {
  const about = buildPageSchemaGraph({
    title: 'About',
    description: 'About Ajith',
    canonicalUrl: '/about',
    pageType: 'AboutPage',
  });
  assert.ok(about['@graph'].some((n: any) => n['@type'] === 'AboutPage'));

  const contact = buildPageSchemaGraph({
    title: 'Contact',
    description: 'Contact Ajith',
    canonicalUrl: '/contact',
    pageType: 'ContactPage',
  });
  assert.ok(contact['@graph'].some((n: any) => n['@type'] === 'ContactPage'));

  const insights = buildPageSchemaGraph({
    title: 'Insights',
    description: 'Insights',
    canonicalUrl: '/insights',
    pageType: 'CollectionPage',
    collectionItems: [{ name: 'Article 1', url: '/insights/article-1' }],
  });
  assert.ok(insights['@graph'].some((n: any) => n['@type'] === 'CollectionPage'));
  assert.ok(insights['@graph'].some((n: any) => n['@type'] === 'ItemList'));

  const construction = buildPageSchemaGraph({
    title: 'Construction',
    description: 'Construction',
    canonicalUrl: '/industries/construction',
    industryServices: 'construction',
  });
  assert.ok(construction['@graph'].filter((n: any) => n['@type'] === 'Service').length >= 3);
});

// ---------------------------------------------------------------------------
// 5. Built dist/ Output Verification (Module K1)
// ---------------------------------------------------------------------------
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  const expectedSixSlugs = [
    'generative-engine-optimization-ai-search-builders',
    'conversion-tracking-custom-builders-offline-crm',
    'high-ticket-remodeling-landing-page-architecture',
    'google-business-profile-ranking-signals-contractors',
    'local-seo-framework-custom-home-builders',
    'google-ads-residential-construction-cost-per-lead',
  ];

  test('dist/sitemap-static.xml contains all 6 existing articles and clean URLs', () => {
    const sm = fs.readFileSync(path.join(distDir, 'sitemap-static.xml'), 'utf8');
    for (const slug of expectedSixSlugs) {
      assert.ok(sm.includes(`/insights/${slug}</loc>`), `Missing slug in sitemap-static.xml: ${slug}`);
    }
    assert.ok(!sm.includes('\\n'), 'No escaped newlines in sitemap');
    assert.ok(!fs.existsSync(path.join(distDir, 'sitemap.xml')), 'dist/sitemap.xml must not shadow /api/sitemap rewrite');
  });

  test('all 6 prerendered article HTML files have non-empty #root, valid JSON-LD, and zero raw Markdown', () => {
    for (const slug of expectedSixSlugs) {
      const html = fs.readFileSync(path.join(distDir, 'insights', slug, 'index.html'), 'utf8');
      assert.ok(!html.includes('<div id="root"></div>'), `${slug}: #root must be populated`);
      assert.ok(html.includes('name="robots" content="index, follow'), `${slug}: missing robots meta`);
      assert.ok(!html.includes('## '), `${slug}: raw markdown heading leaked in initial HTML`);
      const ldMatch = html.match(/<script id="page-schema-jsonld" type="application\/ld\+json">([\s\S]*?)<\/script>/);
      assert.ok(ldMatch, `${slug}: missing JSON-LD`);
      const parsed = JSON.parse(ldMatch[1]);
      assert.ok(parsed['@graph'].some((n: any) => n['@type'] === 'BlogPosting' && Boolean(n.url)));
    }
  });
}


  test('dist/robots.txt declares approved non-WWW sitemap and protects /admin and /api/', () => {
    const robots = fs.readFileSync(path.join(distDir, 'robots.txt'), 'utf8');
    assert.ok(robots.includes('Sitemap: https://ajithgrowth.com/sitemap.xml'), 'robots.txt must declare approved non-WWW sitemap');
    assert.ok(robots.includes('Disallow: /admin'), 'robots.txt must disallow /admin');
    assert.ok(robots.includes('Disallow: /api/'), 'robots.txt must disallow /api/');
  });

  test('preview deployment noindex guard and GA4 preview debug_mode guard are active in source', () => {
    const articleApi = fs.readFileSync(path.resolve(process.cwd(), 'api/article.ts'), 'utf8');
    assert.ok(articleApi.includes("VERCEL_ENV === 'preview'"), 'api/article.ts must guard X-Robots-Tag on Vercel Preview');
    const analyticsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/analytics.ts'), 'utf8');
    assert.ok(analyticsSrc.includes("debug_mode: true"), 'analytics.ts must tag preview/local hits with debug_mode');
  });


  test('dist/admin/index.html exists as noindex SPA shell and is excluded from sitemap', () => {
    const adminHtml = fs.readFileSync(path.join(distDir, 'admin', 'index.html'), 'utf8');
    assert.ok(adminHtml.includes('noindex, nofollow'), 'dist/admin/index.html must include noindex, nofollow');
    assert.ok(adminHtml.includes('<div id="root"></div>'), 'dist/admin/index.html must preserve #root mount node');
    const sm = fs.readFileSync(path.join(distDir, 'sitemap-static.xml'), 'utf8');
    assert.ok(!sm.includes('/admin'), 'sitemap-static.xml must never include /admin');
  });


  test('Module F: Organization omits invalid audience & priceRange, includes business image, and deduplicates knowsAbout', () => {
    const graph = buildPageSchemaGraph({
      title: 'Construction',
      description: 'Desc',
      canonicalUrl: '/industries/construction',
      industryServices: 'construction',
    })['@graph'];
    const org = graph.find((n: any) => Array.isArray(n['@type']) && n['@type'].includes('Organization'));
    const person = graph.find((n: any) => n['@type'] === 'Person');
    assert.ok(org, 'Organization node present');
    assert.strictEqual(org.audience, undefined, 'Organization must not contain invalid audience property');
    assert.strictEqual(org.priceRange, undefined, 'Organization must not invent priceRange');
    assert.ok(org.image?.url?.includes('ajith-founder-office.png'), 'Organization must include business image separate from logo');
    assert.strictEqual(new Set(org.knowsAbout).size, org.knowsAbout.length, 'Org knowsAbout has no duplicates');
    assert.strictEqual(new Set(person.knowsAbout).size, person.knowsAbout.length, 'Person knowsAbout has no duplicates');
    const services = graph.filter((n: any) => n['@type'] === 'Service');
    assert.ok(services.length >= 3 && services.every((s: any) => s.audience && s.areaServed && s.provider), 'Services include audience, areaServed, provider');
  });

  test('Module F2: formatSchemaDateTime preserves ISO timestamps with +05:30 timezone and keeps historical dates truthful', () => {
    assert.strictEqual(formatSchemaDateTime('2026-08-15T05:00:00.000Z'), '2026-08-15T10:30:00+05:30');
    assert.strictEqual(formatSchemaDateTime('2026-08-15'), '2026-08-15');
  });

  test('Module D & I: prerendered /industries/construction links to construction articles and /about', () => {
    const conHtml = fs.readFileSync(path.join(distDir, 'industries', 'construction', 'index.html'), 'utf8');
    assert.ok(conHtml.includes('/insights/google-ads-residential-construction-cost-per-lead'));
    assert.ok(conHtml.includes('/insights/high-ticket-remodeling-landing-page-architecture'));
    assert.ok(conHtml.includes('href="/about"'));
  });


  test('Option 1 approval: DEFAULT_SITE_URL is https://ajithgrowth.com and built canonicals match non-WWW', () => {
    assert.equal(DEFAULT_SITE_URL, 'https://ajithgrowth.com');
    const homeHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
    assert.ok(homeHtml.includes('<link rel="canonical" href="https://ajithgrowth.com" />'));
    const sm = fs.readFileSync(path.join(distDir, 'sitemap-static.xml'), 'utf8');
    assert.ok(!sm.includes('www.ajithgrowth.com'), 'sitemap must not contain www URLs');
  });


  test('Module B GA4 fix: analytics.ts pushes native arguments object (not rest-parameter Array) to dataLayer', () => {
    const analyticsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/analytics.ts'), 'utf8');
    assert.ok(analyticsSrc.includes('window.dataLayer?.push(arguments);'), 'gtag() must push native arguments object');
    assert.ok(!analyticsSrc.includes('function (...args: any[])'), 'gtag() must NOT use rest-parameter Array');
    assert.ok(analyticsSrc.includes("gtag('js', new Date());"), 'gtag js command must run before config');
    assert.ok(analyticsSrc.includes("send_page_view: true"), 'initial page_view must be sent on config');
    const contactSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ContactForm.tsx'), 'utf8');
    assert.ok(contactSrc.indexOf("setStatus('success')") < contactSrc.indexOf("consultation_form_submit"), 'consultation_form_submit must fire only after successful submission');
  });

console.log(`\nAll ${passed} SEO verification tests passed.`);
