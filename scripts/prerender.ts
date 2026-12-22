import fs from 'node:fs';
import path from 'node:path';
import { getAllSeoRoutes } from '../src/data/seoData.ts';
import { getAllArticles } from '../src/generated/insights.ts';
import { siteConfig } from '../src/data/siteConfig.ts';
import { buildPageSchemaGraph } from '../src/data/schemaBuilder.ts';
import { normalizeUrl } from '../src/utils/url.ts';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const BASE_HTML_PATH = path.join(DIST_DIR, 'index.html');
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

if (!fs.existsSync(BASE_HTML_PATH)) {
  console.error('prerender.ts: dist/index.html not found. Run vite build first.');
  process.exit(1);
}

function escapeAttr(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const baseTemplate = fs.readFileSync(BASE_HTML_PATH, 'utf8');

// Combine static routes and individual article routes. Category filtering stays on /insights.
const allArticles = getAllArticles();
const routes = getAllSeoRoutes(allArticles);

let renderedCount = 0;

for (const route of routes) {
  const canonicalUrl = normalizeUrl(route.canonicalUrl, siteConfig.canonicalDomain);
  const ogImage = normalizeUrl(route.ogImage, siteConfig.canonicalDomain);
  const safeTitle = escapeAttr(route.title);
  const safeDescription = escapeAttr(route.description);
  const safeCanonical = escapeAttr(canonicalUrl);
  const safeOgImage = escapeAttr(ogImage);

  let html = baseTemplate;

  // 1. Replace <title>
  html = html.replace(/<title>.*?<\/title>/s, `<title>${safeTitle}</title>`);

  // 2. Replace meta description
  html = html.replace(
    /<meta name="description" content=".*?" \/>/s,
    `<meta name="description" content="${safeDescription}" />`
  );

  // 2b. Ensure robots meta tag is present in initial HTML
  const robotsTag = '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />';
  if (/<meta name="robots"[^>]*>/i.test(html)) {
    html = html.replace(/<meta name="robots"[^>]*>/i, robotsTag);
  } else {
    html = html.replace('</head>', `    ${robotsTag}\n  </head>`);
  }

  // 3. Replace canonical
  html = html.replace(
    /<link rel="canonical" href=".*?" \/>/s,
    `<link rel="canonical" href="${safeCanonical}" />`
  );

  // 4. Replace og:title
  html = html.replace(
    /<meta property="og:title" content=".*?" \/>/s,
    `<meta property="og:title" content="${safeTitle}" />`
  );

  // 5. Replace og:description
  html = html.replace(
    /<meta property="og:description" content=".*?" \/>/s,
    `<meta property="og:description" content="${safeDescription}" />`
  );

  // 6. Replace og:url
  html = html.replace(
    /<meta property="og:url" content=".*?" \/>/s,
    `<meta property="og:url" content="${safeCanonical}" />`
  );

  // 7. Replace og:image
  html = html.replace(
    /<meta property="og:image" content=".*?" \/>/s,
    `<meta property="og:image" content="${safeOgImage}" />`
  );

  // 8. Replace og:type
  html = html.replace(
    /<meta property="og:type" content=".*?" \/>/s,
    `<meta property="og:type" content="${route.ogType}" />`
  );

  // 9. Replace twitter tags
  html = html.replace(
    /<meta name="twitter:title" content=".*?" \/>/s,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta name="twitter:description" content=".*?" \/>/s,
    `<meta name="twitter:description" content="${safeDescription}" />`
  );
  html = html.replace(
    /<meta name="twitter:image" content=".*?" \/>/s,
    `<meta name="twitter:image" content="${safeOgImage}" />`
  );

  // 10. Replace JSON-LD schema using unified schemaBuilder
  const schema = buildPageSchemaGraph({
    title: route.title,
    description: route.description,
    canonicalUrl,
    ogImage,
    ogType: route.ogType,
    pageType: route.pageType,
    publishedTime: route.publishedTime,
    modifiedTime: route.modifiedTime,
    breadcrumbs: route.breadcrumbs,
    faqs: route.faqs,
    keywords: route.keywords,
    articleSection: route.articleSection,
    imageAlt: route.imageAlt,
    includeLocalBusiness: route.path === '/contact',
    includeServices: route.path === '/services',
    industryServices: route.industryServices,
    collectionItems: route.collectionItems,
  });
  const schemaTag = `<script id="page-schema-jsonld" type="application/ld+json">\n${JSON.stringify(schema, null, 2).replace(/</g, '\\u003c')}\n    </script>`;
  html = html.replace(/<script id="page-schema-jsonld" type="application\/ld\+json">.*?<\/script>/s, schemaTag);
  if (!html.includes('id="page-schema-jsonld"')) {
    html = html.replace(/<script type="application\/ld\+json">.*?<\/script>/s, schemaTag);
  }

  // 10b. Google Site Verification meta tag (if configured)
  if (siteConfig.analytics.googleSiteVerification) {
    const gscTag = `<meta name="google-site-verification" content="${escapeAttr(siteConfig.analytics.googleSiteVerification)}" />\n  `;
    if (!html.includes('name="google-site-verification"')) {
      html = html.replace('</head>', `  ${gscTag}</head>`);
    }
  }

  // 11. Inject crawler-accessible semantic HTML directly into <div id="root">
  // (createRoot in src/main.tsx cleanly replaces #root on mount with zero hydration mismatch).
  const extraSection =
    route.path === '/industries/construction'
      ? `<nav aria-label="Related links"><p><a href="/services">Services</a> | <a href="/about">About Ajith Growth</a> | <a href="/contact?industry=construction">Discuss Your Growth System</a></p></nav><section><h2>Construction Google Growth Guides</h2><ul>${allArticles
          .map((a) => `<li><a href="/insights/${escapeAttr(a.slug)}">${escapeAttr(a.title)}</a></li>`)
          .join('')}</ul></section>`
      : '';
  const initialRootHtml = `<div id="root"><header style="background:#0D1B2A;color:#FFFFFF;padding:2rem 1rem;text-align:center;"><h1 style="font-size:1.8rem;margin:0 0 0.5rem 0;">${escapeAttr(route.noscriptHeading)}</h1><p style="color:#94A3B8;margin:0;">Ajith Growth | Technology, Business &amp; Google Growth</p></header><main id="main-content" style="max-width:860px;margin:2rem auto;padding:0 1rem;font-family:Inter,sans-serif;line-height:1.7;color:#1E293B;">${route.noscriptBody}${extraSection}</main></div>`;
  html = html.replace(/<div id="root">.*?<\/div>/s, initialRootHtml);

  // Keep <noscript> lightweight so content is not duplicated
  html = html.replace(
    /<noscript>.*?<\/noscript>/s,
    '<noscript><p>JavaScript enhances interactive navigation on Ajith Growth.</p></noscript>'
  );

  // Determine output path
  let targetFile: string;
  if (route.path === '/') {
    targetFile = path.join(DIST_DIR, 'index.html');
  } else {
    const routeFolder = path.join(DIST_DIR, route.path.replace(/^\//, ''));
    if (!fs.existsSync(routeFolder)) {
      fs.mkdirSync(routeFolder, { recursive: true });
    }
    targetFile = path.join(routeFolder, 'index.html');
  }

  fs.writeFileSync(targetFile, html, 'utf8');
  renderedCount++;
}

console.log(`prerender.ts: Successfully prerendered ${renderedCount} static routes.`);

// Emit dedicated noindex SPA shell for /admin so Vercel (with cleanUrls: true and 404.html)
// serves /admin directly with HTTP 200 without adding /admin to sitemap-static.xml.
const adminDir = path.join(DIST_DIR, 'admin');
if (!fs.existsSync(adminDir)) {
  fs.mkdirSync(adminDir, { recursive: true });
}
let adminHtml = baseTemplate
  .replace(/<title>.*?<\/title>/s, '<title>Ajith Growth CMS</title>')
  .replace(/<meta\s+name=["']robots["'][^>]*>/gi, '<meta name="robots" content="noindex, nofollow" />')
  .replace(/<link\s+rel=["']canonical["'][^>]*>/gi, '')
  .replace(/<script\s+id=["']page-schema-jsonld["'][^>]*>[\s\S]*?<\/script>/gi, '');
if (!/<meta\s+name=["']robots["'][^>]*>/i.test(adminHtml)) {
  adminHtml = adminHtml.replace('</head>', '    <meta name="robots" content="noindex, nofollow" />\n  </head>');
}
fs.writeFileSync(path.join(adminDir, 'index.html'), adminHtml, 'utf8');


// Automated sitemap-static.xml generation (canonical domain sanitized)
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes
  .map((r) => {
    const loc = normalizeUrl(r.canonicalUrl, siteConfig.canonicalDomain);
    return `  <url>\n    <loc>${escapeAttr(loc)}</loc>${r.lastmod ? `\n    <lastmod>${escapeAttr(r.lastmod)}</lastmod>` : ''}\n  </url>`;
  })
  .join('\n')}
</urlset>
`;

fs.writeFileSync(path.join(DIST_DIR, 'sitemap-static.xml'), sitemapXml, 'utf8');
// Remove dist/sitemap.xml if copied from public/ so Vercel's /sitemap.xml -> /api/sitemap
// rewrite executes dynamically and merges live Supabase CMS articles.
const distSitemapPath = path.join(DIST_DIR, 'sitemap.xml');
if (fs.existsSync(distSitemapPath)) {
  fs.unlinkSync(distSitemapPath);
}

const robotsContent = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ${siteConfig.canonicalDomain}/sitemap.xml\n`;
fs.writeFileSync(path.join(DIST_DIR, 'robots.txt'), robotsContent, 'utf8');

if (fs.existsSync(PUBLIC_DIR)) {
  fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemapXml, 'utf8');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap-static.xml'), sitemapXml, 'utf8');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'robots.txt'), robotsContent, 'utf8');
}

console.log(`prerender.ts: Successfully generated sitemap-static.xml (${routes.length} URLs) and robots.txt.`);
