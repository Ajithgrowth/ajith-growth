import {
  getPreferredSiteUrl,
  getPublishedArticleEntries,
  getRequestOrigin,
  mergeDynamicSitemap,
} from '../server/cmsRuntime.js';

export default async function handler(req: any, res: any) {
  const preferredOrigin = getPreferredSiteUrl();
  const fetchOrigin = getRequestOrigin(req?.headers);

  try {
    const [staticResult, cmsResult] = await Promise.allSettled([
      fetch(`${fetchOrigin}/sitemap-static.xml`),
      getPublishedArticleEntries(),
    ]);

    let staticXml = '';
    if (staticResult.status === 'fulfilled' && staticResult.value?.ok) {
      staticXml = await staticResult.value.text().catch(() => '');
    } else {
      console.error('[api/sitemap] Failed to fetch static sitemap base from', `${fetchOrigin}/sitemap-static.xml`);
    }

    const cmsPayload =
      cmsResult.status === 'fulfilled'
        ? cmsResult.value
        : { entries: [], cmsStatus: 'degraded' as const, error: 'Promise rejected' };

    if (cmsPayload.cmsStatus === 'degraded') {
      console.error('[api/sitemap] Serving fallback sitemap due to CMS query failure:', cmsPayload.error);
    }

    const xml = mergeDynamicSitemap(staticXml, cmsPayload.entries, preferredOrigin, cmsPayload.cmsStatus);

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.setHeader('X-Sitemap-CMS-Status', cmsPayload.cmsStatus);
    return res.status(200).send(xml);
  } catch (error) {
    console.error('[api/sitemap] Unhandled error generating sitemap:', error);
    const fallbackXml = mergeDynamicSitemap('', [], preferredOrigin, 'degraded');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.setHeader('X-Sitemap-CMS-Status', 'degraded');
    return res.status(200).send(fallbackXml);
  }
}
