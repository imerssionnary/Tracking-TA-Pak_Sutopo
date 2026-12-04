import {
  Anchor,
  Cog,
  Drill,
  Droplets,
  Fan,
  Flame,
  Gauge,
  Radar,
  Ship,
  Waves,
  type LucideIcon,
} from 'lucide-react';

/**
 * Daftar "inspirasi industri" yang tampil sebagai pill di strip kecil (welcome screen & etalase publik).
 *
 * Catatan penting:
 *  - Hanya NAMA teks + ikon generik (Lucide) — bukan logo resmi, tanpa aset merek dagang.
 *  - Tampil sebagai inspirasi bidang industri; BUKAN afiliasi, sponsor, atau endorsement.
 *
 * Cara menambah entri: tambahkan satu objek di INDUSTRY_ENTITIES (pilih `icon` dari import di atas
 * atau import ikon Lucide lain). Urutan tampil = urutan array.
 */

export type IndustrySector = 'oilfield' | 'drilling' | 'fluid' | 'subsea' | 'marine' | 'energy';

export interface IndustryEntity {
  id: string;
  name: string;
  sector: IndustrySector;
  icon: LucideIcon;
}

export const SECTOR_LABEL: Record<IndustrySector, string> = {
  oilfield: 'Layanan ladang minyak & gas',
  drilling: 'Pengeboran lepas pantai',
  fluid: 'Teknologi fluida & separasi',
  subsea: 'Rekayasa bawah laut (subsea)',
  marine: 'Permesinan & sistem maritim',
  energy: 'Energi & angin lepas pantai',
};

export const INDUSTRY_STRIP = {
  /** Judul kecil di sisi kiri strip */
  label: 'Inspirasi industri',
  /** Waktu (detik) untuk satu putaran penuh daftar; makin besar makin pelan */
  speedSeconds: 48,
  /** Catatan kaki — jaga tetap singkat */
  disclaimer: 'Nama perusahaan hanya sebagai inspirasi bidang industri; bukan afiliasi atau endorsement. Ikon bersifat generik.',
} as const;

export const INDUSTRY_ENTITIES: IndustryEntity[] = [
  { id: 'slb', name: 'SLB', sector: 'oilfield', icon: Gauge },
  { id: 'halliburton', name: 'Halliburton', sector: 'oilfield', icon: Drill },
  { id: 'baker-hughes', name: 'Baker Hughes', sector: 'oilfield', icon: Flame },
  { id: 'alfa-laval', name: 'Alfa Laval', sector: 'fluid', icon: Droplets },
  { id: 'borr-drilling', name: 'Borr Drilling', sector: 'drilling', icon: Anchor },
  { id: 'technipfmc', name: 'TechnipFMC', sector: 'subsea', icon: Waves },
  { id: 'saipem', name: 'Saipem', sector: 'subsea', icon: Ship },
  { id: 'wartsila', name: 'Wärtsilä', sector: 'marine', icon: Cog },
  { id: 'kongsberg', name: 'Kongsberg Maritime', sector: 'marine', icon: Radar },
  { id: 'orsted', name: 'Ørsted', sector: 'energy', icon: Fan },
];
