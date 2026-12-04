/**
 * Koleksi latar belakang yang berganti (tema fluida & marine fluid machinery).
 *
 * Cara menambah latar:
 *  - Aset lokal: simpan gambar di /public/backgrounds lalu tambahkan satu objek di bawah.
 *  - Foto eksternal: isi `src` dengan URL gambar dan lengkapi `credit` (nama fotografer + sumber + tautan)
 *    — kredit tampil kecil di pojok kiri bawah layar.
 *
 * Gambar bawaan di bawah adalah ilustrasi vektor orisinal (SVG) yang dibuat untuk aplikasi ini,
 * jadi ringan (beberapa KB), tanpa ketergantungan jaringan eksternal, dan tidak butuh atribusi pihak lain.
 */

export interface BackgroundItem {
  id: string;
  /** URL / path gambar */
  src: string;
  /** Judul tema yang tampil di sudut layar */
  title: string;
  credit: {
    text: string;
    /** Tautan sumber foto (opsional) */
    url?: string;
  };
}

const ORIGINAL = { text: 'Ilustrasi orisinal aplikasi ini' } as const;

export const BACKGROUNDS: BackgroundItem[] = [
  {
    id: 'ocean-waves',
    src: '/backgrounds/ocean-waves.svg',
    title: 'Gelombang & Arus Samudra',
    credit: ORIGINAL,
  },
  {
    id: 'wind-turbines',
    src: '/backgrounds/wind-turbines.svg',
    title: 'Turbin Angin di Perbukitan',
    credit: ORIGINAL,
  },
  {
    id: 'hydro-turbine',
    src: '/backgrounds/hydro-turbine.svg',
    title: 'Turbin Air (Hidro)',
    credit: ORIGINAL,
  },
  {
    id: 'fluid-flow',
    src: '/backgrounds/fluid-flow.svg',
    title: 'Aliran Fluida di Sekitar Silinder',
    credit: ORIGINAL,
  },
  {
    id: 'marine-vessel',
    src: '/backgrounds/marine-vessel.svg',
    title: 'Kapal & Propeller (Marine Machinery)',
    credit: ORIGINAL,
  },
  // Contoh foto eksternal (hapus komentar & ganti URL-nya):
  // {
  //   id: 'unsplash-ocean',
  //   src: 'https://images.unsplash.com/photo-XXXXXXXX?auto=format&fit=crop&w=1920&q=70',
  //   title: 'Ombak Samudra',
  //   credit: { text: 'Foto: Nama Fotografer / Unsplash', url: 'https://unsplash.com/@namafotografer' },
  // },
];
