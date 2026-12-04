# Panduan Pemeliharaan Bulanan (Monthly Maintenance)

Dokumen ini adalah **panduan dan alur kerja**, bukan jadwal otomatis. Tidak ada tugas terjadwal, bot, cron, atau
CI yang menjalankan pemeliharaan sendiri. Pemeliharaan hanya terjadi bila **pemilik proyek memintanya**.

## 1. Aturan wajib

1. **Tanpa inisiatif.** Asisten (Claude atau siapa pun yang membantu) **tidak boleh** memulai pengecekan rutin,
   update paket/kode, patch, maupun deploy atas kemauan sendiri. Asisten juga tidak boleh mengusulkan atau
   mengingatkan pemeliharaan secara proaktif.
2. **Hanya atas permintaan eksplisit pemilik**, dengan frekuensi **maksimal 1 kali per bulan**.
3. **Gerbang persetujuan.** Urutannya selalu: *audit (hanya-baca)* → *laporan temuan + rencana patch* →
   **menunggu persetujuan tertulis pemilik** → baru patch diterapkan. Tanpa persetujuan, tidak ada satu pun
   file, paket, atau konfigurasi yang diubah.
4. **Persetujuan berlaku per rencana.** Setujui rencana yang ditampilkan; perubahan di luar rencana
   (termasuk "sekalian" memperbarui hal lain) memerlukan persetujuan baru.
5. **Commit, push, dan deploy** adalah langkah terpisah yang juga perlu diminta/disetujui pemilik.
6. Pemilik boleh menolak sebagian rencana. Bagian yang ditolak tidak dikerjakan.

## 2. Cara memulai satu siklus (pemilik)

Kirim permintaan seperti ini (boleh disalin):

```text
Tolong jalankan audit pemeliharaan bulanan. Mode hanya-baca dulu: tampilkan ringkasan
Temuan, Risiko, Rencana Patch, dan Dampak. Jangan ubah kode atau paket apa pun sebelum
saya menyetujui rencananya.
```

Setelah laporan tampil, balas dengan salah satu:

- `Setujui seluruh rencana patch` — patch diterapkan sesuai rencana.
- `Setujui hanya poin 1 dan 3` — hanya poin tersebut yang dikerjakan.
- `Tidak perlu patch` — siklus selesai tanpa perubahan.

Catat tanggal siklus di bagian [Riwayat](#5-riwayat-siklus) agar batas 1 bulan mudah dipantau.

## 3. Cakupan pemeriksaan (saat diminta)

### A. Keamanan & dependensi
Audit bersifat hanya-baca; tidak mengubah `package.json` atau `package-lock.json`.

```powershell
npm audit                 # kerentanan yang diketahui
npm outdated              # paket yang punya versi lebih baru
npm ls --depth=0          # paket terpasang saat ini
```

Prinsip rencana patch:
- Prioritaskan **patch keamanan** dan update **minor/patch** (semver `^` tetap terpenuhi).
- **Hindari update mayor** (mis. Next.js, React, Tailwind, Supabase SDK) kecuali pemilik menyetujui secara
  khusus; sertakan catatan risiko dan perubahan yang bisa memutus build.
- Jangan memakai `npm audit fix --force` tanpa persetujuan khusus.
- Pastikan `.env.local` dan kunci rahasia tidak pernah masuk commit (cek `git ls-files | Select-String '\.env'`).
- Tinjau juga: kebijakan RLS/GRANT Supabase tidak berubah, dan fungsi `get_public_showcase()` tetap hanya
  mengembalikan kolom publik (nama, NRP, judul, review singkat, progres agregat).

### B. Kebersihan konten, anti-iklan & konten terlarang
Cek bahwa situs **bebas iklan pengganggu** dan **tidak memuat konten terlarang**: pornografi, SARA,
judi online, dan narkotika.

Titik sentuh pihak ketiga yang sah (baseline saat ini — hal lain dianggap temuan):

| Titik sentuh | Keterangan |
| --- | --- |
| Supabase (`*.supabase.co`) | Auth, database, realtime |
| Google OAuth | Hanya saat pengguna menekan "Lanjutkan dengan Google" |
| Google Fonts | Diunduh saat build lalu di-host sendiri oleh `next/font` (tidak ada request font saat runtime) |
| Vercel | Hosting |
| Suara ambient | Dibuat lokal (Web Audio API); tidak ada sumber audio eksternal. Track tambahan hanya dari `/public/audio` (lihat `config/ambient.ts`) |
| `calendar.google.com` | Hanya tautan keluar "Tambah ke Google Calendar" (URL template; tidak ada skrip/API Google dimuat) |

Langkah pengecekan:

```powershell
# URL/skrip/iframe eksternal di kode sumber
git grep -nE "https?://" -- app components config lib public ':!*.svg'
git grep -nE "<script|<iframe|dangerouslySetInnerHTML|document\.write" -- app components lib
git grep -nEi "adsbygoogle|doubleclick|googlesyndication|taboola|outbrain|popunder|popads" -- .
```

Pemeriksaan tambahan:
- Aset di `public/` dan `config/backgrounds.ts` / `config/industry.ts`: tidak ada gambar eksternal tak dikenal;
  kredit foto (jika ada) benar; ikon industri tetap generik (bukan logo resmi).
- **Konten buatan pengguna** (judul TA, review singkat, nama, chat) bisa tampil publik di etalase. Pemeriksaan
  hanya meninjau data yang tampil di etalase lewat fungsi publik, dan hanya atas permintaan pemilik.
  Konten yang melanggar **dilaporkan ke pemilik** — penghapusan/penyuntingan dilakukan pemilik atau atas
  persetujuan pemilik (mis. lewat Kelola Pengguna → Hapus Akun).

### C. Kesehatan UI & build
Dilakukan **sebelum** dan **sesudah** patch yang disetujui, lalu dibandingkan.

```powershell
npx tsc --noEmit
npm run build
```

- Jangan menjalankan `npm run build` saat `npm run dev` hidup (cache `.next` bisa rusak); hentikan dev server dulu.
- Buka `npm run dev`, periksa **konsol browser** (error/warning), alur Guest → etalase, modal login Student/Lecturer,
  dan halaman `/login`.
- Cek responsif: HP portrait (≈375×812), desktop-view di HP (≈980×1960), dan desktop (≥1280).
- Pastikan latar tidak terpotong parah, bar kontrol bawah tidak menabrak konten, dan teks tetap kontras.

## 4. Format laporan (hanya saat diminta)

Laporan ringkas, satu baris per butir bila memungkinkan:

| # | Temuan | Risiko | Rencana patch | Dampak |
| --- | --- | --- | --- | --- |
| 1 | _contoh: paket X punya kerentanan tingkat tinggi_ | Tinggi / Sedang / Rendah | _contoh: naikkan X ke versi patch terbaru_ | _contoh: tidak mengubah API; build perlu diuji ulang_ |

Di bawah tabel, tambahkan:
- **Hasil pengecekan sebelum patch:** `tsc`, `build`, konsol, responsif.
- **Yang sengaja tidak dipatch** (mis. update mayor) beserta alasannya.
- Pertanyaan persetujuan: *"Setujui seluruh rencana, sebagian, atau tidak sama sekali?"*

Setelah patch disetujui dan diterapkan, tambahkan **hasil sesudah patch** (perbandingan dengan sebelumnya) dan
cara membatalkan (`git revert <commit>` atau kembali ke commit sebelumnya).

## 5. Riwayat siklus

Isi baris baru setiap kali pemilik meminta satu siklus. Batas: maksimal satu siklus per bulan.

| Tanggal | Diminta oleh | Hasil | Patch diterapkan? | Catatan |
| --- | --- | --- | --- | --- |
| _(belum ada)_ | | | | |
