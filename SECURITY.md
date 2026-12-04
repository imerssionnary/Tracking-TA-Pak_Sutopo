# Keamanan — audit akses akun & data TA mahasiswa bimbingan

Dokumen ini adalah hasil audit alur pendaftaran/login, trigger `handle_new_user()`, dan seluruh kebijakan RLS
(`profiles`, `milestones`, `messages`, `notifications`, `calendar_events`), beserta perbaikan dan cara membuktikannya.
Audit dilakukan atas permintaan pemilik (sesuai [MAINTENANCE.md](MAINTENANCE.md)); perubahan SQL dijalankan **oleh
pemilik** di Supabase SQL Editor.

## 1. Model akses (setelah perbaikan)

| Pengguna | Yang boleh dibaca | Yang boleh diubah |
| --- | --- | --- |
| **Guest** (anon) | Hanya fungsi `get_public_showcase()` (nama, NIM, judul, review, progres agregat mahasiswa **yang sudah disetujui**), `get_public_agenda()` (tenggat TA umum), dan tema | Tidak ada. Semua tabel tertutup |
| **Akun belum disetujui / asing** | Hanya baris profilnya sendiri | Hanya kolom profil non-sensitif miliknya; **tidak ada** akses ke data bimbingan, chat, kalender, notifikasi |
| **Mahasiswa** (aktif) | Tahapan, chat, notifikasi, dan agenda **miliknya**; agenda umum; nama staf (bukan email/NIP) | Link berkas & pengajuan "menunggu review" miliknya; booking (selalu `pending`); agenda pribadi |
| **Dosen** | Semua mahasiswa, chat, kalender | Nilai, status tahapan, balasan chat, persetujuan booking. **Tidak** bisa mengubah role/link berkas |
| **Coordinator** | Semuanya | Semua di atas + role/persetujuan akun, tahapan global, tema, whitelist, pendaftaran |

Role **tidak pernah** ditentukan oleh klien atau middleware. Sumber kebenaran adalah kolom `profiles.role`, dan
perubahannya hanya lolos bila dilakukan Coordinator aktif (trigger `guard_profile_update` + hak kolom).

## 2. Temuan & perbaikan

| # | Temuan | Risiko | Perbaikan | Status |
| --- | --- | --- | --- | --- |
| 1 | Pendaftar mana pun langsung **aktif** (`approved = true`), termasuk orang asing | Tinggi | Pendaftar baru menunggu persetujuan Coordinator, kecuali email di whitelist yang sah atau Coordinator membuka pendaftaran (`global_settings.open_registration`, default **tertutup**). Coordinator diberi notifikasi pendaftar baru | `patch-security.sql` + UI Kelola Pengguna |
| 2 | Akun asing yang aktif muncul di **etalase publik** dengan nama/judul sembarang | Tinggi | Etalase hanya memuat akun yang disetujui (akibat #1) | ikut #1 |
| 3 | Mahasiswa dapat membaca **email & NIP** dosen/coordinator (`profiles_select`) | Sedang | Profil staf hanya terbaca staf. Mahasiswa memakai `get_staff_directory()` (id + nama + peran) | `patch-security.sql` + klien |
| 4 | Fungsi internal (mis. `push_notification`) dapat dipanggil lewat API sehingga **notifikasi bisa dipalsukan** | Tinggi | Hak `EXECUTE` dicabut dari `public/anon/authenticated` (dilakukan di Tahap 3, diverifikasi ulang di sini) | sudah; diverifikasi |
| 5 | Peran dosen/coordinator dari whitelist bisa **diklaim** oleh pendaftar email+password dengan email yang sama | Tinggi | Peran tinggi dari whitelist hanya untuk login penyedia terverifikasi (Google); selain itu role `student` dan akun menunggu persetujuan | sudah (Tahap 3) + #1 |
| 6 | Kolom `thesis_title`, `full_name`, `drive_link`, `attachment_url`, pesan, dan warna tema **tanpa batas/format** di database | Sedang | Constraint panjang & format (`https` untuk avatar, `http(s)` untuk tautan, hex `#RRGGBB` untuk tema) — warna tak valid dapat dipakai menyuntik CSS (mis. `url()` pelacak) ke semua pengguna lewat realtime | `patch-security.sql` |
| 7 | **Tanpa pembatas laju**: pesan/booking beruntun dapat membanjiri notifikasi dosen | Sedang | ≤ 20 pesan/menit & 500/hari per pengguna; ≤ 5 booking `pending` & 40 agenda/hari untuk mahasiswa | `patch-security.sql` |
| 8 | Satu-satunya Coordinator dapat terhapus/diturunkan sehingga panel admin terkunci | Sedang | Trigger `protect_last_coordinator` | `patch-security.sql` |
| 9 | Header keamanan HTTP belum ada (clickjacking pada form login, sniffing, dll.) | Rendah–Sedang | `X-Frame-Options`, `frame-ancestors`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS; `sw.js` tidak di-cache | `next.config.mjs` (terverifikasi) |
| 10 | `schema.sql` memuat migrasi sekali-jalan yang akan **menyetujui semua akun** bila skema dijalankan ulang | Sedang | Pernyataan itu dihapus; skema juga memuat perbaikan encoding teks | `schema.sql` |

**Sudah benar sejak awal (diverifikasi):** role tidak bisa dinaikkan sendiri (trigger + hak kolom), mahasiswa tidak
bisa mengisi nilai / meng-ACC / menulis di thread orang lain (RLS + trigger), tabel inti tertutup untuk anon,
`SECURITY DEFINER` memakai `search_path` tetap, tautan hanya dirender bila `http(s)`, tidak ada
`dangerouslySetInnerHTML`.

## 3. Langkah penerapan (urutan aman)

1. **Deploy kode dulu** (commit + push — minta Anda yang menyetujui). Klien baru bekerja dengan database lama maupun baru.
2. **Jalankan** [`supabase/patch-security.sql`](supabase/patch-security.sql) di Supabase SQL Editor (aman diulang).
3. **Verifikasi** dengan [`supabase/verify-security.sql`](supabase/verify-security.sql) (lihat bagian 4).
4. **Tinjau akun yang sudah ada** — patch tidak menonaktifkan akun lama. Jalankan:
   ```sql
   select email, role, approved, created_at from public.profiles order by created_at;
   ```
   Akun asing: nonaktifkan atau hapus dari aplikasi (Kelola Pengguna → Hapus Akun).
5. Daftarkan email teman bimbingan ke **whitelist** (role Mahasiswa) agar mereka langsung aktif saat mendaftar, atau
   setujui satu per satu di bagian "Menunggu Persetujuan". Membuka pendaftaran sementara hanya bila perlu.

## 4. Cara memverifikasi

Tempel seluruh `verify-security.sql` di SQL Editor lalu **Run**. Skrip mensimulasikan permintaan dari klien nyata
(role database `anon`/`authenticated` + klaim JWT) dan **tidak mengubah data** (semua percobaan menulis dibatalkan).
Hasilnya satu tabel; yang penting:

- Kolom **status**: `AMAN` = penjagaan bekerja. **`BAHAYA` = celah — jangan abaikan** (kirim ke saya/perbaiki dulu).
- Baris `BAHAYA` selalu tampil paling atas. Target: **tidak ada `BAHAYA`**.
- Pengujian yang butuh akun kedua (mahasiswa B, dosen) otomatis `LEWAT` bila belum ada akunnya.

Pemeriksaan manual tambahan (dari browser):
1. Daftar dengan email baru saat pendaftaran **tertutup** → muncul layar "Menunggu persetujuan", tidak ada data apa pun.
2. Akun itu tidak muncul di etalase publik; Coordinator menerima notifikasi dan melihatnya di "Menunggu Persetujuan".
3. Login Mahasiswa: di chat nama dosen tampil, tetapi tidak ada email/NIP dosen di mana pun.

## 5. Pengaturan di Supabase Dashboard (tidak bisa lewat SQL)

- **Authentication → Sign In / Providers → Email:** nyalakan **Confirm email** (mencegah orang mendaftar memakai email
  milik orang lain; saat ini mati — autoconfirm aktif). Naikkan **minimum password** ke ≥ 8.
- **Authentication → Attack Protection:** aktifkan **CAPTCHA** (Cloudflare Turnstile / hCaptcha) untuk pendaftaran & login,
  serta (paket Pro) *leaked password protection*.
- **Authentication → URL Configuration:** Site URL = domain produksi; Redirect URLs hanya domain yang Anda pakai.
- **Authentication → Providers → Google:** aktifkan bila ingin login satu klik (redirect URI Google = URL callback Supabase).
- Jangan pernah memakai kunci **`service_role`** di aplikasi/`.env.local` klien. Bila ada token yang pernah tertempel di
  chat/riwayat (mis. token GitHub), **cabut** dan buat yang baru.

## 6. Batas jaminan

- Keamanan bergantung pada RLS dan trigger di database; skrip verifikasi membuktikan perilaku pada **data saat ini**.
  Jalankan ulang setiap ada perubahan skema/policy.
- Etalase publik sengaja menampilkan nama + NIM + judul mahasiswa **yang disetujui**. Pastikan mereka setuju.
- Tanpa Confirm email dan CAPTCHA, pendaftaran masih bisa dibanjiri akun palsu (tertahan di "menunggu persetujuan",
  tetapi tetap memenuhi daftar). Aktifkan keduanya.
