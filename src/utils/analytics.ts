/**
 * Analytics & Conversion Tracking Helper
 * Supports Google Analytics 4 (gtag.js), Google Tag Manager (dataLayer),
 * SPA route-change page_view tracking, and session-scoped campaign attribution
 * without transmitting PII or firing duplicate events.
 */

import { siteConfig } from '../data/siteConfig';

declare global {
  interface Window {
    dataLayer?: any[];
    gtag?: (...args: any[]) => void;
  }
}

export type AnalyticsEventName =
  | 'consultation_cta_click'
  | 'whatsapp_click'
  | 'phone_click'
  | 'email_click'
  | 'consultation_form_start'
  | 'consultation_form_submit'
  | 'article_click'
  | 'category_filter_click'
  | 'industry_selection'
  | 'service_cta_click';

export const ATTRIBUTION_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'gclid',
  'gbraid',
  'wbraid',
  'gad_source',
  'gad_campaignid',
] as const;

export type AttributionParamKey = (typeof ATTRIBUTION_PARAMS)[number];
export type CampaignAttribution = Partial<Record<AttributionParamKey, string>>;

const ATTRIBUTION_STORAGE_KEY = 'ajith_growth_attribution_v1';
const CONVERSION_EVENTS = new Set<AnalyticsEventName>([
  'consultation_cta_click',
  'whatsapp_click',
  'phone_click',
  'email_click',
  'consultation_form_start',
  'consultation_form_submit',
]);

// Defensive PII blocklist so personally identifiable form data is never sent to analytics
const BLOCKED_PII_KEYS = new Set([
  'name',
  'email',
  'phone',
  'telephone',
  'businessName',
  'business_name',
  'address',
  'message',
]);

let lastTrackedPagePath: string | null = null;
let initialPageViewHandled = false;

function sanitizeEventProperties(properties?: Record<string, any>): Record<string, any> {
  if (!properties || typeof properties !== 'object') return {};
  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (BLOCKED_PII_KEYS.has(key)) continue;
    if (value === undefined || value === null || value === '') continue;
    clean[key] = value;
  }
  return clean;
}

export function captureAttribution(search?: string): CampaignAttribution {
  if (typeof window === 'undefined') return {};
  const queryString = typeof search === 'string' ? search : window.location.search;
  const params = new URLSearchParams(queryString);
  const incoming: CampaignAttribution = {};

  for (const key of ATTRIBUTION_PARAMS) {
    const val = params.get(key)?.trim();
    if (val) {
      incoming[key] = val.slice(0, 200);
    }
  }

  let existing: CampaignAttribution = {};
  try {
    const raw = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (raw) existing = JSON.parse(raw) || {};
  } catch {
    // Ignore restricted storage environments (private browsing / sandboxed iframes)
  }

  const merged: CampaignAttribution = { ...existing, ...incoming };
  if (Object.keys(incoming).length > 0) {
    try {
      window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Non-fatal
    }
  }
  return merged;
}

export function getAttribution(): CampaignAttribution {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CampaignAttribution) : {};
  } catch {
    return {};
  }
}

export function initAnalytics() {
  if (typeof window === 'undefined') return;

  captureAttribution(window.location.search);

  const gaId = siteConfig.analytics.gaMeasurementId;
  const gtmId = siteConfig.analytics.gtmId;

  // Initialize GA4 only if gaMeasurementId is configured and non-empty
  if (gaId) {
    if (!document.getElementById('ga4-script')) {
      const script = document.createElement('script');
      script.id = 'ga4-script';
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
      document.head.appendChild(script);

      window.dataLayer = window.dataLayer || [];
      // CRITICAL: gtag.js only processes native Arguments objects pushed to dataLayer.
      // Using a rest parameter (...args) pushes a plain Array, which gtag.js ignores as deferred/unprocessed hits.
      const gtag = function () {
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer?.push(arguments);
      } as (...args: any[]) => void;
      window.gtag = gtag;
      gtag('js', new Date());
      const hostname = (window.location.hostname || '').toLowerCase();
      const isPreviewOrLocalHost =
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname.endsWith('.vercel.app') ||
        hostname.endsWith('.netlify.app');
      const hasDebugQuery = new URLSearchParams(window.location.search).get('ga_debug') === '1';

      // Initial page_view is sent here; subsequent SPA navigations are sent via trackPageView().
      // On preview/local hosts, enable GA4 debug_mode and internal traffic tagging so QA does not
      // contaminate standard production analytics while keeping all production event names intact.
      gtag('config', gaId, {
        send_page_view: true,
        ...(isPreviewOrLocalHost ? { debug_mode: true, traffic_type: 'internal' } : hasDebugQuery ? { debug_mode: true } : {}),
      });
      initialPageViewHandled = true;
      lastTrackedPagePath = window.location.pathname + window.location.search;
    }
  }

  // Initialize GTM only if gtmId is configured and non-empty
  if (gtmId) {
    if (!document.getElementById('gtm-script')) {
      const script = document.createElement('script');
      script.id = 'gtm-script';
      script.async = true;
      script.innerHTML = `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${encodeURIComponent(gtmId)}');`;
      document.head.appendChild(script);
    }
  }
}

export function trackPageView(path: string, title?: string) {
  if (typeof window === 'undefined') return;

  const cleanPath = path.split('#')[0] || '/';
  captureAttribution(cleanPath.includes('?') ? cleanPath.slice(cleanPath.indexOf('?')) : '');

  // Prevent duplicating the initial page_view already sent by gtag('config', ...)
  if (initialPageViewHandled && lastTrackedPagePath === cleanPath) {
    return;
  }
  lastTrackedPagePath = cleanPath;

  const pagePayload = {
    page_path: cleanPath,
    page_location: window.location.href,
    page_title: title || document.title,
  };

  const hasGtm = Boolean(siteConfig.analytics.gtmId);

  if (typeof window.gtag === 'function') {
    window.gtag('event', 'page_view', pagePayload);
  }
  if (hasGtm && Array.isArray(window.dataLayer)) {
    window.dataLayer.push({ event: 'virtual_page_view', ...pagePayload });
  }
}

export function trackEvent(eventName: AnalyticsEventName, properties?: Record<string, any>) {
  if (typeof window === 'undefined') return;

  const sanitizedProps = sanitizeEventProperties(properties);
  const attribution = CONVERSION_EVENTS.has(eventName) ? getAttribution() : {};
  const mergedProps = {
    ...attribution,
    ...sanitizedProps,
  };

  const hasGtm = Boolean(siteConfig.analytics.gtmId);
  const hasGtag = typeof window.gtag === 'function';

  // Dispatch to gtag when available; only push structured object to dataLayer
  // when GTM is configured (or gtag is absent) to prevent duplicate GA4 events.
  if (hasGtag) {
    window.gtag!('event', eventName, mergedProps);
  }
  if ((hasGtm || !hasGtag) && Array.isArray(window.dataLayer)) {
    window.dataLayer.push({
      event: eventName,
      timestamp: new Date().toISOString(),
      ...mergedProps,
    });
  }

  // Log in development for auditability
  if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
    console.debug(`[Analytics Tracked] ${eventName}`, mergedProps);
  }
}
