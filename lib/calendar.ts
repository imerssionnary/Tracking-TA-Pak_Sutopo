import { SITE } from '@/config/site';
import type { CalendarEventRow, DbCalendarCategory } from '@/types/database';

/** Semua waktu ditampilkan & diinput dalam WIB (Asia/Jakarta) agar konsisten di semua perangkat */
export const TZ = 'Asia/Jakarta';

export const CATEGORY_META: Record<
  DbCalendarCategory,
  { label: string; colorName: string; dot: string; bar: string; chip: string }
> = {
  deadline_ta: {
    label: 'Deadline TA',
    colorName: 'Merah',
    dot: 'bg-red-500',
    bar: 'bg-red-500',
    chip: 'border-red-400/40 bg-red-500/15 text-red-300',
  },
  jadwal_bimbingan: {
    label: 'Jadwal Bimbingan',
    colorName: 'Biru',
    dot: 'bg-blue-500',
    bar: 'bg-blue-500',
    chip: 'border-blue-400/40 bg-blue-500/15 text-blue-300',
  },
  tugas_kuliah: {
    label: 'Tugas Kuliah',
    colorName: 'Kuning',
    dot: 'bg-yellow-400',
    bar: 'bg-yellow-400',
    chip: 'border-yellow-400/40 bg-yellow-400/15 text-yellow-200',
  },
};

export const CATEGORY_ORDER: DbCalendarCategory[] = ['deadline_ta', 'jadwal_bimbingan', 'tugas_kuliah'];

const keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('id-ID', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const longFmt = new Intl.DateTimeFormat('id-ID', {
  timeZone: TZ,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const monthFmt = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', month: 'long', year: 'numeric' });

/** 'YYYY-MM-DD' pada zona WIB */
export const dateKey = (iso: string | Date): string => keyFmt.format(typeof iso === 'string' ? new Date(iso) : iso);
export const todayKey = (): string => dateKey(new Date());

export const timeLabel = (iso: string): string => timeFmt.format(new Date(iso)).replace(':', '.');

export const longDateLabel = (key: string): string => longFmt.format(new Date(`${key}T12:00:00+07:00`));

export const monthLabel = (year: number, month: number): string =>
  monthFmt.format(new Date(Date.UTC(year, month, 1)));

export function rangeLabel(e: Pick<CalendarEventRow, 'start_at' | 'end_at'>): string {
  const s = timeLabel(e.start_at);
  return e.end_at ? `${s} – ${timeLabel(e.end_at)}` : s;
}

/** Gabungkan tanggal (YYYY-MM-DD) + jam (HH:mm) input pengguna → ISO dengan offset WIB */
export const toIso = (date: string, time: string): string => `${date}T${time}:00+07:00`;

/** Grid bulan 6 baris × 7 kolom, minggu dimulai Senin */
export function monthGrid(year: number, month: number): { key: string; day: number; inMonth: boolean }[] {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const start = Date.UTC(year, month, 1 - offset);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start + i * 86_400_000);
    return { key: d.toISOString().slice(0, 10), day: d.getUTCDate(), inMonth: d.getUTCMonth() === month };
  });
}

export const addMonths = (year: number, month: number, delta: number) => {
  const d = new Date(Date.UTC(year, month + delta, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
};

const gcal = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/**
 * Tautan "Tambah ke Google Calendar" memakai URL template standar (tanpa API / OAuth).
 * Deadline tanpa jam selesai dibuat berdurasi 30 menit.
 */
export function googleCalendarUrl(e: Pick<CalendarEventRow, 'title' | 'description' | 'category' | 'start_at' | 'end_at'>): string {
  const start = new Date(e.start_at);
  const end = e.end_at ? new Date(e.end_at) : new Date(start.getTime() + (e.category === 'deadline_ta' ? 30 : 60) * 60_000);
  const details = [e.description?.trim(), `Kategori: ${CATEGORY_META[e.category].label}`, `Dibuat dari ${SITE.appName} — ${SITE.lecturerFullName}`]
    .filter(Boolean)
    .join('\n\n');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `[${CATEGORY_META[e.category].label}] ${e.title}`,
    dates: `${gcal(e.start_at)}/${gcal(end.toISOString())}`,
    details,
    ctz: TZ,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
