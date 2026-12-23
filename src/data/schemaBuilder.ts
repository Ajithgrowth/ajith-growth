import { siteConfig, SCHEMA_IDS } from './siteConfig';
import { services as siteServices } from './services';
import { formatSchemaDateTime, normalizeUrl } from '../utils/url';

export interface SchemaBreadcrumbItem {
  name: string;
  url: string;
}

export interface SchemaFaqItem {
  question: string;
  answer: string;
}

export interface SchemaCollectionItem {
  name: string;
  url: string;
}

export type SchemaPageType = 'WebPage' | 'AboutPage' | 'ContactPage' | 'CollectionPage';

export interface PageSchemaInput {
  title: string;
  description: string;
  canonicalUrl: string;
  ogImage?: string;
  ogType?: 'website' | 'article';
  pageType?: SchemaPageType;
  publishedTime?: string;
  modifiedTime?: string;
  breadcrumbs?: SchemaBreadcrumbItem[];
  faqs?: SchemaFaqItem[];
  keywords?: string[];
  articleSection?: string;
  imageAlt?: string;
  includeLocalBusiness?: boolean;
  includeServices?: boolean;
  industryServices?: 'construction' | 'boutiques';
  collectionItems?: SchemaCollectionItem[];
}

export function buildPageSchemaGraph(input: PageSchemaInput): Record<string, any> {
  const baseUrl = siteConfig.canonicalDomain;
  const resolvedCanonical = normalizeUrl(input.canonicalUrl, baseUrl);
  const resolvedOgImage = input.ogImage ? normalizeUrl(input.ogImage, baseUrl) : undefined;
  const validSameAs = siteConfig.getValidSameAs();
  const pageType: SchemaPageType = input.pageType || 'WebPage';

  const orgEntity: Record<string, any> = {
    '@type': ['Organization', 'ProfessionalService'],
    '@id': SCHEMA_IDS.organization,
    name: siteConfig.brandName,
    url: baseUrl,
    logo: {
      '@type': 'ImageObject',
      '@id': `${baseUrl}/#logo`,
      url: normalizeUrl('/images/ajith-growth-logo.png', baseUrl),
      contentUrl: normalizeUrl('/images/ajith-growth-logo.png', baseUrl),
      caption: siteConfig.brandName,
    },
    image: {
      '@type': 'ImageObject',
      '@id': `${baseUrl}/#business-image`,
      url: normalizeUrl('/images/ajith-founder-office.png', baseUrl),
      contentUrl: normalizeUrl('/images/ajith-founder-office.png', baseUrl),
      caption: 'Ajith Growth — Google Growth Consulting',
    },
    slogan: siteConfig.primaryTagline,
    description: siteConfig.heroSupportingCopy,
    email: siteConfig.email,
    telephone: siteConfig.phone,
    address: {
      '@type': 'PostalAddress',
      streetAddress: siteConfig.address.streetAddress,
      addressLocality: siteConfig.address.addressLocality,
      addressRegion: siteConfig.address.addressRegion,
      postalCode: siteConfig.address.postalCode,
      addressCountry: siteConfig.address.addressCountry,
    },
    founder: {
      '@type': 'Person',
      '@id': SCHEMA_IDS.person,
    },
    knowsAbout: Array.from(new Set([
      'Google Ads Management',
      'SEO and Local SEO',
      'Google Business Profile Optimization',
      'GEO and AI Search Optimization',
      'Landing Page Optimization',
      'Conversion Tracking and Attribution',
      'Google Search Console',
      'GA4 and Performance Analytics',
      'Revenue Growth Consulting',
    ])),
  };

  if (validSameAs.length > 0) {
    orgEntity.sameAs = validSameAs;
  }

  const personEntity: Record<string, any> = {
    '@type': 'Person',
    '@id': SCHEMA_IDS.person,
    name: siteConfig.founder.name,
    jobTitle: siteConfig.founder.title,
    worksFor: {
      '@id': SCHEMA_IDS.organization,
    },
    url: normalizeUrl('/about', baseUrl),
    description: siteConfig.founder.bio,
    knowsAbout: Array.from(new Set([
      'Google Growth Consulting',
      'Residential Construction Growth Systems',
      'Premium Bridal and Designer Boutique Growth',
      'Search Strategy and AI Discoverability',
      'Conversion Attribution and Analytics',
    ])),
  };

  if (validSameAs.length > 0) {
    personEntity.sameAs = validSameAs;
  }

  const webPageEntity: Record<string, any> = {
    '@type': pageType,
    '@id': `${resolvedCanonical}#webpage`,
    url: resolvedCanonical,
    name: input.title,
    description: input.description,
    isPartOf: {
      '@id': SCHEMA_IDS.website,
    },
    about: {
      '@id': SCHEMA_IDS.organization,
    },
  };

  if (pageType === 'AboutPage') {
    webPageEntity.mainEntity = { '@id': SCHEMA_IDS.person };
  } else if (pageType === 'ContactPage') {
    webPageEntity.mainEntity = { '@id': SCHEMA_IDS.organization };
  } else if (pageType === 'CollectionPage' && input.collectionItems && input.collectionItems.length > 0) {
    webPageEntity.mainEntity = { '@id': `${resolvedCanonical}#itemlist` };
  }

  const graph: Record<string, any>[] = [
    orgEntity,
    personEntity,
    {
      '@type': 'WebSite',
      '@id': SCHEMA_IDS.website,
      url: baseUrl,
      name: siteConfig.brandName,
      publisher: {
        '@id': SCHEMA_IDS.organization,
      },
    },
    webPageEntity,
  ];

  if (pageType === 'CollectionPage' && input.collectionItems && input.collectionItems.length > 0) {
    graph.push({
      '@type': 'ItemList',
      '@id': `${resolvedCanonical}#itemlist`,
      name: 'Ajith Growth Insights',
      itemListElement: input.collectionItems.map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
        url: normalizeUrl(item.url, baseUrl),
      })),
    });
  }

  // LocalBusiness is intentionally opt-in until public address & hours are explicitly approved.
  if (input.includeLocalBusiness && siteConfig.schema.enableLocalBusinessSchema) {
    graph.push({
      '@type': 'LocalBusiness',
      '@id': SCHEMA_IDS.localBusiness,
      name: siteConfig.brandName,
      url: baseUrl,
      email: siteConfig.email,
      telephone: siteConfig.phone,
      address: {
        '@type': 'PostalAddress',
        streetAddress: siteConfig.address.streetAddress,
        addressLocality: siteConfig.address.addressLocality,
        addressRegion: siteConfig.address.addressRegion,
        postalCode: siteConfig.address.postalCode,
        addressCountry: siteConfig.address.addressCountry,
      },
      parentOrganization: {
        '@id': SCHEMA_IDS.organization,
      },
      openingHoursSpecification: [
        {
          '@type': 'OpeningHoursSpecification',
          dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
          opens: '00:00',
          closes: '23:59',
        },
      ],
    });
  }

  if (input.includeServices) {
    siteServices.forEach((service) => {
      const serviceUrl = normalizeUrl(`/services#${service.id}`, baseUrl);
      graph.push({
        '@type': 'Service',
        '@id': serviceUrl,
        name: service.title,
        description: service.shortDesc || service.description,
        serviceType: service.eyebrow || service.title,
        url: serviceUrl,
        provider: {
          '@type': 'Organization',
          '@id': SCHEMA_IDS.organization,
        },
        areaServed: {
          '@type': 'Place',
          name: 'India and International (Remote Consulting)',
        },
        audience: {
          '@type': 'Audience',
          audienceType: 'Residential Construction Companies and selected Premium Bridal & Designer Boutiques',
        },
      });
    });
  }

  if (input.industryServices === 'construction') {
    const constructionServices = [
      {
        id: 'google-ads',
        name: 'Google Ads for Residential Construction',
        description: 'High-intent Google Ads strategy and management helping residential construction companies attract qualified homeowners.',
      },
      {
        id: 'local-seo',
        name: 'Local SEO & Google Business Profile for Builders',
        description: 'Local search visibility, service-area optimization, and Google Business Profile management for custom home builders and contractors.',
      },
      {
        id: 'conversion-tracking',
        name: 'Landing Pages & Conversion Tracking for Construction',
        description: 'Conversion-focused landing pages and closed-loop call, form, and WhatsApp tracking for residential construction leads.',
      },
    ];
    constructionServices.forEach((svc) => {
      graph.push({
        '@type': 'Service',
        '@id': normalizeUrl(`/industries/construction#${svc.id}`, baseUrl),
        name: svc.name,
        description: svc.description,
        serviceType: 'Residential Construction Google Growth Consulting',
        url: normalizeUrl(`/services#${svc.id}`, baseUrl),
        provider: { '@id': SCHEMA_IDS.organization },
        areaServed: {
          '@type': 'Place',
          name: 'India and International (Remote Consulting)',
        },
        audience: {
          '@type': 'Audience',
          audienceType: 'Residential Construction Companies, Custom Home Builders and Residential Contractors',
        },
      });
    });
  } else if (input.industryServices === 'boutiques') {
    const boutiqueServices = [
      {
        id: 'google-ads',
        name: 'Google Ads for Premium Bridal & Designer Boutiques',
        description: 'Search visibility and campaign strategy connecting premium bridal and designer boutiques with high-intent local shoppers.',
      },
      {
        id: 'local-seo',
        name: 'Local Search & Google Business Profile for Boutiques',
        description: 'Google Search and Maps optimization to present collections, appointments, and boutique identity clearly.',
      },
      {
        id: 'landing-pages',
        name: 'Enquiry Journey & Conversion Tracking for Boutiques',
        description: 'Clearer website enquiry paths, WhatsApp/call tracking, and measurable search-to-appointment attribution.',
      },
    ];
    boutiqueServices.forEach((svc) => {
      graph.push({
        '@type': 'Service',
        '@id': normalizeUrl(`/industries/boutiques#${svc.id}`, baseUrl),
        name: svc.name,
        description: svc.description,
        serviceType: 'Premium Bridal & Designer Boutique Google Growth Consulting',
        url: normalizeUrl(`/services#${svc.id}`, baseUrl),
        provider: { '@id': SCHEMA_IDS.organization },
        areaServed: {
          '@type': 'Place',
          name: 'India and International (Remote Consulting)',
        },
        audience: {
          '@type': 'Audience',
          audienceType: 'Selected Premium Bridal, Designer and Couture Boutiques',
        },
      });
    });
  }

  if (input.breadcrumbs && input.breadcrumbs.length > 0) {
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': `${resolvedCanonical}#breadcrumb`,
      itemListElement: input.breadcrumbs.map((crumb, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: crumb.name,
        item: normalizeUrl(crumb.url, baseUrl),
      })),
    });
  }

  if (input.ogType === 'article') {
    const articlePosting: Record<string, any> = {
      '@type': 'BlogPosting',
      '@id': `${resolvedCanonical}#article`,
      url: resolvedCanonical,
      headline: input.title,
      description: input.description,
      datePublished: formatSchemaDateTime(input.publishedTime),
      dateModified: formatSchemaDateTime(input.modifiedTime || input.publishedTime),
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': resolvedCanonical,
      },
      author: {
        '@id': SCHEMA_IDS.person,
      },
      publisher: {
        '@id': SCHEMA_IDS.organization,
      },
    };

    if (resolvedOgImage) {
      articlePosting.image = {
        '@type': 'ImageObject',
        url: resolvedOgImage,
        contentUrl: resolvedOgImage,
        caption: input.imageAlt || input.title,
      };
    }

    if (input.articleSection) {
      articlePosting.articleSection = input.articleSection;
    }

    if (input.keywords && input.keywords.length > 0) {
      articlePosting.keywords = input.keywords.join(', ');
    }

    graph.push(articlePosting);
  }

  if (input.faqs && input.faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${resolvedCanonical}#faq`,
      mainEntity: input.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}
