import type { MetadataRoute } from 'next';
import { BRAND_INFO } from '@/lib/seo/config';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRAND_INFO.name} — WhatsApp Business API & AI CRM`,
    short_name: BRAND_INFO.name,
    description: BRAND_INFO.description,
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#00A884',
    lang: 'en-IN',
    categories: ['business', 'productivity', 'communication'],
    icons: [
      {
        src: '/icon.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
