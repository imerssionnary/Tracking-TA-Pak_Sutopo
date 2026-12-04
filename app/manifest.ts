import type { MetadataRoute } from 'next';
import { SITE } from '@/config/site';

/** Web App Manifest (PWA): ikon, nama, dan mode standalone agar mudah di-install ke layar utama HP / desktop */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: SITE.appName,
    short_name: 'Bimbingan TA',
    description: SITE.metaDescription,
    lang: 'id',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0F172A',
    theme_color: '#0F172A',
    categories: ['education', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
