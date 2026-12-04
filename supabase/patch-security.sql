-- =====================================================================
--  PENGETATAN KEAMANAN (audit akses akun asing, role, RLS, validasi data)
--
--  CARA PAKAI (database yang SUDAH terpasang): Supabase Dashboard > SQL Editor > New query,
--  tempel SELURUH isi file ini, lalu Run. Aman dijalankan ulang.
--  Setelah itu jalankan supabase/verify-security.sql untuk membuktikan hasilnya.
--  (Isi yang sama sudah ada di supabase/schema.sql bagian 7e untuk instalasi baru.)
--
--  Ringkasan perubahan:
--   1. Pendaftar baru TIDAK lagi langsung aktif: menunggu persetujuan Coordinator, kecuali email-nya ada di
--      whitelist dengan peran yang sah, atau Coordinator membuka pendaftaran (global_settings.open_registration).
--   2. Akun yang belum disetujui tidak punya akses data apa pun (RLS), dan Coordinator diberi notifikasi.
--   3. Mahasiswa tidak lagi dapat membaca email/NIP staf; mereka hanya melihat nama lewat get_staff_directory().
--   4. Batas panjang & format data (nama, NIM, judul, tautan, pesan, warna tema) ditegakkan di database.
--   5. Pembatas laju (anti-spam) untuk chat dan pengajuan booking.
--   6. Satu-satunya Coordinator aktif tidak bisa dihapus/diturunkan.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 7e-1. Pengaturan pendaftaran (default TERTUTUP = butuh persetujuan)
-- ---------------------------------------------------------------------
alter table public.global_settings add column if not exists open_registration boolean not null default false;

-- Akun baru dibuat non-aktif secara default; trigger handle_new_user() yang menentukan status sebenarnya.
alter table public.profiles alter column approved set default false;

-- ---------------------------------------------------------------------
-- 7e-2. Notifikasi untuk Coordinator (fungsi internal; tidak bisa dipanggil klien)
-- ---------------------------------------------------------------------
create or replace function public.notify_coordinators(p_title text, p_message text, p_kind text default 'info')
returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from public.profiles where role = 'coordinator' and approved loop
    perform public.push_notification(r.id, p_title, p_message, null, p_kind, null);
  end loop;
end $$;

revoke all on function public.notify_coordinators(text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 7e-3. Pendaftaran: aktif otomatis HANYA bila sah
--       - email ada di whitelist dan peran whitelist benar-benar berlaku (peran dosen/coordinator hanya untuk
--         login lewat penyedia terverifikasi seperti Google), ATAU
--       - Coordinator membuka pendaftaran (open_registration = true)
--       Selain itu akun berstatus menunggu persetujuan. Peran selalu 'student' kecuali whitelist yang sah.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  wl public.role_whitelist%rowtype;
  provider text := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
  assigned text := 'student';
  is_open boolean;
  active boolean;
  display_name text;
  avatar text;
begin
  select open_registration into is_open from public.global_settings where id = 1;
  select * into wl from public.role_whitelist where lower(email) = lower(new.email);

  if wl.email is not null then
    if wl.role = 'student'
       or (provider <> 'email'
           and (new.email_confirmed_at is not null
                or coalesce(new.raw_user_meta_data ->> 'email_verified', 'false') = 'true')) then
      assigned := wl.role;
    end if;
  end if;

  active := (wl.email is not null and assigned = wl.role) or coalesce(is_open, false);

  display_name := left(btrim(coalesce(
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    wl.full_name,
    split_part(new.email, '@', 1)
  )), 100);

  avatar := coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture');
  if avatar is null or avatar !~* '^https://[^[:space:]]{3,480}$' then avatar := null; end if;

  insert into public.profiles (id, full_name, nim_or_nip, email, role, avatar_url, approved)
  values (
    new.id,
    nullif(display_name, ''),
    left(btrim(coalesce(nullif(new.raw_user_meta_data ->> 'nim_or_nip', ''), wl.nim_or_nip)), 30),
    new.email,
    assigned,
    avatar,
    active
  );

  if not active then
    perform public.notify_coordinators(
      'Pendaftar baru menunggu persetujuan',
      coalesce(display_name, 'Tanpa nama') || ' (' || coalesce(new.email, '-') || ') mendaftar. Setujui di Kelola Pengguna.',
      'info');
  end if;

  return new;
end $$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 7e-4. Direktori staf: mahasiswa tidak boleh membaca email/NIP dosen & coordinator.
--       Profil staf kini hanya terbaca oleh staf sendiri; mahasiswa memakai fungsi ini (nama saja).
-- ---------------------------------------------------------------------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());

create or replace function public.get_staff_directory()
returns table (id uuid, full_name text, role text)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(nullif(btrim(p.full_name), ''), 'Tanpa nama'), p.role
  from public.profiles p
  where p.approved
    and p.role in ('lecturer', 'coordinator')
    and public.app_role() is not null   -- hanya pengguna aktif yang boleh memanggil
$$;

revoke all on function public.get_staff_directory() from public, anon;
grant execute on function public.get_staff_directory() to authenticated;

-- ---------------------------------------------------------------------
-- 7e-5. Validasi data di database (pertahanan berlapis; klien juga membatasi)
--       NOT VALID = data lama tidak diperiksa ulang, semua tulisan BARU wajib lolos.
-- ---------------------------------------------------------------------
do $$
declare c record;
begin
  for c in
    select * from (values
      ('public.profiles',        'profiles_len_chk',
        'char_length(coalesce(full_name, '''')) <= 100 and char_length(coalesce(nim_or_nip, '''')) <= 30 and char_length(coalesce(thesis_title, '''')) <= 250 and char_length(coalesce(thesis_summary, '''')) <= 800'),
      ('public.profiles',        'profiles_avatar_chk',
        'avatar_url is null or (avatar_url ~* ''^https://[^[:space:]]{3,480}$'')'),
      ('public.milestones',      'milestones_link_chk',
        'drive_link is null or (drive_link ~* ''^https?://[^[:space:]]{3,480}$'')'),
      ('public.messages',        'messages_content_chk',
        'char_length(content) <= 4000'),
      ('public.messages',        'messages_attachment_chk',
        'attachment_url is null or (attachment_url ~* ''^https?://[^[:space:]]{3,480}$'')'),
      ('public.role_whitelist',  'whitelist_email_chk',
        'char_length(email) <= 254 and email ~* ''^[^@[:space:]]+@[^@[:space:]]+$'''),
      ('public.global_settings', 'settings_colors_chk',
        'bg_color ~ ''^#[0-9A-Fa-f]{6}$'' and surface_color ~ ''^#[0-9A-Fa-f]{6}$'' and border_color ~ ''^#[0-9A-Fa-f]{6}$'' and text_color ~ ''^#[0-9A-Fa-f]{6}$'' and accent_color ~ ''^#[0-9A-Fa-f]{6}$'' and char_length(theme_name) <= 40')
    ) as t(tbl, name, expr)
  loop
    begin
      execute format('alter table %s add constraint %I check (%s) not valid', c.tbl, c.name, c.expr);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 7e-6. Pembatas laju (anti-spam / penyalahgunaan notifikasi dosen)
-- ---------------------------------------------------------------------
create index if not exists messages_sender_time_idx on public.messages (sender_id, created_at desc);
create index if not exists calendar_events_creator_time_idx on public.calendar_events (created_by, created_at desc);

create or replace function public.messages_rate_limit()
returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if new.kind <> 'chat' or auth.uid() is null then return new; end if;
  select count(*) into n from public.messages
   where sender_id = new.sender_id and kind = 'chat' and created_at > now() - interval '1 minute';
  if n >= 20 then
    raise exception 'Terlalu banyak pesan dalam waktu singkat. Tunggu sebentar lalu coba lagi.';
  end if;
  select count(*) into n from public.messages
   where sender_id = new.sender_id and kind = 'chat' and created_at > now() - interval '1 day';
  if n >= 500 then
    raise exception 'Batas pesan harian tercapai. Coba lagi besok.';
  end if;
  return new;
end $$;

drop trigger if exists a_messages_rate_limit on public.messages;
create trigger a_messages_rate_limit
  before insert on public.messages
  for each row execute function public.messages_rate_limit();

create or replace function public.calendar_limits()
returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null or public.is_staff() then return new; end if;
  select count(*) into n from public.calendar_events
   where created_by = auth.uid() and created_at > now() - interval '1 day';
  if n >= 40 then
    raise exception 'Batas pembuatan agenda harian tercapai. Coba lagi besok.';
  end if;
  if new.category = 'jadwal_bimbingan' then
    select count(*) into n from public.calendar_events
     where student_id = auth.uid() and category = 'jadwal_bimbingan' and status = 'pending';
    if n >= 5 then
      raise exception 'Maksimal 5 pengajuan bimbingan yang menunggu persetujuan. Tunggu tanggapan dosen dulu.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists a_calendar_limits on public.calendar_events;
create trigger a_calendar_limits
  before insert on public.calendar_events
  for each row execute function public.calendar_limits();

revoke all on function public.messages_rate_limit() from public, anon, authenticated;
revoke all on function public.calendar_limits() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 7e-7. Satu-satunya Coordinator aktif tidak boleh dihapus / diturunkan / dinonaktifkan
--       (mencegah semua orang terkunci dari panel admin). SQL Editor/dashboard dikecualikan.
-- ---------------------------------------------------------------------
create or replace function public.protect_last_coordinator()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if auth.uid() is not null and old.role = 'coordinator' and old.approved
       and not exists (select 1 from public.profiles p where p.id <> old.id and p.role = 'coordinator' and p.approved) then
      raise exception 'Tidak boleh menghapus, menurunkan, atau menonaktifkan satu-satunya Coordinator aktif.';
    end if;
    return old;
  end if;

  -- UPDATE
  if auth.uid() is not null and old.role = 'coordinator' and old.approved
     and (new.role <> 'coordinator' or not new.approved)
     and not exists (select 1 from public.profiles p where p.id <> old.id and p.role = 'coordinator' and p.approved) then
    raise exception 'Tidak boleh menghapus, menurunkan, atau menonaktifkan satu-satunya Coordinator aktif.';
  end if;
  return new;
end $$;

drop trigger if exists b_protect_last_coordinator on public.profiles;
create trigger b_protect_last_coordinator
  before update or delete on public.profiles
  for each row execute function public.protect_last_coordinator();

revoke all on function public.protect_last_coordinator() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 7e-8. PERIKSA AKUN YANG SUDAH ADA (hanya membaca — tidak mengubah apa pun)
--       Patch ini tidak menonaktifkan akun lama. Tinjau daftar di bawah; akun asing dapat
--       dinonaktifkan / dihapus dari aplikasi (Kelola Pengguna). Jalankan terpisah bila perlu:
--
--   select email, role, approved, created_at
--     from public.profiles
--    order by created_at;
--
--   -- Untuk MEMBUKA kembali pendaftaran mandiri tanpa persetujuan (tidak disarankan):
--   -- update public.global_settings set open_registration = true where id = 1;
-- ---------------------------------------------------------------------
