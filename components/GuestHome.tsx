'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpenCheck, Loader2, LogIn, Lock, X } from 'lucide-react';
import { SITE } from '@/config/site';
import { getBrowserClient } from '@/lib/supabase/client';
import IndustryStrip from './IndustryStrip';
import { initials } from '@/lib/format';
import { CATEGORY_META, dateKey, longDateLabel, timeLabel } from '@/lib/calendar';
import type { PublicAgendaRow, PublicStudentRow } from '@/types/database';

function progressOf(s: PublicStudentRow) {
  const percent = s.total_milestones ? Math.round((s.approved_milestones / s.total_milestones) * 100) : 0;
  let label: string;
  if (s.total_milestones === 0) label = 'Belum ada tahapan';
  else if (s.approved_milestones === s.total_milestones) label = 'Seluruh tahapan selesai';
  else if (s.current_stage) label = `Sedang mengerjakan ${s.current_stage}`;
  else label = 'Belum dimulai';
  return { percent, label };
}

function StudentModal({ student, onClose }: { student: PublicStudentRow; onClose: () => void }) {
  const { percent, label } = progressOf(student);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Ringkasan TA ${student.full_name}`}
    >
      <div className="glass-strong animate-slide-up max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl p-5 shadow-2xl sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent">
              {initials(student.full_name)}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold">{student.full_name}</h2>
              <p className="text-sm text-muted">NIM {student.nim_or_nip || '-'}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="btn btn-secondary h-9 w-9 shrink-0 !p-0">
            <X size={16} />
          </button>
        </div>

        <h3 className="text-xs font-medium uppercase tracking-wide text-muted">Judul Tugas Akhir</h3>
        <p className="mb-4 mt-1 font-medium">{student.thesis_title || 'Judul belum diisi'}</p>

        <h3 className="text-xs font-medium uppercase tracking-wide text-muted">Ringkasan Topik</h3>
        <p className="mb-4 mt-1 whitespace-pre-wrap text-sm">
          {student.thesis_summary || 'Review singkat topik TA belum diisi.'}
        </p>

        <div className="mb-5">
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>{label}</span>
            <span>{percent}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface2">
            <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
          </div>
        </div>

        <div className="rounded-xl border bg-app p-4">
          <p className="mb-3 flex items-start gap-2 text-sm text-muted">
            <Lock size={16} className="mt-0.5 shrink-0" />
            Isi bab, berkas, nilai, catatan revisi, dan ruang diskusi bimbingan hanya dapat dilihat oleh pengguna yang
            berhak setelah login.
          </p>
          <Link href="/login" className="btn btn-primary w-full">
            <LogIn size={16} /> Masuk sebagai Mahasiswa / Dosen untuk melihat detail bimbingan
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Etalase publik (Guest): hanya data ringkas dari fungsi get_public_showcase() */
export default function GuestHome({ onBack }: { onBack?: () => void }) {
  const [students, setStudents] = useState<PublicStudentRow[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<PublicStudentRow | null>(null);
  const [agenda, setAgenda] = useState<PublicAgendaRow[]>([]);

  // Tenggat TA umum (tanpa data pribadi) — gagal dengan tenang bila SQL Tahap 3 belum dijalankan
  useEffect(() => {
    const sb = getBrowserClient();
    if (!sb) return;
    let active = true;
    sb.rpc('get_public_agenda').then(({ data, error: err }) => {
      if (active && !err) setAgenda((data as PublicAgendaRow[]) ?? []);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const sb = getBrowserClient();
    if (!sb) return;
    let active = true;
    sb.rpc('get_public_showcase').then(({ data, error: err }) => {
      if (!active) return;
      if (err) {
        setError('Etalase belum dapat dimuat. Pastikan SQL etalase publik sudah dijalankan di Supabase.');
        setStudents([]);
      } else {
        setStudents((data as PublicStudentRow[]) ?? []);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="relative z-10 min-h-dvh pb-40 sm:pb-28">
      <header className="glass sticky top-0 z-30 rounded-none border-x-0 border-t-0">
        <div className="safe-x mx-auto flex max-w-7xl items-center gap-3 py-3">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali ke halaman sambutan"
              title="Kembali ke halaman sambutan"
              className="btn btn-secondary h-10 w-10 shrink-0 !p-0"
            >
              <ArrowLeft size={18} />
            </button>
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-app">
              <BookOpenCheck size={22} />
            </span>
          )}
          <h1 className="min-w-0 flex-1 text-sm font-semibold leading-snug sm:text-lg">
            {SITE.showcaseTitle} — {SITE.lecturerFullName}
          </h1>
          <Link href="/login" className="btn btn-primary shrink-0">
            <LogIn size={16} /> <span className="hidden sm:inline">Masuk / Daftar</span>
            <span className="sm:hidden">Masuk</span>
          </Link>
        </div>
      </header>

      <main className="safe-x mx-auto max-w-7xl py-6">
        <p className="mb-5 max-w-3xl text-sm text-ink/85" style={{ textShadow: '0 1px 8px rgba(0,0,0,0.65)' }}>
          Ringkasan topik dan progres umum Tugas Akhir mahasiswa bimbingan. Klik kartu untuk melihat ringkasan; detail
          bimbingan hanya tersedia setelah login.
        </p>

        {agenda.length > 0 && (
          <section aria-label="Tenggat Tugas Akhir" className="glass mb-5 max-w-3xl rounded-xl p-3 sm:p-4">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <span className={`h-2.5 w-2.5 rounded-full ${CATEGORY_META.deadline_ta.dot}`} />
              Tenggat Tugas Akhir mendatang
            </h2>
            <ul className="space-y-1 text-sm">
              {agenda.map((a) => (
                <li key={`${a.title}-${a.start_at}`} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="min-w-0 break-words">{a.title}</span>
                  <span className="shrink-0 text-xs text-ink/80">
                    {longDateLabel(dateKey(a.start_at))} · {timeLabel(a.start_at)} WIB
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {students === null && (
          <div className="flex justify-center py-16">
            <Loader2 className="animate-spin text-accent" />
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-lg border border-yellow-400/30 bg-yellow-400/10 px-4 py-3 text-sm text-yellow-200">
            {error}
          </p>
        )}

        {students && students.length === 0 && !error && (
          <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted">
            Belum ada mahasiswa yang terdaftar.
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {students?.map((s) => {
            const { percent, label } = progressOf(s);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelected(s)}
                className="glass flex flex-col rounded-xl p-4 text-left transition hover:-translate-y-0.5 hover:border-[var(--accent)]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent">
                    {initials(s.full_name)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{s.full_name}</span>
                    <span className="block text-xs text-muted">NIM {s.nim_or_nip || '-'}</span>
                  </span>
                </div>

                <h2 className="mt-3 line-clamp-2 text-sm font-semibold">{s.thesis_title || 'Judul TA belum diisi'}</h2>
                <p className="mt-1 line-clamp-3 flex-1 text-sm text-muted">
                  {s.thesis_summary || 'Review singkat topik TA belum diisi.'}
                </p>

                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-xs text-muted">
                    <span className="truncate">{label}</span>
                    <span className="ml-2 shrink-0">{percent}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface2">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <IndustryStrip className="mt-10" />
      </main>

      {selected && <StudentModal student={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
