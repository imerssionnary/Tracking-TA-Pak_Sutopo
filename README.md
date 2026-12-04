# Tracking Bimbingan TA — Sutopo Purwono Fitri, S.T., M.Eng., Ph.D.

Next.js (App Router) + TypeScript + Tailwind CSS + Supabase (Auth, Postgres, Realtime).

## Menjalankan

```powershell
npm install
npm run dev      # http://localhost:3000
npm run build    # cek TypeScript + build produksi
```

## Panduan setup Supabase (langkah demi langkah)

### 1. Buat proyek Supabase
1. Buka <https://supabase.com/dashboard> → **New project** (catat password database, boleh disimpan di password manager).
2. Tunggu proyek selesai disiapkan.

### 2. Masukkan kunci API ke `.env.local`
1. Di dashboard: **Project Settings → API**.
2. Salin **Project URL** dan **anon public key** (JANGAN pakai `service_role`).
3. Di folder proyek, salin template lalu isi:

   ```powershell
   Copy-Item .env.local.example .env.local
   notepad .env.local
   ```

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
   ```
4. Restart `npm run dev` (Ctrl+C lalu jalankan lagi) agar variabel terbaca.

### 3. Pasang skema database
1. Dashboard → **SQL Editor → New query**.
2. Salin SELURUH isi [`supabase/schema.sql`](supabase/schema.sql), tempel, klik **Run**.
   Skrip ini membuat tabel, RLS, trigger notifikasi, dan mengaktifkan Realtime.

### 4. Atur URL login
Dashboard → **Authentication → URL Configuration**:
- **Site URL**: `http://localhost:3000`
- **Redirect URLs**: tambahkan `http://localhost:3000/auth/callback`
  (nanti tambahkan juga domain produksi Anda).

Opsional untuk pengembangan: **Authentication → Providers → Email → matikan "Confirm email"**
agar pendaftaran langsung bisa login tanpa verifikasi email.

### 5. (Opsional) Aktifkan Google OAuth
1. <https://console.cloud.google.com> → APIs & Services → **Credentials → Create OAuth client ID** (Web application).
2. **Authorized redirect URI**: `https://<ID-PROYEK>.supabase.co/auth/v1/callback`
   (tersedia di Supabase → Authentication → Providers → Google).
3. Salin Client ID & Client Secret ke Supabase → **Authentication → Providers → Google** → Enable → Save.

### 6. Jadikan akun Anda Coordinator
Jalankan di SQL Editor (ganti emailnya):

```sql
-- Belum pernah mendaftar di aplikasi? Whitelist dulu, lalu daftar dengan email ini:
insert into public.role_whitelist (email, role, full_name)
values ('EMAIL_ANDA@gmail.com', 'coordinator', 'Ryan');

-- Sudah terlanjur mendaftar? Naikkan langsung:
update public.profiles set role = 'coordinator', approved = true
where lower(email) = lower('EMAIL_ANDA@gmail.com');
```

### 7. Pak Sutopo dan teman-teman mendaftar mandiri
- Mereka cukup membuka `/login` → tab **Daftar**. Akun langsung aktif sebagai **Mahasiswa**, tanpa whitelist.
- Login sebagai Coordinator → tab **Kelola Pengguna**: ubah role akun Pak Sutopo menjadi **Dosen Pembimbing**
  lewat dropdown. Akun juga bisa dihapus dengan tombol **Hapus Akun**.
- Whitelist email bersifat opsional: email yang ada di whitelist otomatis mendapat role-nya saat mendaftar.
- Catatan: siapa pun yang tahu alamat web dapat mendaftar sebagai Mahasiswa (hanya melihat data miliknya sendiri).

## Struktur penting

| Path | Fungsi |
| --- | --- |
| `supabase/schema.sql` | Tabel, RLS, trigger, fungsi Coordinator, Realtime |
| `lib/supabase/{client,server,middleware}.ts` | Supabase client browser / server / penyegar sesi |
| `middleware.ts` | Redirect ke `/login` bila belum masuk |
| `app/login`, `app/auth/callback` | Halaman login/daftar + penukar kode OAuth |
| `context/AppContext.tsx` | Seluruh data + subscription Realtime |
| `lib/mappers.ts`, `types/` | Pemetaan baris DB ↔ tipe UI |

## Tahap 3: Kalender, Google SSO, PWA, hook notifikasi

**Wajib untuk database yang sudah terpasang:** jalankan [`supabase/patch-tahap3.sql`](supabase/patch-tahap3.sql)
di SQL Editor (isi yang sama sudah ada di `schema.sql` bagian 7d untuk instalasi baru). Sebelum SQL itu dijalankan,
tab **Kalender** menampilkan pesan "belum aktif" dan fitur lain tetap berjalan normal.

- **Kalender** (tab *Kalender* setelah login): merah = Deadline TA, biru = Jadwal Bimbingan, kuning = Tugas Kuliah.
  Mahasiswa mengajukan slot bimbingan (status *Menunggu*); dosen pembimbing menyetujui/menolak. Setiap agenda yang
  disetujui punya tombol **Tambah ke Google Calendar** (URL template standar, tanpa API).
- **Login Google (SSO):** tombol "Masuk dengan Google" ada di halaman login dan modal Student/Lecturer.
  Aktifkan di Supabase → Authentication → Providers → Google (lihat bagian 5 di atas). Peran tidak pernah diberikan
  otomatis oleh Google: pendaftar baru = Mahasiswa; peran Dosen/Coordinator dari whitelist hanya berlaku untuk
  login Google (email terverifikasi), selain itu Coordinator menaikkannya manual lewat *Kelola Pengguna*.
- **PWA:** manifest + ikon + service worker (hanya halaman offline, tanpa cache data). Chrome/Edge/Android menampilkan
  tombol **Pasang aplikasi**; di iPhone: Safari → Bagikan → *Tambah ke Layar Utama*. Service worker hanya aktif di
  build produksi (`npm run build && npm start` atau di Vercel).
- **Hook notifikasi:** antrean `notification_outbox` + aturan anti-spam sudah disiapkan; pengiriman email/WhatsApp
  belum ada. Lihat [NOTIFICATION_HOOKS.md](NOTIFICATION_HOOKS.md).

## Keamanan

Audit akses akun & data TA ada di [SECURITY.md](SECURITY.md): model akses per peran, temuan + perbaikan, urutan
penerapan, dan cara pembuktian. File SQL: [`supabase/patch-security.sql`](supabase/patch-security.sql) (jalankan di
SQL Editor) dan [`supabase/verify-security.sql`](supabase/verify-security.sql) (uji otomatis, tidak mengubah data).
Pendaftaran mandiri kini **menunggu persetujuan Coordinator** secara default (bisa dibuka lewat Kelola Pengguna).

## Layar sambutan: kalimat motivasi

Di bawah kata "Welcome" tampil 7 kalimat motivasi yang berganti halus (fade + melayang vertikal, ±5 detik, urutan acak
tanpa pengulangan langsung, font **Lora** italic). Semua kalimat bertumpuk di satu sel grid sehingga tinggi area teks
terkunci oleh kalimat terpanjang — kartu "Observe as" tidak bergeser saat kalimat berganti. Daftar kalimat dan jeda ada di
[config/site.ts](config/site.ts) (`WELCOME.quotes`, `WELCOME.quoteIntervalMs`). Pengguna *reduced motion* melihat satu
kalimat tetap. Nama dosen "Sutopo Purwono Fitri, S.T., M.Eng., Ph.D." tetap tampil di judul tab, etalase publik, halaman
login, dan navbar dashboard.

## Alur masuk (sign in) yang cepat & aman

- **Sesi persisten:** sesi disimpan di cookie oleh Supabase dan dipulihkan **secara lokal** saat aplikasi dibuka
  (browser, PWA, berpindah halaman) — tanpa menunggu jaringan. Pengguna yang sudah masuk langsung masuk ke dashboard;
  membuka `/login` mengarahkannya ke `/`. Sesi yang dicabut/kedaluwarsa dibersihkan otomatis dan layar sambutan
  menampilkan "Sesi Anda telah berakhir".
- **Role selalu dari database:** setelah masuk, dashboard memakai kolom `role` di tabel `profiles` (dilindungi RLS).
  Klien dan middleware tidak pernah menentukan atau menaikkan role; "Terakhir dipakai" di layar sambutan hanya penanda tampilan.
- **Keluar tanpa reload:** tombol Keluar mengembalikan ke layar sambutan seketika (audio latar tidak terputus).
- **Google SSO:** tombol satu klik dengan status "Mengalihkan ke Google…". Bila provider Google belum diaktifkan di
  Supabase, tombol dinonaktifkan dengan petunjuk jelas (tidak lagi membuka halaman error). Pembatalan/kegagalan
  dari Google kembali ke `/login` dengan pesan ramah. Tujuan setelah login (`?next=`) hanya menerima path internal.
- **Middleware** hanya berjalan di `/login` (halaman lain dimuat lebih cepat); keamanan data tetap dijaga RLS.

## Suara alam & musik latar (ambient)

Tombol speaker + pengaturan ada di bar bawah (halaman publik & login) dan di navbar setelah login.
- Suara **dibuat langsung di perangkat** dengan Web Audio API: tanpa unduhan, tanpa tautan eksternal, tanpa iklan.
  - *Suara Alam:* Angin Pegunungan, Ombak Pantai, Area Turbin.
  - *Musik Latar:* **Lofi Chill** (±74 BPM, piano hangat, derak vinil) dan **Jazz Malam** (±104 BPM swing, walking bass,
    ride, piano akor 7th/9th). Musiknya dihasilkan secara acak dari progresi akor umum — bukan cuplikan lagu siapa pun.
  - Level dibatasi (kompresor + batas gain), dan volume awal pelan.
- Pilihan suara, volume, dan status menyala **bertahan** saat berpindah Welcome → Guest → login → aplikasi (mesin audio
  hidup di luar komponen React). Satu-satunya pengecualian: login Google memuat ulang halaman penuh; setelah kembali,
  ketukan pertama melanjutkan suara.
- **Tidak pernah berbunyi sendiri.** Baru mulai setelah Anda menekan tombol suara. Bila Anda sebelumnya menyalakannya,
  ketukan/klik pertama pada kunjungan berikutnya melanjutkan suara (kebijakan autoplay browser dipatuhi).
- Volume, pilihan suara, dan status "ingin menyala" disimpan di `localStorage` (`ta-ambient-v1`).
- Strip **Inspirasi industri** berjalan sebagai marquee (kanan → kiri), berhenti saat kursor/fokus/sentuhan, dan mati
  untuk pengguna *reduced motion*. Daftar & kecepatan: [config/industry.ts](config/industry.ts).
- Mengubah/menambah pilihan: [config/ambient.ts](config/ambient.ts). Track audio lokal opsional: taruh berkas di
  `public/audio/` lalu daftarkan di `LOCAL_TRACKS` (hanya path lokal yang diterima).
- Bila Web Audio diblokir/tidak didukung, tombol otomatis disembunyikan dan tidak ada error konsol.

## Pemeliharaan

Pemeliharaan bulanan **hanya dijalankan bila pemilik memintanya** (maksimal 1× per bulan) dan setiap patch
menunggu persetujuan eksplisit. Alur, cakupan, dan format laporan: [MAINTENANCE.md](MAINTENANCE.md).

## Aturan akses (RLS) ringkas
- **Mahasiswa**: hanya tahapan & chat miliknya; hanya boleh mengumpulkan (status → Menunggu Review) dan mengubah link berkas.
- **Dosen Pembimbing**: membaca semua, membalas chat, memberi nilai, mengubah status.
- **Coordinator**: semua di atas + ubah tema global, kelola tahapan untuk semua mahasiswa, kelola role/whitelist.
- Notifikasi dibuat oleh trigger database (tidak bisa dipalsukan dari klien).
