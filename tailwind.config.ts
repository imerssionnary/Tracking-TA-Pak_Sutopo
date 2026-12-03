import type { Config } from 'tailwindcss';

// Semua warna tema dibaca dari CSS Variables (--bg, --surface, --border, --text, --accent)
// sehingga Coordinator dapat mengganti tema secara global saat runtime.
const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './context/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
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
