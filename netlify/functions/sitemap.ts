import {
  getPreferredSiteUrl,
  getPublishedArticleEntries,
  getRequestOrigin,
  mergeDynamicSitemap,
} from '../../server/cmsRuntime.js';

export async function handler(event: any) {
  const preferredOrigin = getPreferredSiteUrl();
  const fetchOrigin = getRequestOrigin(event?.headers);

  try {
    const [staticResult, cmsResult] = await Promise.allSettled([
      fetch(`${fetchOrigin}/sitemap-static.xml`),
      getPublishedArticleEntries(),
    ]);

    const staticXml =
      staticResult.status === 'fulfilled' && staticResult.value?.ok
        ? await staticResult.value.text().catch(() => '')
        : '';

    const cmsPayload =
      cmsResult.status === 'fulfilled'
        ? cmsResult.value
        : { entries: [], cmsStatus: 'degraded' as const };

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
        'X-Sitemap-CMS-Status': cmsPayload.cmsStatus,
      },
      body: mergeDynamicSitemap(staticXml, cmsPayload.entries, preferredOrigin, cmsPayload.cmsStatus),
    };
  } catch (error) {
    console.error('[netlify/sitemap] Unhandled error generating sitemap:', error);
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        'X-Sitemap-CMS-Status': 'degraded',
      },
      body: mergeDynamicSitemap('', [], preferredOrigin, 'degraded'),
    };
  }
}
