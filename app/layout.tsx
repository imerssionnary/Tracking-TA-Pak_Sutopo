import type { Metadata, Viewport } from 'next';
import { Great_Vibes, Inter, Lora } from 'next/font/google';
import type { ReactNode } from 'react';
import { SITE } from '@/config/site';
import AmbientBoot from '@/components/AmbientBoot';
import PwaRegister from '@/components/PwaRegister';
import { AppProvider } from '@/context/AppContext';
import './globals.css';

// Font kaligrafi untuk kata "Welcome", dan sans-serif bersih untuk teks lainnya
const script = Great_Vibes({ subsets: ['latin'], weight: '400', variable: '--font-script', display: 'swap' });
const sans = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
// Serif reflektif untuk kalimat motivasi di layar sambutan
const quote = Lora({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-quote', display: 'swap' });

export const metadata: Metadata = {
  title: SITE.metaTitle,
  description: SITE.metaDescription,
  applicationName: SITE.appName,
  // iOS: tampil sebagai aplikasi mandiri saat ditambahkan ke Layar Utama
  appleWebApp: { capable: true, title: 'Bimbingan TA', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0F172A',
  viewportFit: 'cover', // isi seluruh layar HP; jarak aman diatur lewat env(safe-area-inset-*)
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={`${script.variable} ${sans.variable} ${quote.variable}`}>
      <body className="font-sans">
        <AppProvider>{children}</AppProvider>
        <PwaRegister />
        <AmbientBoot />
      </body>
    </html>
  );
}
