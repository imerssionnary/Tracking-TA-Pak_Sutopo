/**
 * Konfigurasi suara ambient (musik latar alam). Satu-satunya tempat yang perlu diubah untuk menambah /
 * mengganti pilihan suara.
 *
 * Keamanan & kebijakan:
 *  - Suara bawaan DIBUAT LANGSUNG di perangkat dengan Web Audio API (noise berfilter + modulasi halus) —
 *    tanpa unduhan, tanpa tautan eksternal, tanpa iklan.
 *  - Track audio tambahan hanya boleh berasal dari berkas LOKAL di folder /public/audio (path diawali "/").
 *    URL http(s) dari luar ditolak oleh kode (lihat isLocalAudioPath di lib/ambient.ts).
 *  - Audio tidak pernah mulai sendiri: baru berbunyi setelah pengguna menekan tombol suara, atau menekan /
 *    mengetuk apa pun pada kunjungan berikutnya HANYA bila pengguna sendiri sebelumnya menyalakan suara.
 */

export interface AmbientPresetInfo {
  id: string;
  label: string;
  description: string;
}

/** Preset sintetis bawaan (dibangun di lib/ambient-presets.ts; `id` harus sama) */
export const SYNTH_PRESETS: AmbientPresetInfo[] = [
  { id: 'angin', label: 'Angin Pegunungan', description: 'Hembusan angin lembut yang naik-turun perlahan' },
  { id: 'pantai', label: 'Ombak Pantai', description: 'Deburan ombak yang datang dan pergi' },
  { id: 'turbin', label: 'Area Turbin', description: 'Angin dengan putaran bilah turbin yang halus' },
];

/**
 * (Opsional) Track audio lokal. Letakkan berkas di /public/audio lalu tambahkan di sini, mis.:
 *   { id: 'hutan', label: 'Hutan Pagi', description: 'Rekaman lisensi bebas', src: '/audio/hutan.mp3' }
 * Pastikan Anda memiliki hak pakai berkasnya dan isinya aman (tanpa iklan/konten terlarang).
 */
export interface AmbientTrack extends AmbientPresetInfo {
  src: string;
}
export const LOCAL_TRACKS: AmbientTrack[] = [];

export const AMBIENT = {
  storageKey: 'ta-ambient-v1',
  defaultPreset: 'angin',
  /** volume awal (0–1) saat pengguna pertama kali menyalakan suara */
  defaultVolume: 0.5,
  /** batas keras penguatan master (0–1). Dengan kurva kuadrat, slider 100% ≈ 0,45 — sengaja pelan */
  maxGain: 0.45,
  /** durasi fade-in / fade-out / pergantian preset (detik) */
  fadeSeconds: 1.8,
} as const;
