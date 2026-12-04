'use client';

import { useEffect } from 'react';
import { initPwaInstall } from '@/lib/pwa';

/** Mendaftarkan service worker (hanya di produksi) dan menangkap event pemasangan aplikasi */
export default function PwaRegister() {
  useEffect(() => {
    initPwaInstall();
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      /* gagal mendaftar: aplikasi tetap berjalan normal tanpa PWA offline */
    });
  }, []);
  return null;
}
