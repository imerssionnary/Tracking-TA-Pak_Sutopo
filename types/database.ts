/** Bentuk baris tabel Supabase (snake_case persis seperti di database) */

export type DbRole = 'coordinator' | 'lecturer' | 'student';
export type DbStatus = 'not_started' | 'pending_review' | 'revision' | 'approved';

export interface ProfileRow {
  id: string;
  full_name: string | null;
  nim_or_nip: string | null;
  email: string | null;
  role: DbRole;
  thesis_title: string | null;
  thesis_summary: string | null;
  avatar_url: string | null;
  approved: boolean;
  created_at: string;
}

/** Baris hasil fungsi get_public_showcase() — satu-satunya data yang boleh dilihat Guest */
export interface PublicStudentRow {
  id: string;
  full_name: string;
  nim_or_nip: string | null;
  role: DbRole;
  thesis_title: string | null;
  thesis_summary: string | null;
  total_milestones: number;
  approved_milestones: number;
  current_stage: string | null;
}

export interface WhitelistRow {
  email: string;
  role: DbRole;
  full_name: string | null;
  nim_or_nip: string | null;
  created_at: string;
}

export interface MilestoneRow {
  id: string;
  student_id: string;
  title: string;
  order_index: number;
  status: DbStatus;
  score: number | null;
  drive_link: string | null;
  updated_at: string;
}

export interface MessageRow {
  id: string;
  milestone_id: string;
  sender_id: string | null;
  content: string;
  attachment_url: string | null;
  kind: 'chat' | 'system';
  created_at: string;
}

export interface NotificationRow {
  id: string;
  user_id: string;
  title: string;
  message: string;
  milestone_id: string | null;
  /** jenis notifikasi (lihat config/notifications.ts); baris lama tanpa kolom ini dianggap 'info' */
  kind?: string;
  /** tautan ke agenda kalender (bila notifikasi berasal dari kalender) */
  event_id?: string | null;
  is_read: boolean;
  created_at: string;
}

export type DbCalendarCategory = 'deadline_ta' | 'jadwal_bimbingan' | 'tugas_kuliah';
export type DbCalendarStatus = 'pending' | 'approved' | 'rejected';

export interface CalendarEventRow {
  id: string;
  title: string;
  description: string | null;
  category: DbCalendarCategory;
  start_at: string;
  end_at: string | null;
  /** null = agenda umum untuk semua pengguna aktif */
  student_id: string | null;
  created_by: string | null;
  status: DbCalendarStatus;
  response_note: string | null;
  created_at: string;
  updated_at: string;
}

/** Hasil fungsi get_public_agenda() — satu-satunya data kalender yang boleh dilihat Guest */
export interface PublicAgendaRow {
  title: string;
  category: DbCalendarCategory;
  start_at: string;
  end_at: string | null;
}

export interface SettingsRow {
  id: number;
  theme_name: string;
  bg_color: string;
  surface_color: string;
  border_color: string;
  text_color: string;
  accent_color: string;
  /** pendaftaran mandiri langsung aktif? (kolom baru; undefined bila SQL pengetatan belum dijalankan) */
  open_registration?: boolean;
  updated_at: string;
}
