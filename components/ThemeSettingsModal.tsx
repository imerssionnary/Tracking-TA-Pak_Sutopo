'use client';

import { useEffect } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { DEFAULT_THEME, THEME_FIELDS, THEME_PRESETS } from '@/data/themes';

export default function ThemeSettingsModal({ onClose }: { onClose: () => void }) {
  const { theme, themeName, setTheme, setThemeColor } = useApp();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sameTheme = (a: typeof theme, b: typeof theme) => THEME_FIELDS.every((f) => a[f.key].toLowerCase() === b[f.key].toLowerCase());

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Tampilan"
    >
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border bg-surface p-5 shadow-2xl sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Pengaturan Tampilan</h2>
            <p className="text-sm text-muted">
              Tersimpan otomatis ke database dan langsung berlaku di semua perangkat pengguna. Tema aktif:{' '}
              <span className="text-ink">{themeName}</span>
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="btn btn-secondary h-9 w-9 !p-0">
            <X size={16} />
          </button>
        </div>

        <h3 className="mb-2 text-sm font-medium">Preset Palette</h3>
        <div className="mb-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {THEME_PRESETS.map((p) => {
            const active = sameTheme(theme, p.colors);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setTheme(p.colors, p.name)}
                className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition hover:bg-surface2 ${
                  active ? 'border-accent ring-1 ring-[var(--accent)]' : ''
                }`}
              >
                <span>
                  <span className="block text-sm font-medium">{p.name}</span>
                  <span className="mt-1.5 flex gap-1">
                    {THEME_FIELDS.map((f) => (
                      <span
                        key={f.key}
                        className="h-5 w-5 rounded-full border border-white/20"
                        style={{ background: p.colors[f.key] }}
                      />
                    ))}
                  </span>
                </span>
                {active && <Check size={18} className="text-accent" />}
              </button>
            );
          })}
        </div>

        <h3 className="mb-2 text-sm font-medium">Custom Color Picker</h3>
        <div className="mb-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {THEME_FIELDS.map((f) => (
            <label key={f.key} className="flex items-center justify-between gap-3 rounded-lg border p-2.5">
              <span className="text-sm">{f.label}</span>
              <span className="flex items-center gap-2">
                <code className="text-xs text-muted">{theme[f.key].toUpperCase()}</code>
                <input
                  type="color"
                  value={theme[f.key]}
                  onChange={(e) => setThemeColor(f.key, e.target.value)}
                  className="h-8 w-10 cursor-pointer rounded border bg-transparent p-0"
                />
              </span>
            </label>
          ))}
        </div>

        <div className="mb-6 rounded-lg border p-3">
          <p className="mb-2 text-xs text-muted">Pratinjau tombol utama (latar = accent, teks = bg)</p>
          <button type="button" className="btn btn-primary">
            Tombol Utama
          </button>
        </div>

        <div className="flex flex-wrap justify-between gap-2">
          <button
            type="button"
            onClick={() => setTheme(DEFAULT_THEME, THEME_PRESETS[0].name)}
            className="btn btn-secondary"
          >
            <RotateCcw size={16} /> Reset ke {THEME_PRESETS[0].name}
          </button>
          <button type="button" onClick={onClose} className="btn btn-primary">
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
