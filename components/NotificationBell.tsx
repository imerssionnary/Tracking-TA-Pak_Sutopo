'use client';

import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { kindMeta } from '@/config/notifications';
import { useApp } from '@/context/AppContext';
import { formatDateTime } from '@/lib/format';

export default function NotificationBell() {
  const { notifications, unreadCount, markNotificationRead, markAllRead, openThread, openCalendarEvent } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifikasi, ${unreadCount} belum dibaca`}
        aria-expanded={open}
        className="btn btn-secondary relative h-10 w-10 !p-0"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-2 top-[4.25rem] z-50 max-h-[70dvh] overflow-hidden rounded-xl border bg-surface shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Notifikasi</h2>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unreadCount === 0}
              className="inline-flex items-center gap-1 text-xs text-accent disabled:text-muted"
            >
              <CheckCheck size={14} /> Tandai semua dibaca
            </button>
          </div>
          <ul className="max-h-[calc(70dvh-3rem)] divide-y overflow-y-auto">
            {notifications.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-muted">Belum ada notifikasi.</li>
            )}
            {notifications.map((n) => {
              const meta = kindMeta(n.kind);
              const Icon = meta.icon;
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      markNotificationRead(n.id);
                      // Notifikasi kalender/booking → buka kalender; selain itu → buka thread bimbingan
                      if (n.eventId) openCalendarEvent(n.eventId);
                      else openThread(n.studentId, n.milestoneId);
                      setOpen(false);
                    }}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-surface2 ${
                      n.read ? '' : 'bg-accent-soft'
                    }`}
                  >
                    <span className="relative mt-0.5 shrink-0">
                      <Icon size={18} className={meta.tone} aria-hidden />
                      {!n.read && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-accent" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm">{n.text}</span>
                      <span className="block text-xs text-muted">
                        {meta.label} · {formatDateTime(n.createdAt)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
