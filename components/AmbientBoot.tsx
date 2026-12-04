'use client';

import { useEffect } from 'react';
import { initAmbient } from '@/lib/ambient';

/** Memuat preferensi suara ambient. TIDAK membunyikan apa pun — suara baru mulai setelah interaksi pengguna. */
export default function AmbientBoot() {
  useEffect(() => {
    initAmbient();
  }, []);
  return null;
}
