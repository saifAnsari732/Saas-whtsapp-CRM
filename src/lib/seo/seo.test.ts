import { describe, it, expect, afterEach } from 'vitest';
import { getSiteUrl, SEO_FEATURE_PAGES, LANDING_FAQS } from './config';
import {
  buildOrganizationSchema,
  buildWebSiteSchema,
  buildSoftwareApplicationSchema,
  buildFaqSchema,
  buildBreadcrumbSchema,
} from './json-ld';
import sitemap from '@/app/sitemap';
import robots from '@/app/robots';

describe('Technical SEO & Search Ranking Infrastructure', () => {
  const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

  afterEach(() => {
    if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;

    if (originalAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
  });

  it('never leaks crm.example.com or localhost into canonical site URL', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://crm.example.com';
    process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
    expect(getSiteUrl()).toBe('https://www.techmine.online');
  });

  it('respects a valid custom production domain when configured', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://www.techmine.online/';
    expect(getSiteUrl()).toBe('https://www.techmine.online');
  });

  it('sitemap contains all indexable public SEO pages and ZERO noindex auth URLs', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://crm.example.com';
    const entries = sitemap();
    const urls = entries.map((e) => e.url);

    // Must point to production domain, never example.com
    expect(urls.every((u) => u.startsWith('https://www.techmine.online'))).toBe(true);

    // Must exclude noindex auth pages
    expect(urls.some((u) => u.endsWith('/login'))).toBe(false);
    expect(urls.some((u) => u.endsWith('/signup'))).toBe(false);

    // Must include all key public SEO pages
    expect(urls).toContain('https://www.techmine.online');
    expect(urls).toContain('https://www.techmine.online/pricing');
    expect(urls).toContain('https://www.techmine.online/docs');
    expect(urls).toContain('https://www.techmine.online/about');
    expect(urls).toContain('https://www.techmine.online/contact');
    expect(urls).toContain('https://www.techmine.online/privacy');
    expect(urls).toContain('https://www.techmine.online/terms');

    for (const feat of SEO_FEATURE_PAGES) {
      expect(urls).toContain(`https://www.techmine.online/features/${feat.slug}`);
    }
  });

  it('robots.txt allows public SEO routes, disallows private routes, and points to production sitemap', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://crm.example.com';
    const config = robots();
    expect(config.sitemap).toBe('https://www.techmine.online/sitemap.xml');
    expect(config.host).toBe('https://www.techmine.online');

    const rules = Array.isArray(config.rules) ? config.rules[0] : config.rules;
    expect(rules.disallow).toContain('/dashboard/');
    expect(rules.disallow).toContain('/api/');
    expect(rules.disallow).toContain('/login');
    expect(rules.disallow).toContain('/signup');
  });

  it('generates valid Schema.org JSON-LD graphs', () => {
    const org = buildOrganizationSchema();
    const website = buildWebSiteSchema();
    const software = buildSoftwareApplicationSchema();
    const faq = buildFaqSchema(LANDING_FAQS);
    const breadcrumb = buildBreadcrumbSchema([
      { name: 'Home', path: '/' },
      { name: 'Pricing', path: '/pricing' },
    ]);

    expect(org['@type']).toBe('Organization');
    expect(org.url).toBe('https://www.techmine.online');
    expect(website['@type']).toBe('WebSite');
    expect(software['@type']).toBe('SoftwareApplication');
    expect(software.offers.priceCurrency).toBe('INR');
    expect(faq['@type']).toBe('FAQPage');
    expect(faq.mainEntity.length).toBe(LANDING_FAQS.length);
    expect(breadcrumb['@type']).toBe('BreadcrumbList');
    expect(breadcrumb.itemListElement[1].item).toBe('https://www.techmine.online/pricing');
  });

  it('all SEO feature pages have unique slugs and concise meta descriptions (<= 165 chars)', () => {
    const slugs = new Set(SEO_FEATURE_PAGES.map((p) => p.slug));
    expect(slugs.size).toBe(SEO_FEATURE_PAGES.length);

    for (const page of SEO_FEATURE_PAGES) {
      expect(page.metaTitle.length).toBeGreaterThan(20);
      expect(page.metaDescription.length).toBeGreaterThan(100);
      expect(page.metaDescription.length).toBeLessThanOrEqual(165);
    }
  });
});
