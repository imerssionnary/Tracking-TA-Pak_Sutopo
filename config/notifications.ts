import type { LucideIcon } from 'lucide-react';
import {
  Bell,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  CheckCircle2,
  FileUp,
  MessageSquare,
  RotateCcw,
  Star,
} from 'lucide-react';

/**
 * Jenis notifikasi (kolom notifications.kind) — dipakai lonceng notifikasi untuk ikon & warna.
 *
 * `important: true` = jenis yang juga dimasukkan ke OUTBOX di database (tabel notification_outbox) agar kelak
 * bisa dikirim lewat email / WhatsApp / webhook. Daftar jenis penting HARUS sama dengan daftar di fungsi SQL
 * enqueue_notification_outbox() (supabase/schema.sql bagian 7d-5). Lihat NOTIFICATION_HOOKS.md.
 */
export interface NotificationKindMeta {
  label: string;
  icon: LucideIcon;
  /** kelas warna ikon (Tailwind) */
  tone: string;
  important: boolean;
}

export const NOTIFICATION_KINDS: Record<string, NotificationKindMeta> = {
  info: { label: 'Info', icon: Bell, tone: 'text-accent', important: false },
  chat: { label: 'Pesan', icon: MessageSquare, tone: 'text-sky-300', important: false },
  submission: { label: 'Berkas dikumpulkan', icon: FileUp, tone: 'text-yellow-300', important: false },
  grade: { label: 'Nilai', icon: Star, tone: 'text-amber-300', important: false },
  revision: { label: 'Revisi', icon: RotateCcw, tone: 'text-red-300', important: true },
  approved: { label: 'ACC', icon: CheckCircle2, tone: 'text-green-300', important: true },
  schedule: { label: 'Agenda baru', icon: CalendarClock, tone: 'text-blue-300', important: false },
  schedule_change: { label: 'Perubahan jadwal', icon: CalendarClock, tone: 'text-orange-300', important: true },
  booking_request: { label: 'Booking baru', icon: CalendarClock, tone: 'text-blue-300', important: true },
  booking_approved: { label: 'Booking disetujui', icon: CalendarCheck, tone: 'text-green-300', important: true },
  booking_rejected: { label: 'Booking ditolak', icon: CalendarX, tone: 'text-red-300', important: true },
  booking_cancelled: { label: 'Booking dibatalkan', icon: CalendarX, tone: 'text-orange-300', important: true },
};

export const kindMeta = (kind: string | undefined): NotificationKindMeta =>
  NOTIFICATION_KINDS[kind ?? 'info'] ?? NOTIFICATION_KINDS.info;

/**
 * Pengaturan hook pengiriman (disiapkan untuk masa depan). Semua saluran MATI secara default.
 * Pengiriman sebenarnya dilakukan SERVER-SIDE (mis. Supabase Edge Function yang membaca notification_outbox),
 * bukan dari browser, sehingga kunci API/nomor WhatsApp tidak pernah ada di aplikasi klien.
 */
export const NOTIFICATION_HOOKS = {
  email: { enabled: false },
  whatsapp: { enabled: false },
  webhook: { enabled: false },
  /** aturan anti-spam yang diterapkan di database (lihat fungsi SQL enqueue_notification_outbox) */
  antiSpam: {
    dedupeWindow: '1 jam per (pengguna, jenis, entitas)',
    maxPerUserPerHour: 6,
  },
} as const;
