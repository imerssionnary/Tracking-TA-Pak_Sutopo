'use client';

import { useState } from 'react';
import { BookOpenCheck, GraduationCap, LogOut, Palette, ShieldCheck, User } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { SITE } from '@/config/site';
import { useApp } from '@/context/AppContext';
import { displayName } from '@/lib/mappers';
import { initials } from '@/lib/format';
import type { Role } from '@/types';
import AmbientControl from './AmbientControl';
import InstallButton from './InstallButton';
import NotificationBell from './NotificationBell';
import ThemeSettingsModal from './ThemeSettingsModal';

const ROLE_META: Record<Role, { label: string; Icon: LucideIcon }> = {
  coordinator: { label: 'Coordinator', Icon: ShieldCheck },
  lecturer: { label: 'Dosen Pembimbing', Icon: GraduationCap },
  student: { label: 'Mahasiswa', Icon: User },
};

export default function Navbar({ minimal = false }: { minimal?: boolean }) {
  const { me, role, signOut, status } = useApp();
  const [themeOpen, setThemeOpen] = useState(false);
  const ready = status === 'ready';
  const meta = ROLE_META[role];
  const name = displayName(me);

  return (
    <header className="sticky top-0 z-30 border-b bg-surface">
      <div className="safe-x mx-auto flex max-w-7xl items-center gap-3 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-app">
            <BookOpenCheck size={20} />
          </span>
          <div className="min-w-0 leading-tight">
            <h1 className="truncate text-sm font-semibold sm:text-base">{SITE.appName}</h1>
            <p className="truncate text-xs text-muted">{SITE.lecturerFullName}</p>
          </div>
        </div>

        {me && (
          <div className="flex items-center gap-2">
            <div className="hidden min-w-0 text-right leading-tight sm:block">
              <p className="max-w-40 truncate text-sm font-medium">{name}</p>
              <p className="inline-flex items-center gap-1 text-xs text-accent">
                {ready && <meta.Icon size={12} />}
                {ready ? meta.label : 'Menunggu persetujuan'}
              </p>
            </div>
            <span
              title={`${name} · ${meta.label}`}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent"
            >
              {initials(name)}
            </span>

            {ready && !minimal && role === 'coordinator' && (
              <button
                type="button"
                onClick={() => setThemeOpen(true)}
                aria-label="Pengaturan Tampilan"
                title="Pengaturan Tampilan"
                className="btn btn-secondary h-10 w-10 !p-0"
              >
                <Palette size={18} />
              </button>
            )}
            {ready && !minimal && <AmbientControl variant="navbar" />}
            {ready && !minimal && <InstallButton compact />}
            {ready && !minimal && <NotificationBell />}
            <button
              type="button"
              onClick={signOut}
              aria-label="Keluar"
              title="Keluar"
              className="btn btn-secondary h-10 w-10 !p-0"
            >
              <LogOut size={18} />
            </button>
          </div>
        )}
      </div>

      {/* Badge role pada layar kecil (nama disembunyikan di navbar) */}
      {me && ready && (
        <div className="flex items-center gap-2 border-t px-3 py-1.5 text-xs sm:hidden">
          <span className="truncate font-medium">{name}</span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-accent">
            <meta.Icon size={11} /> {meta.label}
          </span>
        </div>
      )}

      {themeOpen && role === 'coordinator' && <ThemeSettingsModal onClose={() => setThemeOpen(false)} />}
    </header>
  );
}
