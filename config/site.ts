/**
 * Konfigurasi teks aplikasi yang dipakai di banyak tempat.
 * Ubah di sini — navbar, judul halaman, etalase publik, dan welcome screen ikut berubah.
 */

export const SITE = {
  appName: 'Tracking Bimbingan TA',
  /** Nama lengkap Dosen Pembimbing (tampil di navbar, judul halaman, etalase, dan welcome screen) */
  lecturerFullName: 'Sutopo Purwono Fitri, S.T., M.Eng., Ph.D.',
  showcaseTitle: 'Tracking & Etalase Bimbingan Tugas Akhir',
  metaTitle: 'Tracking & Etalase Bimbingan TA — Sutopo Purwono Fitri, S.T., M.Eng., Ph.D.',
  metaDescription:
    'Pantau progres bimbingan Tugas Akhir: tahapan, nilai, ruang diskusi, dan notifikasi. Etalase publik ringkasan TA mahasiswa bimbingan.',
} as const;

/**
 * Teks welcome screen. "scriptWord" memakai font kaligrafi (Great Vibes); "quotes" berotasi di bawahnya
 * dengan font Lora. Ganti/tambah kalimat di sini — tinggi area teks otomatis menyesuaikan kalimat terpanjang,
 * jadi kartu "Observe as" di bawahnya tidak bergeser saat kalimat berganti.
 */
export const WELCOME = {
  scriptWord: 'Welcome',
  observeLabel: 'Observe as',
  /** Jeda antar kalimat (ms) — diacak ±500 ms agar terasa alami */
  quoteIntervalMs: 5000,
  quotes: [
    'Perjalanan ribuan mil selalu dimulai dari satu langkah pertama.',
    'Selesai itu lebih baik daripada sempurna.',
    'Istirahat adalah bagian dari pekerjaan, bukan tanda kamu menyerah.',
    'Feedback is the breakfast of champions.',
    'Smooth seas do not make skillful sailors.',
    'Every expert was once a beginner.',
    'Trust the process. Your time is coming.',
  ],
} as const;

export type GateRole = 'guest' | 'student' | 'lecturer';

/** Opsi "Observe as" pada welcome screen */
export const OBSERVE_OPTIONS: { id: GateRole; label: string; description: string }[] = [
  { id: 'guest', label: 'Guest', description: 'Lihat etalase publik tanpa login' },
  { id: 'student', label: 'Student', description: 'Masuk atau daftar sebagai mahasiswa' },
  { id: 'lecturer', label: 'Lecturer', description: 'Masuk sebagai dosen pembimbing' },
];

/** Interval pergantian latar otomatis (ms). Isi 0 untuk mematikan pergantian otomatis. */
export const BACKGROUND_INTERVAL_MS = 25_000;

/** Besar satu langkah geser sudut pandang latar (poin persen object-position, 0–100) */
export const BACKGROUND_PAN_STEP = 25;
