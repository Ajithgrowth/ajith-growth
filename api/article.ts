// Vercel runs this as native ESM after transpiling TypeScript, so the runtime
// import must name the emitted JavaScript file explicitly.
import {
  getArticleRedirect,
  getPreferredSiteUrl,
  getPublishedArticleRecord,
  getRequestOrigin,
  injectArticleSeo,
} from '../server/cmsRuntime.js';

export default async function handler(req: any, res: any) {
  try {
    const isPreviewDeployment = process.env.VERCEL_ENV === 'preview';
    const slug = String(req.query?.slug || '').trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      return res.status(404).send('Not found');
    }

    const preferredOrigin = getPreferredSiteUrl();
    const fetchOrigin = getRequestOrigin(req?.headers);
    const lookup = await getPublishedArticleRecord(slug);

    // If Supabase is temporarily degraded or unconfigured, gracefully serve the
    // prerendered static article HTML if it exists rather than returning a false 404.
    if (lookup.status === 'degraded' || lookup.status === 'unconfigured') {
      const staticFallback = await fetch(`${fetchOrigin}/insights/${slug}/index.html`).catch(() => null);
      if (staticFallback?.ok) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader(
          'X-Robots-Tag',
          isPreviewDeployment
            ? 'noindex, nofollow'
            : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
        );
        res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
        res.setHeader('X-Article-CMS-Status', lookup.status);
        return res.status(200).send(await staticFallback.text());
      }
      if (lookup.status === 'degraded') {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        return res.status(503).send('Article is temporarily unavailable.');
      }
    }

    const article = lookup.article;

    if (!article) {
      const redirect = await getArticleRedirect(slug);
      if (redirect) {
        return res.redirect(301, `${preferredOrigin}/insights/${redirect}`);
      }
      const notFound = await fetch(`${fetchOrigin}/404.html`).catch(() => null);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      return res.status(404).send(notFound?.ok ? await notFound.text() : 'Not found');
    }

    const shellResponse = await fetch(`${fetchOrigin}/?cms-shell=1`);
    if (!shellResponse.ok) {
      return res.status(503).send('Article is temporarily unavailable.');
    }

    const html = injectArticleSeo(await shellResponse.text(), article, preferredOrigin);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'X-Robots-Tag',
      isPreviewDeployment || article.noindex
        ? 'noindex, nofollow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    );
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res.status(200).send(html);
  } catch (error) {
    console.error('[api/article] CMS article route failed:', error);
    return res.status(503).send('Article is temporarily unavailable.');
  }
}
