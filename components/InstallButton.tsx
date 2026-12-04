'use client';

import { useSyncExternalStore } from 'react';
import { Download } from 'lucide-react';
import { canInstall, promptInstall, subscribeInstall } from '@/lib/pwa';

/** Tombol "Pasang aplikasi" — hanya muncul bila browser mengizinkan pemasangan PWA */
export default function InstallButton({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  const available = useSyncExternalStore(subscribeInstall, canInstall, () => false);
  if (!available) return null;
  return (
    <button
      type="button"
      onClick={() => void promptInstall()}
      title="Pasang aplikasi di layar utama"
      aria-label="Pasang aplikasi di layar utama"
      className={`btn btn-secondary ${compact ? 'h-10 w-10 !p-0' : ''} ${className}`}
    >
      <Download size={16} />
      {!compact && <span>Pasang aplikasi</span>}
    </button>
  );
}
