/**
 * Koleksi latar belakang yang berganti (tema fluida & marine fluid machinery).
 *
 * Cara menambah latar:
 *  - Aset lokal: simpan gambar di /public/backgrounds lalu tambahkan satu objek di bawah.
 *  - Foto eksternal: isi `src` dengan URL gambar dan lengkapi `credit` (nama fotografer + sumber + tautan)
 *    — kredit tampil kecil di pojok kiri bawah layar.
 *
 * Framing per perangkat (art direction):
 *  - `src`           : gambar landscape (layar lebar / desktop).
 *  - `srcPortrait`   : (opsional) gambar khusus layar tinggi/sempit (HP, mode desktop di browser HP).
 *                      Dipakai otomatis saat rasio layar < 4:5. Tanpa ini, `src` dipakai di semua layar.
 *  - `focus`         : titik fokus `object-position` (persen) untuk gambar landscape.
 *  - `focusPortrait` : titik fokus untuk gambar portrait.
 *      x: 0 = tepi kiri,  50 = tengah, 100 = tepi kanan
 *      y: 0 = tepi atas,  50 = tengah, 100 = tepi bawah
 *    Bagian gambar yang "berlebih" dipotong dari sisi yang berlawanan dengan fokus, sehingga subjek utama
 *    tetap terlihat. Pengguna juga bisa menggeser sudut pandang lewat tombol panah di pojok kanan bawah.
 *  - `ratio` / `ratioPortrait` : lebar ÷ tinggi gambar (dipakai untuk mengetahui arah geser yang tersedia).
 *
 * Gambar bawaan adalah ilustrasi vektor orisinal (SVG) yang dibuat untuk aplikasi ini: ringan, tanpa
 * ketergantungan jaringan eksternal, dan tidak butuh atribusi pihak lain.
 */

export interface Focus {
  x: number;
  y: number;
}

export interface BackgroundItem {
  id: string;
  /** Gambar landscape */
  src: string;
  /** Gambar portrait untuk layar sempit/tinggi (opsional) */
  srcPortrait?: string;
  ratio?: number;
  ratioPortrait?: number;
  focus?: Focus;
  focusPortrait?: Focus;
  /** Judul tema yang tampil di sudut layar */
  title: string;
  credit: {
    text: string;
    /** Tautan sumber foto (opsional) */
    url?: string;
  };
}

export const DEFAULT_FOCUS: Focus = { x: 50, y: 50 };
export const DEFAULT_FOCUS_PORTRAIT: Focus = { x: 50, y: 100 };

const ORIGINAL = { text: 'Ilustrasi orisinal aplikasi ini' } as const;

export const BACKGROUNDS: BackgroundItem[] = [
  {
    id: 'ocean-waves',
    src: '/backgrounds/ocean-waves.svg',
    srcPortrait: '/backgrounds/ocean-waves-portrait.svg',
    ratio: 16 / 9,
    ratioPortrait: 9 / 16,
    focus: { x: 65, y: 55 }, // bulan & arus utama di kanan-tengah
    focusPortrait: { x: 50, y: 100 },
    title: 'Gelombang & Arus Samudra',
    credit: ORIGINAL,
  },
  {
    id: 'wind-turbines',
    src: '/backgrounds/wind-turbines.svg',
    srcPortrait: '/backgrounds/wind-turbines-portrait.svg',
    ratio: 16 / 9,
    ratioPortrait: 9 / 16,
    focus: { x: 50, y: 65 }, // turbin berada di separuh bawah
    focusPortrait: { x: 50, y: 100 },
    title: 'Turbin Angin Darat di Perbukitan',
    credit: ORIGINAL,
  },
  {
    id: 'offshore-wind',
    src: '/backgrounds/offshore-wind.svg',
    srcPortrait: '/backgrounds/offshore-wind-portrait.svg',
    ratio: 16 / 9,
    ratioPortrait: 9 / 16,
    focus: { x: 52, y: 62 }, // turbin besar & matahari terbenam di tengah-bawah
    focusPortrait: { x: 50, y: 100 },
    title: 'Turbin Angin Lepas Pantai (Offshore)',
    credit: ORIGINAL,
  },
  {
    id: 'mountain-wind',
    src: '/backgrounds/mountain-wind.svg',
    srcPortrait: '/backgrounds/mountain-wind-portrait.svg',
    ratio: 16 / 9,
    ratioPortrait: 9 / 16,
    focus: { x: 50, y: 62 }, // punggungan gunung dengan turbin di separuh bawah
    focusPortrait: { x: 50, y: 100 },
    title: 'Turbin Angin di Pegunungan',
    credit: ORIGINAL,
  },
  {
    id: 'jackup-rig',
    src: '/backgrounds/jackup-rig.svg',
    srcPortrait: '/backgrounds/jackup-rig-portrait.svg',
    ratio: 16 / 9,
    ratioPortrait: 9 / 16,
    focus: { x: 52, y: 58 }, // lambung & menara bor di tengah, kaki rangka ke bawah
    focusPortrait: { x: 50, y: 100 },
    title: 'Offshore Rig — Jack-up',
    credit: ORIGINAL,
  },
  {
    id: 'semisub-rig',
    src: '/backgrounds/semisub-rig.svg',
    srcPortrait: '/backgrounds/semisub-rig-portrait.svg',
    ratio: 16 / 9,
    ratioPortrait: 9 / 16,
    focus: { x: 50, y: 58 },
    focusPortrait: { x: 50, y: 100 },
    title: 'Offshore Rig — Semi-submersible',
    credit: ORIGINAL,
  },
  {
    id: 'drillship',
    src: '/backgrounds/drillship.svg',
    srcPortrait: '/backgrounds/drillship-portrait.svg',
    ratio: 16 / 9,
    ratioPortrait: 9 / 16,
    focus: { x: 52, y: 62 }, // kapal bor memanjang di tengah-bawah
    focusPortrait: { x: 50, y: 100 },
    title: 'Drillship',
    credit: ORIGINAL,
  },
  {
    id: 'hydro-turbine',
    src: '/backgrounds/hydro-turbine.svg',
    srcPortrait: '/backgrounds/hydro-turbine-portrait.svg',
    ratio: 16 / 9,
    ratioPortrait: 9 / 16,
    focus: { x: 62, y: 50 }, // runner turbin di kanan-tengah
    focusPortrait: { x: 50, y: 100 },
    title: 'Turbin Air (Hidro)',
    credit: ORIGINAL,
  },
  {
    id: 'fluid-flow',
    src: '/backgrounds/fluid-flow.svg',
    srcPortrait: '/backgrounds/fluid-flow-portrait.svg',
    ratio: 16 / 9,
    ratioPortrait: 9 / 16,
    focus: { x: 54, y: 50 },
    focusPortrait: { x: 50, y: 100 },
    title: 'Aliran Fluida di Sekitar Silinder',
    credit: ORIGINAL,
  },
  {
    id: 'marine-vessel',
    src: '/backgrounds/marine-vessel.svg',
    srcPortrait: '/backgrounds/marine-vessel-portrait.svg',
    ratio: 16 / 9,
    ratioPortrait: 9 / 16,
    focus: { x: 38, y: 70 }, // kapal & propeller di kiri-bawah
    focusPortrait: { x: 50, y: 100 },
    title: 'Kapal & Propeller (Marine Machinery)',
    credit: ORIGINAL,
  },
  // Contoh foto eksternal (hapus komentar & ganti URL-nya):
  // {
  //   id: 'unsplash-ocean',
  //   src: 'https://images.unsplash.com/photo-XXXXXXXX?auto=format&fit=crop&w=1920&q=70',
  //   srcPortrait: 'https://images.unsplash.com/photo-XXXXXXXX?auto=format&fit=crop&w=1080&h=1920&q=70',
  //   ratio: 16 / 9,
  //   ratioPortrait: 9 / 16,
  //   focus: { x: 50, y: 60 },
  //   focusPortrait: { x: 50, y: 70 },
  //   title: 'Ombak Samudra',
  //   credit: { text: 'Foto: Nama Fotografer / Unsplash', url: 'https://unsplash.com/@namafotografer' },
  // },
];
