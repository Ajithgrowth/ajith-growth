import { useEffect } from 'react';
import { siteConfig } from '../data/siteConfig';
import {
  buildPageSchemaGraph,
  type SchemaCollectionItem,
  type SchemaPageType,
} from '../data/schemaBuilder';
import { normalizeUrl } from '../utils/url';

export interface BreadcrumbItem {
  name: string;
  url: string;
}

export interface SEOProps {
  title: string;
  description: string;
  canonicalUrl?: string;
  ogImage?: string;
  ogType?: 'website' | 'article';
  pageType?: SchemaPageType;
  publishedTime?: string;
  modifiedTime?: string;
  author?: string;
  breadcrumbs?: BreadcrumbItem[];
  faqs?: { question: string; answer: string }[];
  noindex?: boolean;
  schema?: Record<string, any> | Record<string, any>[];
  keywords?: string[];
  articleSection?: string;
  imageAlt?: string;
  includeLocalBusiness?: boolean;
  includeServices?: boolean;
  industryServices?: 'construction' | 'boutiques';
  collectionItems?: SchemaCollectionItem[];
}

export function SEO({
  title,
  description,
  canonicalUrl = siteConfig.canonicalDomain,
  ogImage = `${siteConfig.canonicalDomain}/images/og-default.jpg`,
  ogType = 'website',
  pageType = 'WebPage',
  publishedTime,
  modifiedTime,
  author = siteConfig.founder.name,
  breadcrumbs,
  faqs,
  noindex = false,
  schema,
  keywords,
  articleSection,
  imageAlt,
  includeLocalBusiness = false,
  includeServices = false,
  industryServices,
  collectionItems,
}: SEOProps) {
  const fullTitle = title.includes('Ajith')
    ? title
    : `${title} | ${siteConfig.brandName}`;

  useEffect(() => {
    const resolvedCanonicalUrl = normalizeUrl(canonicalUrl, siteConfig.canonicalDomain);
    const resolvedOgImage = normalizeUrl(ogImage, siteConfig.canonicalDomain);

    // 1. Title
    document.title = fullTitle;

    // 2. Helper to set, create, or remove meta tags
    const setMetaTag = (attrName: string, attrValue: string, content: string) => {
      let meta = document.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement;
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute(attrName, attrValue);
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', content);
    };

    const removeMetaTag = (attrName: string, attrValue: string) => {
      const existing = document.querySelector(`meta[${attrName}="${attrValue}"]`);
      if (existing) existing.remove();
    };

    // Robots meta tag for clean indexation control
    setMetaTag(
      'name',
      'robots',
      noindex
        ? 'noindex, nofollow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    );

    setMetaTag('name', 'description', description);
    setMetaTag('property', 'og:title', fullTitle);
    setMetaTag('property', 'og:description', description);
    setMetaTag('property', 'og:url', resolvedCanonicalUrl);
    setMetaTag('property', 'og:image', resolvedOgImage);
    setMetaTag('property', 'og:type', ogType);
    setMetaTag('property', 'og:site_name', siteConfig.brandName);
    setMetaTag('name', 'twitter:title', fullTitle);
    setMetaTag('name', 'twitter:description', description);
    setMetaTag('name', 'twitter:image', resolvedOgImage);
    setMetaTag('name', 'twitter:card', 'summary_large_image');

    // Google Site Verification meta tag (only if configured)
    if (siteConfig.analytics.googleSiteVerification) {
      setMetaTag('name', 'google-site-verification', siteConfig.analytics.googleSiteVerification);
    }

    // Set article-specific meta tags on article routes; clean up stale tags on non-article routes
    if (ogType === 'article' && publishedTime) {
      setMetaTag('property', 'article:published_time', publishedTime);
    } else {
      removeMetaTag('property', 'article:published_time');
    }

    if (ogType === 'article' && modifiedTime) {
      setMetaTag('property', 'article:modified_time', modifiedTime);
    } else {
      removeMetaTag('property', 'article:modified_time');
    }

    if (ogType === 'article' && author) {
      setMetaTag('property', 'article:author', author);
    } else {
      removeMetaTag('property', 'article:author');
    }

    // 3. Canonical link
    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', resolvedCanonicalUrl);

    // 4. Schema JSON-LD Graph for Entity and GEO readiness
    let scriptTag = document.getElementById('page-schema-jsonld') as HTMLScriptElement;
    if (!scriptTag) {
      scriptTag = document.createElement('script');
      scriptTag.id = 'page-schema-jsonld';
      scriptTag.type = 'application/ld+json';
      document.head.appendChild(scriptTag);
    }

    if (schema) {
      scriptTag.textContent = JSON.stringify(schema);
    } else {
      const schemaGraph = buildPageSchemaGraph({
        title: fullTitle,
        description,
        canonicalUrl: resolvedCanonicalUrl,
        ogImage: resolvedOgImage,
        ogType,
        pageType,
        publishedTime,
        modifiedTime,
        breadcrumbs,
        faqs,
        keywords,
        articleSection,
        imageAlt,
        includeLocalBusiness,
        includeServices,
        industryServices,
        collectionItems,
      });
      scriptTag.textContent = JSON.stringify(schemaGraph);
    }
  }, [fullTitle, description, canonicalUrl, ogImage, ogType, pageType, publishedTime, modifiedTime, author, breadcrumbs, faqs, noindex, schema, keywords, articleSection, imageAlt, includeLocalBusiness, includeServices, industryServices, collectionItems]);

  return null;
}
