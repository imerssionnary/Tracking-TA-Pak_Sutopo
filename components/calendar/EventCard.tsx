'use client';

import { CalendarPlus, Check, Trash2, X } from 'lucide-react';
import { CATEGORY_META, googleCalendarUrl, rangeLabel } from '@/lib/calendar';
import type { CalendarEventRow, DbCalendarStatus } from '@/types/database';

const STATUS_BADGE: Record<DbCalendarStatus, { label: string; cls: string }> = {
  pending: { label: 'Menunggu', cls: 'border-yellow-400/30 bg-yellow-400/15 text-yellow-300' },
  approved: { label: 'Disetujui', cls: 'border-green-400/30 bg-green-500/15 text-green-300' },
  rejected: { label: 'Ditolak', cls: 'border-red-400/30 bg-red-500/15 text-red-300' },
};

/** Kartu satu agenda: warna kategori, status booking, ekspor Google Calendar, dan aksi */
export default function EventCard({
  event,
  ownerName,
  canRespond,
  canDelete,
  highlighted,
  showDate,
  onRespond,
  onDelete,
}: {
  event: CalendarEventRow;
  /** nama mahasiswa pemilik agenda (ditampilkan untuk dosen/coordinator) */
  ownerName?: string;
  canRespond: boolean;
  canDelete: boolean;
  highlighted?: boolean;
  showDate?: string;
  onRespond: (status: 'approved' | 'rejected') => void;
  onDelete: () => void;
}) {
  const meta = CATEGORY_META[event.category];
  const isBooking = event.category === 'jadwal_bimbingan';
  const status = isBooking ? STATUS_BADGE[event.status] : null;
  const exportable = event.status === 'approved';

  return (
    <li
      id={`event-${event.id}`}
      className={`flex gap-3 rounded-xl border bg-surface p-3 transition ${
        highlighted ? 'ring-2 ring-[var(--accent)]' : ''
      } ${event.status === 'rejected' ? 'opacity-70' : ''}`}
    >
      <span className={`mt-0.5 w-1.5 shrink-0 self-stretch rounded-full ${meta.bar}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.chip}`}>
            {meta.label}
          </span>
          {status && (
            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${status.cls}`}>
              {status.label}
            </span>
          )}
        </div>
        <h3 className="mt-1 break-words text-sm font-semibold">{event.title}</h3>
        <p className="text-xs text-muted">
          {showDate ? `${showDate} · ` : ''}
          {rangeLabel(event)} WIB{ownerName ? ` · ${ownerName}` : event.student_id === null ? ' · Agenda umum' : ''}
        </p>
        {event.description && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink/90">{event.description}</p>}
        {event.response_note && (
          <p className="mt-1 text-xs text-muted">
            Catatan dosen: <span className="text-ink/90">{event.response_note}</span>
          </p>
        )}

        <div className="mt-2 flex flex-wrap gap-2">
          {canRespond && event.status === 'pending' && (
            <>
              <button type="button" onClick={() => onRespond('approved')} className="btn btn-success !px-3 !py-1.5 text-xs">
                <Check size={14} /> Setujui
              </button>
              <button type="button" onClick={() => onRespond('rejected')} className="btn btn-danger !px-3 !py-1.5 text-xs">
                <X size={14} /> Tolak
              </button>
            </>
          )}
          {exportable && (
            <a
              href={googleCalendarUrl(event)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary !px-3 !py-1.5 text-xs"
            >
              <CalendarPlus size={14} /> Tambah ke Google Calendar
            </a>
          )}
          {canDelete && (
            <button type="button" onClick={onDelete} className="btn btn-secondary !px-3 !py-1.5 text-xs" aria-label={`Hapus ${event.title}`}>
              <Trash2 size={14} /> {isBooking && event.status === 'pending' ? 'Batalkan' : 'Hapus'}
            </button>
          )}
        </div>
      </div>
    </li>
  );
}
