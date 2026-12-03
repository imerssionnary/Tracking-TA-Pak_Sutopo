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
  is_read: boolean;
  created_at: string;
}

export interface SettingsRow {
  id: number;
  theme_name: string;
  bg_color: string;
  surface_color: string;
  border_color: string;
  text_color: string;
  accent_color: string;
  updated_at: string;
}
