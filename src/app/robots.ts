import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo/config';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/pricing',
          '/features/',
          '/docs',
          '/about',
          '/contact',
          '/privacy',
          '/terms',
        ],
        disallow: [
          '/api/',
          '/dashboard/',
          '/inbox/',
          '/contacts/',
          '/broadcasts/',
          '/automations/',
          '/flows/',
          '/keyword-flows/',
          '/agents/',
          '/pipelines/',
          '/billing/',
          '/developer/',
          '/notifications/',
          '/profile/',
          '/settings/',
          '/admin/',
          '/join/',
          '/login',
          '/signup',
          '/forgot-password',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
