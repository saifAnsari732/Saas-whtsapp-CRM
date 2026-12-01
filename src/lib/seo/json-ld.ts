import { BRAND_INFO, getSiteUrl, type LandingFaqItem } from './config';

/**
 * Generates valid Schema.org JSON-LD graphs for Google Rich Results,
 * Knowledge Graph entity recognition, and improved search CTR.
 */

export function buildOrganizationSchema() {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${siteUrl}/#organization`,
    name: BRAND_INFO.name,
    legalName: BRAND_INFO.legalName,
    url: siteUrl,
    logo: {
      '@type': 'ImageObject',
      url: `${siteUrl}/techmine-logo.png`,
      width: 512,
      height: 512,
    },
    image: `${siteUrl}/opengraph-image`,
    description: BRAND_INFO.description,
    foundingDate: BRAND_INFO.foundingDate,
    email: BRAND_INFO.email,
    telephone: BRAND_INFO.phone,
    address: {
      '@type': 'PostalAddress',
      ...BRAND_INFO.address,
    },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: BRAND_INFO.phone,
        email: BRAND_INFO.email,
        contactType: 'customer support',
        areaServed: ['IN', 'US', 'GB', 'AE', 'SG'],
        availableLanguage: ['English', 'Hindi'],
      },
      {
        '@type': 'ContactPoint',
        telephone: BRAND_INFO.phone,
        email: BRAND_INFO.email,
        contactType: 'sales',
        areaServed: ['IN', 'Global'],
        availableLanguage: ['English', 'Hindi'],
      },
    ],
  };
}

export function buildWebSiteSchema() {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${siteUrl}/#website`,
    name: BRAND_INFO.name,
    alternateName: ['Techmine', 'Techmine WhatsApp CRM'],
    url: siteUrl,
    description: BRAND_INFO.description,
    publisher: {
      '@id': `${siteUrl}/#organization`,
    },
    inLanguage: 'en-IN',
  };
}

export function buildSoftwareApplicationSchema() {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    '@id': `${siteUrl}/#software`,
    name: BRAND_INFO.name,
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'WhatsApp Business API CRM & AI Automation',
    operatingSystem: 'Web, Android, iOS',
    url: siteUrl,
    image: `${siteUrl}/opengraph-image`,
    description: BRAND_INFO.description,
    publisher: {
      '@id': `${siteUrl}/#organization`,
    },
    featureList: [
      'Official Meta WhatsApp Business Cloud API Integration',
      'WhatsApp Coexistence (QR Scan Dual-Device Sync)',
      '24/7 AI Chatbot & Automated Follow-up Sequences',
      'Bulk WhatsApp Broadcast Campaigns with Live Analytics',
      'Shared Multi-Agent Team Inbox & Lead Pipelines',
      'Developer REST API for WhatsApp OTP & Webhooks',
    ],
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'INR',
      lowPrice: '499',
      highPrice: '2999',
      offerCount: '4',
      offers: [
        {
          '@type': 'Offer',
          name: 'Coexistence (QR Only)',
          price: '499',
          priceCurrency: 'INR',
          url: `${siteUrl}/pricing`,
          availability: 'https://schema.org/InStock',
        },
        {
          '@type': 'Offer',
          name: 'Essential Plan',
          price: '699',
          priceCurrency: 'INR',
          url: `${siteUrl}/pricing`,
          availability: 'https://schema.org/InStock',
        },
        {
          '@type': 'Offer',
          name: 'Growth Plan',
          price: '2499',
          priceCurrency: 'INR',
          url: `${siteUrl}/pricing`,
          availability: 'https://schema.org/InStock',
        },
        {
          '@type': 'Offer',
          name: 'All-In-One Enterprise',
          price: '2999',
          priceCurrency: 'INR',
          url: `${siteUrl}/pricing`,
          availability: 'https://schema.org/InStock',
        },
      ],
    },
  };
}

export function buildFaqSchema(faqs: LandingFaqItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

export function buildBreadcrumbSchema(items: { name: string; path: string }[]) {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.path === '/' ? siteUrl : `${siteUrl}${item.path}`,
    })),
  };
}
