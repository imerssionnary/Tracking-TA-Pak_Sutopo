'use client';

import { CalendarDays, Clock, GraduationCap, ListChecks, Loader2, TriangleAlert, User, UserCog, Users, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp, type CoordTab } from '@/context/AppContext';
import CalendarView from './calendar/CalendarView';
import MilestoneManager from './MilestoneManager';
import MonitorView from './MonitorView';
import Navbar from './Navbar';
import PublicGate from './PublicGate';
import SetupNotice from './SetupNotice';
import StudentProgress from './StudentProgress';
import UserManager from './UserManager';

const TABS: { id: CoordTab; label: string; Icon: LucideIcon }[] = [
  { id: 'monitor', label: 'Pantau Mahasiswa', Icon: Users },
  { id: 'mine', label: 'Progres TA Saya', Icon: User },
  { id: 'milestones', label: 'Tahapan TA', Icon: ListChecks },
  { id: 'users', label: 'Kelola Pengguna', Icon: UserCog },
];

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-[60dvh] items-center justify-center">{children}</div>;
}

export default function AppShell() {
  const {
    status,
    role,
    userId,
    me,
    coordTab,
    setCoordTab,
    actionError,
    clearActionError,
    signOut,
    section,
    setSection,
    pendingBookingCount,
  } = useApp();

  // Pengunjung tanpa login: welcome screen → etalase publik / login per peran
  if (status === 'signedout') return <PublicGate />;
  // Menunggu pengecekan sesi: jangan tampilkan apa pun selain indikator (hindari kilatan navbar)
  if (status === 'loading') {
    return (
      <div role="status" aria-live="polite" className="flex min-h-dvh flex-col items-center justify-center gap-3">
        <Loader2 className="animate-spin text-accent" />
        <p className="text-sm text-muted">Menyiapkan dashboard…</p>
      </div>
    );
  }

  let body: React.ReactNode;
  if (status === 'unconfigured') {
    body = (
      <Centered>
        <SetupNotice />
      </Centered>
    );
  } else if (status === 'noprofile') {
    body = (
      <Centered>
        <div className="card max-w-md space-y-3 p-5 text-center">
          <TriangleAlert className="mx-auto text-yellow-300" />
          <h2 className="font-semibold">Profil tidak ditemukan</h2>
          <p className="text-sm text-muted">
            Akun ini dibuat sebelum skema database dipasang. Pastikan <code>supabase/schema.sql</code> sudah dijalankan,
            lalu hapus pengguna ini di Supabase (Authentication → Users) dan daftar ulang.
          </p>
          <button type="button" onClick={signOut} className="btn btn-secondary">
            Keluar
          </button>
        </div>
      </Centered>
    );
  } else if (status === 'pending') {
    body = (
      <Centered>
        <div className="card max-w-md space-y-3 p-5 text-center">
          <Clock className="mx-auto text-accent" />
          <h2 className="font-semibold">Menunggu persetujuan Coordinator</h2>
          <p className="text-sm text-muted">
            Akun {me?.email} sudah terdaftar, tetapi belum aktif sehingga belum bisa melihat data bimbingan. Halaman
            ini akan terbuka otomatis begitu Coordinator menyetujui akun Anda.
          </p>
          <button type="button" onClick={signOut} className="btn btn-secondary">
            Keluar
          </button>
        </div>
      </Centered>
    );
  } else if (section === 'kalender') {
    body = <CalendarView />;
  } else if (role === 'student') {
    body = <StudentProgress studentId={userId} />;
  } else if (role === 'lecturer') {
    body = <MonitorView />;
  } else {
    body = (
      <div className="space-y-4">
        <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
          <div role="tablist" className="flex w-max gap-1 rounded-lg border bg-surface p-1">
            {TABS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={coordTab === id}
                onClick={() => setCoordTab(id)}
                className={`flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  coordTab === id ? 'bg-accent text-app' : 'text-muted hover:text-ink'
                }`}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>
        </div>

        {coordTab === 'monitor' && <MonitorView />}
        {coordTab === 'mine' && <StudentProgress studentId={userId} />}
        {coordTab === 'milestones' && <MilestoneManager />}
        {coordTab === 'users' && <UserManager />}
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      <Navbar />
      {actionError && (
        <div role="alert" className="border-b border-red-400/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <span>{actionError}</span>
            <button type="button" onClick={clearActionError} aria-label="Tutup pesan" className="shrink-0">
              <X size={16} />
            </button>
          </div>
        </div>
      )}
      <main className="safe-x mx-auto max-w-7xl py-4">
        {status === 'ready' && (
          <div role="tablist" aria-label="Bagian aplikasi" className="mb-4 flex w-fit gap-1 rounded-lg border bg-surface p-1">
            {(
              [
                { id: 'bimbingan', label: 'Bimbingan', Icon: GraduationCap },
                { id: 'kalender', label: 'Kalender', Icon: CalendarDays },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={section === id}
                onClick={() => setSection(id)}
                className={`relative flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
                  section === id ? 'bg-accent text-app' : 'text-muted hover:text-ink'
                }`}
              >
                <Icon size={15} />
                {label}
                {id === 'kalender' && role !== 'student' && pendingBookingCount > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white">
                    {pendingBookingCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        {body}
      </main>
    </div>
  );
}
