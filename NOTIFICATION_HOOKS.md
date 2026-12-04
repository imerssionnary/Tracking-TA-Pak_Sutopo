# Hook Notifikasi (email / WhatsApp / webhook) — struktur siap pakai

Status: **disiapkan, belum aktif**. Tidak ada email atau WhatsApp yang dikirim sampai Anda memasang pengirimnya sendiri.

## Alur

```text
Aksi penting (ACC, revisi, booking, jadwal berubah)
   └─ trigger database ──> tabel notifications ──> lonceng real-time di aplikasi   (sudah aktif)
                              └─ trigger enqueue_notification_outbox()
                                     └─ tabel notification_outbox (status: pending)   (sudah aktif, hanya antrean)
                                            └─ [BELUM ADA] pengirim server-side: Edge Function / worker
                                                   └─ email · WhatsApp · webhook
```

Aplikasi di browser **tidak pernah** mengirim email/WhatsApp. Pengiriman dilakukan server-side sehingga kunci API
dan nomor telepon tidak berada di kode klien.

## Jenis notifikasi "penting" (masuk outbox)

`revision`, `approved`, `booking_request`, `booking_approved`, `booking_rejected`, `booking_cancelled`,
`schedule_change`. Chat, berkas dikumpulkan, nilai, dan agenda baru **tidak** masuk outbox (hanya lonceng).

Daftar ini ada di dua tempat yang harus sama: fungsi SQL `enqueue_notification_outbox()` dan
[config/notifications.ts](config/notifications.ts) (`important: true`).

## Pencegahan spam (diterapkan di database)

| Aturan | Cara kerja |
| --- | --- |
| Dedupe | `dedupe_key` unik = `user:jenis:entitas:jam` → kejadian yang sama pada jam yang sama hanya masuk antrean sekali |
| Batas per pengguna | Maksimal 6 item aktif per pengguna per jam; sisanya berstatus `skipped` |
| Penggabungan cepat | Notifikasi serupa dalam 2 detik digabung (mis. status + komentar revisi) |
| Hanya yang penting | Jenis non-penting tidak pernah masuk antrean |

## Struktur tabel `notification_outbox`

| Kolom | Isi |
| --- | --- |
| `id`, `notification_id`, `user_id` | identitas item & penerima |
| `kind`, `channel` | jenis notifikasi; `channel` default `any` (pemilih saluran ditentukan pengirim) |
| `payload` (jsonb) | `title`, `message`, `kind`, `milestone_id`, `event_id`, `created_at` — **tanpa** email/nomor telepon |
| `status` | `pending` → `sent` / `failed`; `skipped` bila kena batas |
| `attempts`, `last_error`, `processed_at` | pencatatan pengiriman |

Tabel dikunci: RLS aktif tanpa policy dan hak `anon`/`authenticated` dicabut. Hanya **service role** (server) yang bisa
membaca/menulisnya.

## Cara menyambungkannya nanti (garis besar)

1. Buat Supabase **Edge Function** (mis. `notify-outbox`) yang berjalan terjadwal atau dipicu **Database Webhook**
   pada INSERT ke `notification_outbox`.
2. Di dalam fungsi (memakai `SUPABASE_SERVICE_ROLE_KEY` dari *secrets* Supabase — jangan pernah di `.env.local` klien):
   - ambil item `status = 'pending'` (urut `created_at`, batasi jumlah per proses),
   - gabungkan ke email/nomor penerima dari tabel `profiles` (email sudah ada; nomor WhatsApp perlu kolom baru + persetujuan pengguna),
   - kirim lewat penyedia pilihan Anda (email transaksional / WhatsApp Business API / webhook),
   - tandai `sent` atau `failed` (+`attempts`, `last_error`).
3. Sediakan **opt-in per pengguna** (kolom preferensi di `profiles`) sebelum mengirim ke saluran pribadi.
4. Untuk menghindari banjir pesan, kirim sebagai **ringkasan (digest)** bila ada banyak item `pending` untuk pengguna yang sama.

Saklar `NOTIFICATION_HOOKS` di [config/notifications.ts](config/notifications.ts) mencatat saluran yang direncanakan
(semuanya `enabled: false`).

> Catatan: menyambungkan hook adalah perubahan terpisah yang harus Anda minta dan setujui secara eksplisit
> (lihat [MAINTENANCE.md](MAINTENANCE.md) dan [CLAUDE.md](CLAUDE.md)).
