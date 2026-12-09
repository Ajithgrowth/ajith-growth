import {
  getArticleRedirect,
  getPreferredSiteUrl,
  getPublishedArticleRecord,
  getRequestOrigin,
  injectArticleSeo,
} from '../../server/cmsRuntime.js';

export async function handler(event: any) {
  try {
    const slug = String(event.queryStringParameters?.slug || '').trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return { statusCode: 404, body: 'Not found' };
    }

    const preferredOrigin = getPreferredSiteUrl();
    const fetchOrigin = getRequestOrigin(event?.headers);
    const article = await getPublishedArticleRecord(slug);

    if (!article) {
      const redirect = await getArticleRedirect(slug);
      if (redirect) {
        return {
          statusCode: 301,
          headers: { Location: `${preferredOrigin}/insights/${redirect}` },
          body: '',
        };
      }
      const notFound = await fetch(`${fetchOrigin}/404.html`).catch(() => null);
      return {
        statusCode: 404,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
        body: notFound?.ok ? await notFound.text() : 'Not found',
      };
    }

    const shellResponse = await fetch(`${fetchOrigin}/?cms-shell=1`);
    if (!shellResponse.ok) {
      return { statusCode: 503, body: 'Article is temporarily unavailable.' };
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
      body: injectArticleSeo(await shellResponse.text(), article, preferredOrigin),
    };
  } catch (error) {
    console.error('[netlify/article] CMS article route failed:', error);
    return { statusCode: 503, body: 'Article is temporarily unavailable.' };
  }
}
