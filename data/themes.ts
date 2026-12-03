import type { ThemePreset } from '@/types';

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'slate-indigo',
    name: 'Slate + Indigo',
    colors: { bg: '#0F172A', surface: '#1E293B', border: '#334155', text: '#F1F5F9', accent: '#818CF8' },
  },
  {
    id: 'graphite-emerald',
    name: 'Graphite + Emerald',
    colors: { bg: '#0C0A09', surface: '#1C1917', border: '#292524', text: '#FAFAF9', accent: '#10B981' },
  },
  {
    id: 'navy-violet',
    name: 'Navy + Violet',
    colors: { bg: '#0B0F1A', surface: '#141B2E', border: '#1E293B', text: '#F1F5F9', accent: '#7C3AED' },
  },
  {
    id: 'charcoal-cyan',
    name: 'Charcoal + Cyan',
    colors: { bg: '#1A1A2E', surface: '#16213E', border: '#2A2A4A', text: '#F1F5F9', accent: '#00D4FF' },
  },
  {
    id: 'deep-teal-gold',
    name: 'Deep Teal + Gold',
    colors: { bg: '#0A1F2B', surface: '#122B3A', border: '#1A3A4A', text: '#F0FDF4', accent: '#D4A853' },
  },
];

export const DEFAULT_THEME = THEME_PRESETS[0].colors;

export const THEME_FIELDS: { key: keyof typeof DEFAULT_THEME; cssVar: string; label: string }[] = [
  { key: 'bg', cssVar: '--bg', label: 'Latar (--bg)' },
  { key: 'surface', cssVar: '--surface', label: 'Permukaan (--surface)' },
  { key: 'border', cssVar: '--border', label: 'Garis (--border)' },
  { key: 'text', cssVar: '--text', label: 'Teks (--text)' },
  { key: 'accent', cssVar: '--accent', label: 'Aksen (--accent)' },
];
