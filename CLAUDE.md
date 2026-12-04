# Catatan untuk asisten (Claude) di proyek ini

## Pemeliharaan: tanpa inisiatif, wajib persetujuan

- **Jangan** berinisiatif atau proaktif melakukan atau menyarankan pemeliharaan rutin: audit dependensi,
  update paket/kode, patch keamanan, pembersihan, deploy. Jangan mengingatkan "sudah waktunya maintenance".
- Pemeliharaan **hanya** dijalankan bila pemilik proyek memintanya secara eksplisit, maksimal **1 kali per bulan**.
- Saat diminta: lakukan audit **hanya-baca** → tampilkan ringkasan (Temuan, Risiko, Rencana Patch, Dampak) →
  **tunggu persetujuan eksplisit pemilik** sebelum mengubah file, paket, atau konfigurasi apa pun.
- Persetujuan berlaku untuk rencana yang ditampilkan saja. Commit, push, dan deploy diminta/disetujui terpisah.
- Detail alur, cakupan (keamanan & dependensi, kebersihan konten/anti-iklan, kesehatan UI & build), dan format
  laporan ada di [MAINTENANCE.md](MAINTENANCE.md).

## Praktik proyek

- Nama paket di `package.json` harus `bimbingan-pak-sutopo-ta`.
- Jangan menjalankan `npm run build` saat `npm run dev` sedang hidup (cache `.next` rusak); hentikan dev server dulu.
- Jangan pernah meng-commit `.env.local` atau kunci rahasia; jangan memasukkan token/kata sandi ke perintah.
- Perubahan skema database dilakukan lewat `supabase/schema.sql`; SQL yang berubah ditampilkan ke pemilik untuk
  dijalankan sendiri di Supabase SQL Editor.
