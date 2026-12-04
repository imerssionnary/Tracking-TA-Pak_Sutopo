/** Tipe untuk lapisan UI (camelCase). Baris database ada di types/database.ts */

export type Role = 'coordinator' | 'lecturer' | 'student';

export type MilestoneStatus = 'belum' | 'menunggu' | 'revisi' | 'acc';

/** Pemilik TA: mahasiswa, atau Coordinator (yang juga punya TA sendiri) */
export interface Student {
  id: string;
  name: string;
  nim: string;
  topic: string;
  summary: string;
  isCoordinator?: boolean;
}

/** Definisi tahapan TA (diturunkan dari milestone; id = order_index) */
export interface MilestoneTemplate {
  id: string;
  title: string;
}

/** Progres satu tahapan milik satu mahasiswa */
export interface Milestone {
  id: string;
  studentId: string;
  templateId: string;
  status: MilestoneStatus;
  grade: number | null;
  updatedAt: string | null;
}

export type MilestoneView = Milestone & { title: string };

export interface Message {
  id: string;
  milestoneId: string;
  kind: 'chat' | 'system';
  senderRole: 'student' | 'lecturer' | 'system';
  senderName: string;
  text: string;
  driveLink?: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  studentId: string;
  milestoneId: string;
  /** terisi bila notifikasi berasal dari kalender/booking */
  eventId: string | null;
  kind: string;
  title: string;
  text: string;
  createdAt: string;
  read: boolean;
}

export interface ThemeColors {
  bg: string;
  surface: string;
  border: string;
  text: string;
  accent: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  colors: ThemeColors;
}
