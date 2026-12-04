'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight, Plus, TriangleAlert } from 'lucide-react';
import { SITE } from '@/config/site';
import { useApp } from '@/context/AppContext';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  addMonths,
  dateKey,
  longDateLabel,
  monthGrid,
  monthLabel,
  timeLabel,
  todayKey,
} from '@/lib/calendar';
import type { CalendarEventRow } from '@/types/database';
import EventCard from './EventCard';
import EventFormModal, { type EventFormMode } from './EventFormModal';

const DAY_NAMES = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export default function CalendarView() {
  const {
    role,
    userId,
    students,
    events,
    calendarReady,
    focusEventId,
    clearFocusEvent,
    respondBooking,
    removeEvent,
  } = useApp();
  const isStaff = role !== 'student';

  const today = todayKey();
  const [cursor, setCursor] = useState(() => ({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 }));
  const [selected, setSelected] = useState(today);
  const [form, setForm] = useState<EventFormMode | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);

  const nameOf = (id: string | null) => (id ? (students.find((s) => s.id === id)?.name ?? 'Mahasiswa') : undefined);

  // Buka agenda dari notifikasi: pindah ke bulan & hari agenda, lalu sorot
  useEffect(() => {
    if (!focusEventId) return;
    const ev = events.find((e) => e.id === focusEventId);
    if (!ev) return;
    const key = dateKey(ev.start_at);
    setCursor({ year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) - 1 });
    setSelected(key);
    setHighlight(ev.id);
    clearFocusEvent();
    // Tanpa cleanup: clearFocusEvent() memicu render ulang dan efek ini akan dibersihkan sebelum timer berjalan
    setTimeout(() => document.getElementById(`event-${ev.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150);
    setTimeout(() => setHighlight(null), 4000);
  }, [focusEventId, events, clearFocusEvent]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEventRow[]>();
    events.forEach((e) => {
      if (e.status === 'rejected') return; // ditolak tidak ditandai di grid
      const k = dateKey(e.start_at);
      map.set(k, [...(map.get(k) ?? []), e]);
    });
    return map;
  }, [events]);

  const dayEvents = useMemo(
    () =>
      events
        .filter((e) => dateKey(e.start_at) === selected)
        .sort((a, b) => a.start_at.localeCompare(b.start_at)),
    [events, selected],
  );

  const pending = useMemo(
    () =>
      events
        .filter((e) => e.category === 'jadwal_bimbingan' && e.status === 'pending')
        .sort((a, b) => a.start_at.localeCompare(b.start_at)),
    [events],
  );
  const myPending = pending.filter((e) => e.student_id === userId);
  const queue = pending.filter((e) => e.student_id !== userId); // booking milik orang lain yang perlu ditanggapi

  const upcoming = useMemo(
    () =>
      events
        .filter((e) => e.status !== 'rejected' && new Date(e.end_at ?? e.start_at).getTime() >= Date.now())
        .sort((a, b) => a.start_at.localeCompare(b.start_at))
        .slice(0, 5),
    [events],
  );

  const grid = monthGrid(cursor.year, cursor.month);

  const respond = async (e: CalendarEventRow, status: 'approved' | 'rejected') => {
    let note = '';
    if (status === 'rejected') {
      const input = window.prompt('Alasan penolakan (opsional, akan dilihat mahasiswa):');
      if (input === null) return; // batal
      note = input;
    }
    await respondBooking(e.id, status, note);
  };

  const remove = async (e: CalendarEventRow) => {
    const verb = e.category === 'jadwal_bimbingan' ? 'Batalkan' : 'Hapus';
    if (window.confirm(`${verb} agenda "${e.title}"?`)) await removeEvent(e.id);
  };

  const canDelete = (e: CalendarEventRow) => isStaff || e.student_id === userId;
  const canRespond = (e: CalendarEventRow) => isStaff && e.student_id !== userId;

  if (!calendarReady) {
    return (
      <div className="card mx-auto flex max-w-xl items-start gap-3 p-5">
        <TriangleAlert className="mt-0.5 shrink-0 text-yellow-300" />
        <div className="text-sm">
          <h2 className="font-semibold">Kalender belum aktif di database</h2>
          <p className="mt-1 text-muted">
            Jalankan <code className="rounded bg-surface2 px-1">supabase/patch-tahap3.sql</code> di Supabase SQL Editor,
            lalu muat ulang halaman ini.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Kalender Akademik &amp; Bimbingan</h2>
          <p className="text-sm text-muted">Dosen pembimbing: {SITE.lecturerFullName}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {role === 'student' || role === 'coordinator' ? (
            <button type="button" onClick={() => setForm('booking')} className="btn btn-primary">
              <CalendarClock size={16} /> Ajukan Bimbingan
            </button>
          ) : null}
          <button type="button" onClick={() => setForm('event')} className={`btn ${role === 'lecturer' ? 'btn-primary' : 'btn-secondary'}`}>
            <Plus size={16} /> {isStaff ? 'Tambah Agenda' : 'Agenda Pribadi'}
          </button>
        </div>
      </div>

      {/* Legenda warna kategori */}
      <ul className="flex flex-wrap gap-2 text-xs" aria-label="Keterangan warna">
        {CATEGORY_ORDER.map((c) => (
          <li key={c} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${CATEGORY_META[c].chip}`}>
            <span className={`h-2.5 w-2.5 rounded-full ${CATEGORY_META[c].dot}`} />
            {CATEGORY_META[c].colorName} · {CATEGORY_META[c].label}
          </li>
        ))}
      </ul>

      {/* Antrean booking (dosen / coordinator) */}
      {isStaff && queue.length > 0 && (
        <section className="card border-yellow-400/40 p-4" aria-label="Booking menunggu persetujuan">
          <h3 className="mb-3 text-sm font-semibold">Booking menunggu persetujuan ({queue.length})</h3>
          <ul className="space-y-2">
            {queue.map((e) => (
              <EventCard
                key={e.id}
                event={e}
                ownerName={nameOf(e.student_id)}
                showDate={longDateLabel(dateKey(e.start_at))}
                canRespond
                canDelete={false}
                highlighted={highlight === e.id}
                onRespond={(s) => respond(e, s)}
                onDelete={() => remove(e)}
              />
            ))}
          </ul>
        </section>
      )}

      {/* Pengajuan milik sendiri yang masih menunggu */}
      {myPending.length > 0 && (
        <p className="rounded-lg border border-yellow-400/30 bg-yellow-400/10 px-3 py-2 text-sm text-yellow-200">
          {myPending.length} pengajuan bimbingan Anda menunggu persetujuan dosen pembimbing.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* Grid bulan */}
        <section className="card p-3 sm:p-4" aria-label="Kalender bulanan">
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Bulan sebelumnya"
              onClick={() => setCursor((c) => addMonths(c.year, c.month, -1))}
              className="btn btn-secondary h-9 w-9 !p-0"
            >
              <ChevronLeft size={16} />
            </button>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold capitalize">{monthLabel(cursor.year, cursor.month)}</h3>
              <button
                type="button"
                onClick={() => {
                  setCursor({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 });
                  setSelected(today);
                }}
                className="rounded-full border px-2.5 py-0.5 text-xs text-muted hover:text-ink"
              >
                Hari ini
              </button>
            </div>
            <button
              type="button"
              aria-label="Bulan berikutnya"
              onClick={() => setCursor((c) => addMonths(c.year, c.month, 1))}
              className="btn btn-secondary h-9 w-9 !p-0"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted">
            {DAY_NAMES.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {grid.map((cell) => {
              const list = byDay.get(cell.key) ?? [];
              const cats = CATEGORY_ORDER.filter((c) => list.some((e) => e.category === c));
              const isSel = cell.key === selected;
              const isToday = cell.key === today;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setSelected(cell.key)}
                  aria-label={`${longDateLabel(cell.key)}, ${list.length} agenda`}
                  aria-pressed={isSel}
                  className={`flex aspect-square min-h-11 flex-col items-center justify-start gap-1 rounded-lg border p-1 text-sm transition sm:min-h-14 ${
                    isSel ? 'border-[var(--accent)] bg-accent-soft' : 'border-transparent hover:bg-surface2'
                  } ${cell.inMonth ? '' : 'opacity-40'}`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                      isToday ? 'bg-accent font-bold text-app' : ''
                    }`}
                  >
                    {cell.day}
                  </span>
                  <span className="flex gap-0.5">
                    {cats.map((c) => {
                      const hasPending = list.some((e) => e.category === c && e.status === 'pending');
                      return (
                        <span
                          key={c}
                          className={`h-1.5 w-1.5 rounded-full ${hasPending ? 'border border-current bg-transparent' : CATEGORY_META[c].dot} ${
                            hasPending ? CATEGORY_META[c].chip.split(' ').pop() : ''
                          }`}
                        />
                      );
                    })}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-muted">Titik berongga = booking menunggu persetujuan. Waktu dalam WIB.</p>
        </section>

        {/* Agenda hari terpilih + mendatang */}
        <div className="space-y-4">
          <section aria-label="Agenda hari terpilih" className="card p-3 sm:p-4">
            <h3 className="mb-3 text-sm font-semibold capitalize">{longDateLabel(selected)}</h3>
            {dayEvents.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">Tidak ada agenda pada hari ini.</p>
            ) : (
              <ul className="space-y-2">
                {dayEvents.map((e) => (
                  <EventCard
                    key={e.id}
                    event={e}
                    ownerName={isStaff ? nameOf(e.student_id) : undefined}
                    canRespond={canRespond(e)}
                    canDelete={canDelete(e)}
                    highlighted={highlight === e.id}
                    onRespond={(s) => respond(e, s)}
                    onDelete={() => remove(e)}
                  />
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Agenda mendatang" className="card p-3 sm:p-4">
            <h3 className="mb-3 text-sm font-semibold">Mendatang</h3>
            {upcoming.length === 0 ? (
              <p className="text-sm text-muted">Belum ada agenda mendatang.</p>
            ) : (
              <ul className="space-y-1.5">
                {upcoming.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => {
                        const k = dateKey(e.start_at);
                        setSelected(k);
                        setCursor({ year: Number(k.slice(0, 4)), month: Number(k.slice(5, 7)) - 1 });
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition hover:bg-surface2"
                    >
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${CATEGORY_META[e.category].dot}`} />
                      <span className="min-w-0 flex-1 truncate">{e.title}</span>
                      <span className="shrink-0 text-xs text-muted">
                        {dateKey(e.start_at).slice(8)}/{dateKey(e.start_at).slice(5, 7)} · {timeLabel(e.start_at)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {form && <EventFormModal mode={form} defaultDate={selected} onClose={() => setForm(null)} />}
    </div>
  );
}
