import type { DbStatus, MessageRow, MilestoneRow, NotificationRow, ProfileRow, SettingsRow } from '@/types/database';
import type {
  AppNotification,
  Message,
  MilestoneStatus,
  MilestoneView,
  Student,
  ThemeColors,
} from '@/types';

const STATUS_FROM_DB: Record<DbStatus, MilestoneStatus> = {
  not_started: 'belum',
  pending_review: 'menunggu',
  revision: 'revisi',
  approved: 'acc',
};

export const statusFromDb = (s: DbStatus): MilestoneStatus => STATUS_FROM_DB[s] ?? 'belum';

export const displayName = (p: Pick<ProfileRow, 'full_name' | 'email'> | undefined | null): string =>
  p?.full_name?.trim() || p?.email || 'Tanpa nama';

export const toStudent = (p: ProfileRow): Student => ({
  id: p.id,
  name: displayName(p),
  nim: p.nim_or_nip?.trim() || '-',
  topic: p.thesis_title?.trim() || 'Judul TA belum diisi',
  summary: p.thesis_summary?.trim() || '',
  isCoordinator: p.role === 'coordinator',
});

export const toMilestoneView = (m: MilestoneRow): MilestoneView => ({
  id: m.id,
  studentId: m.student_id,
  templateId: String(m.order_index),
  title: m.title,
  status: statusFromDb(m.status),
  grade: m.score,
  updatedAt: m.status === 'not_started' && m.score === null ? null : m.updated_at,
});

export const toMessage = (
  row: MessageRow,
  milestoneOwnerId: string | undefined,
  profiles: Map<string, ProfileRow>,
): Message => ({
  id: row.id,
  milestoneId: row.milestone_id,
  kind: row.kind,
  senderRole: row.kind === 'system' ? 'system' : row.sender_id === milestoneOwnerId ? 'student' : 'lecturer',
  senderName: row.kind === 'system' ? 'Sistem' : displayName(row.sender_id ? profiles.get(row.sender_id) : null),
  text: row.content,
  driveLink: row.attachment_url ?? undefined,
  createdAt: row.created_at,
});

export const toNotification = (
  row: NotificationRow,
  milestones: Map<string, MilestoneRow>,
): AppNotification => ({
  id: row.id,
  studentId: (row.milestone_id && milestones.get(row.milestone_id)?.student_id) || '',
  milestoneId: row.milestone_id ?? '',
  eventId: row.event_id ?? null,
  kind: row.kind ?? 'info',
  title: row.title,
  text: row.message,
  createdAt: row.created_at,
  read: row.is_read,
});

export const settingsToTheme = (s: SettingsRow): ThemeColors => ({
  bg: s.bg_color,
  surface: s.surface_color,
  border: s.border_color,
  text: s.text_color,
  accent: s.accent_color,
});
