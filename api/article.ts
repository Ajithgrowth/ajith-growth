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
    const slug = String(req.query?.slug || '').trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return res.status(404).send('Not found');
    }

    const preferredOrigin = getPreferredSiteUrl();
    const fetchOrigin = getRequestOrigin(req?.headers);
    const article = await getPublishedArticleRecord(slug);

    if (!article) {
      const redirect = await getArticleRedirect(slug);
      if (redirect) {
        return res.redirect(301, `${preferredOrigin}/insights/${redirect}`);
      }
      const notFound = await fetch(`${fetchOrigin}/404.html`).catch(() => null);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(404).send(notFound?.ok ? await notFound.text() : 'Not found');
    }

    const shellResponse = await fetch(`${fetchOrigin}/?cms-shell=1`);
    if (!shellResponse.ok) {
      return res.status(503).send('Article is temporarily unavailable.');
    }

    const html = injectArticleSeo(await shellResponse.text(), article, preferredOrigin);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res.status(200).send(html);
  } catch (error) {
    console.error('[api/article] CMS article route failed:', error);
    return res.status(503).send('Article is temporarily unavailable.');
  }
}
