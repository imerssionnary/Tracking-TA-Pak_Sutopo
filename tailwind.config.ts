import type { Config } from 'tailwindcss';
import defaultTheme from 'tailwindcss/defaultTheme';

// Semua warna tema dibaca dari CSS Variables (--bg, --surface, --border, --text, --accent)
// sehingga Coordinator dapat mengganti tema secara global saat runtime.
const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './context/**/*.{ts,tsx}',
    // kelas Tailwind juga dipakai di file konfigurasi & helper (warna kategori kalender, jenis notifikasi, dll.)
    './lib/**/*.{ts,tsx}',
    './config/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', ...defaultTheme.fontFamily.sans],
        script: ['var(--font-script)', 'cursive'],
        quote: ['var(--font-quote)', 'Georgia', 'Cambria', 'Times New Roman', 'serif'],
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'fade-out': { from: { opacity: '1' }, to: { opacity: '0' } },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(18px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        // Strip inspirasi industri: geser tepat setengah lebar track (= satu salinan daftar)
        marquee: {
          from: { transform: 'translate3d(0, 0, 0)' },
          to: { transform: 'translate3d(-50%, 0, 0)' },
        },
        // Cahaya aurora di kartu fokus: hanya transform/opacity (ringan, dikerjakan GPU)
        aurora: {
          from: { transform: 'translate3d(0, 0, 0) scale(1)', opacity: '0.45' },
          to: { transform: 'translate3d(-8%, 6%, 0) scale(1.15)', opacity: '0.7' },
        },
        // Cincin orbit di sekitar progres
        orbit: { to: { transform: 'rotate(360deg)' } },
        // Panel Ruang Bimbingan muncul dengan sedikit kedalaman
        'panel-in': {
          from: { opacity: '0', transform: 'translate3d(0, 14px, 0) scale(0.985)' },
          to: { opacity: '1', transform: 'translate3d(0, 0, 0) scale(1)' },
        },
        // Gerak latar yang ringan: skala 1.05 menyisakan ±2.5% ruang geser, jadi tepi gambar tidak pernah terbuka
        'bg-drift': {
          from: { transform: 'translate3d(0, 0, 0) scale(1.05)' },
          to: { transform: 'translate3d(-1.6%, -1%, 0) scale(1.05)' },
        },
      },
      animation: {
        'bg-drift': 'bg-drift 45s ease-in-out infinite alternate',
        marquee: 'marquee 48s linear infinite',
        aurora: 'aurora 14s ease-in-out infinite alternate',
        orbit: 'orbit 40s linear infinite',
        'panel-in': 'panel-in 420ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 350ms ease-out both',
        'fade-out': 'fade-out 220ms ease-in both',
        'slide-up': 'slide-up 450ms cubic-bezier(0.22, 1, 0.36, 1) both',
      },
      colors: {
        app: 'var(--bg)',
        surface: 'var(--surface)',
        surface2: 'var(--surface-2)',
        line: 'var(--border)',
        ink: 'var(--text)',
        muted: 'var(--muted)',
        accent: 'var(--accent)',
        'accent-soft': 'var(--accent-soft)',
      },
    },
  },
  plugins: [],
};

export default config;
