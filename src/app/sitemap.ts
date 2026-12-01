import type { MetadataRoute } from 'next';
import { getSiteUrl, SEO_FEATURE_PAGES } from '@/lib/seo/config';

/**
 * Dynamic XML Sitemap containing ONLY high-value, indexable public pages.
 * Auth pages (/login, /signup) are deliberately excluded because they are
 * marked `noindex` in (auth)/layout.tsx — submitting noindex URLs in a
 * sitemap causes Google Search Console indexing errors.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getSiteUrl();
  const now = new Date();

  const featureEntries: MetadataRoute.Sitemap = SEO_FEATURE_PAGES.map((feature) => ({
    url: `${baseUrl}/features/${feature.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.9,
  }));

  return [
    {
      url: baseUrl,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/pricing`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.95,
    },
    ...featureEntries,
    {
      url: `${baseUrl}/docs`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.75,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
  ];
}
