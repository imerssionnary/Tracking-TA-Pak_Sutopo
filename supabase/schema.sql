-- =====================================================================
--  Tracking Bimbingan TA - Bimbingan Pak Sutopo
--  Skema database Supabase (Tahap 2)
--
--  CARA PAKAI: buka Supabase Dashboard > SQL Editor > New query,
--  tempel SELURUH isi file ini, lalu klik "Run". Aman dijalankan ulang
--  (idempotent) selama belum ada data penting di tabel.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. TABEL
-- ---------------------------------------------------------------------

-- Profil pengguna (1 baris per akun auth.users)
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  full_name    text,
  nim_or_nip   text,
  email        text,
  role         text not null default 'student'
               check (role in ('coordinator', 'lecturer', 'student')),
  thesis_title text,
  -- Review / abstrak singkat topik TA (ditampilkan di halaman publik)
  thesis_summary text,
  avatar_url   text,
  -- Pendaftar mandiri langsung aktif (true). Kolom ini tetap ada agar Coordinator
  -- bisa menonaktifkan akun bila perlu.
  approved     boolean not null default true,
  created_at   timestamptz not null default now()
);

-- Whitelist: email yang otomatis mendapat role tertentu saat mendaftar/login
create table if not exists public.role_whitelist (
  email      text primary key,
  role       text not null check (role in ('coordinator', 'lecturer', 'student')),
  full_name  text,
  nim_or_nip text,
  created_at timestamptz not null default now()
);

-- Pengaturan tema global (selalu 1 baris, id = 1)
create table if not exists public.global_settings (
  id            integer primary key default 1 check (id = 1),
  theme_name    text not null default 'Slate + Indigo',
  bg_color      text not null default '#0F172A',
  surface_color text not null default '#1E293B',
  border_color  text not null default '#334155',
  text_color    text not null default '#F1F5F9',
  accent_color  text not null default '#818CF8',
  updated_at    timestamptz not null default now()
);
insert into public.global_settings (id) values (1) on conflict (id) do nothing;

-- Tahapan TA per mahasiswa
create table if not exists public.milestones (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles(id) on delete cascade,
  title       text not null,
  order_index integer not null,
  status      text not null default 'not_started'
              check (status in ('not_started', 'pending_review', 'revision', 'approved')),
  score       integer check (score is null or (score >= 0 and score <= 100)),
  drive_link  text,
  updated_at  timestamptz not null default now(),
  unique (student_id, order_index)
);
create index if not exists milestones_student_idx on public.milestones (student_id);

-- Ruang bimbingan (chat) per tahapan
create table if not exists public.messages (
  id             uuid primary key default gen_random_uuid(),
  milestone_id   uuid not null references public.milestones(id) on delete cascade,
  sender_id      uuid references public.profiles(id) on delete set null,
  content        text not null default '',
  attachment_url text,
  -- 'system' = catatan otomatis (mis. "Pak Topo meng-ACC tahap ini")
  kind           text not null default 'chat' check (kind in ('chat', 'system')),
  created_at     timestamptz not null default now()
);
create index if not exists messages_milestone_idx on public.messages (milestone_id, created_at);

-- Notifikasi
create table if not exists public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  title        text not null,
  message      text not null,
  milestone_id uuid references public.milestones(id) on delete cascade,
  is_read      boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- 2. FUNGSI BANTU (security definer agar tidak rekursif dengan RLS)
-- ---------------------------------------------------------------------

-- Role akun yang sedang login (NULL jika belum disetujui / belum login)
create or replace function public.app_role()
returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and approved
$$;

create or replace function public.is_coordinator()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.app_role() = 'coordinator', false)
$$;

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.app_role() in ('coordinator', 'lecturer'), false)
$$;

create or replace function public.default_milestone_titles()
returns text[]
language sql immutable as $$
  select array['Proposal', 'Bab 1', 'Bab 2', 'Bab 3', 'Bab 4', 'Bab 5', 'Poster']
$$;

-- Buat notifikasi; lewati jika notifikasi serupa (milestone sama, belum dibaca)
-- baru saja dibuat < 2 detik lalu, supaya satu aksi tidak memicu notifikasi ganda.
create or replace function public.push_notification(
  p_user uuid, p_title text, p_message text, p_milestone uuid
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  if exists (
    select 1 from public.notifications
    where user_id = p_user
      and milestone_id is not distinct from p_milestone
      and not is_read
      and created_at > now() - interval '2 seconds'
  ) then
    return;
  end if;
  insert into public.notifications (user_id, title, message, milestone_id)
  values (p_user, p_title, p_message, p_milestone);
end $$;

create or replace function public.notify_lecturers(
  p_title text, p_message text, p_milestone uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from public.profiles where role = 'lecturer' and approved loop
    perform public.push_notification(r.id, p_title, p_message, p_milestone);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 3. TRIGGER: PROFIL, WHITELIST, MILESTONE AWAL
-- ---------------------------------------------------------------------

-- Saat ada akun baru (daftar mandiri / Google): buat profil dan LANGSUNG AKTIF.
-- Role = role di whitelist jika email terdaftar di sana, selain itu 'student'.
-- Coordinator kemudian mengubah role (mis. Pak Sutopo -> lecturer) dari menu Kelola Pengguna.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare wl public.role_whitelist%rowtype;
begin
  select * into wl from public.role_whitelist where lower(email) = lower(new.email);

  insert into public.profiles (id, full_name, nim_or_nip, email, role, avatar_url, approved)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      wl.full_name,
      split_part(new.email, '@', 1)
    ),
    coalesce(nullif(new.raw_user_meta_data ->> 'nim_or_nip', ''), wl.nim_or_nip),
    new.email,
    coalesce(wl.role, 'student'),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'),
    true
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Whitelist ditambah/diubah -> terapkan ke akun yang SUDAH terdaftar dengan email itu
create or replace function public.apply_whitelist()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles
     set role = new.role,
         approved = true,
         full_name = coalesce(nullif(full_name, ''), new.full_name),
         nim_or_nip = coalesce(nim_or_nip, new.nim_or_nip)
   where lower(email) = lower(new.email);
  return new;
end $$;

drop trigger if exists on_whitelist_change on public.role_whitelist;
create trigger on_whitelist_change
  after insert or update on public.role_whitelist
  for each row execute function public.apply_whitelist();

-- Hanya Coordinator yang boleh mengubah role / persetujuan / email profil
create or replace function public.guard_profile_update()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_coordinator() then return new; end if;
  if new.id is distinct from old.id
     or new.role is distinct from old.role
     or new.approved is distinct from old.approved
     or new.email is distinct from old.email then
    raise exception 'Hanya Coordinator yang boleh mengubah role atau persetujuan akun.';
  end if;
  return new;
end $$;

drop trigger if exists a_guard_profile_update on public.profiles;
create trigger a_guard_profile_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- Mahasiswa & Coordinator (yang punya TA) otomatis mendapat daftar tahapan.
-- Pendaftar belakangan mengikuti daftar tahapan yang sedang berlaku.
create or replace function public.seed_milestones_for(p_user uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.milestones where student_id = p_user) then return; end if;

  if exists (select 1 from public.milestones) then
    insert into public.milestones (student_id, title, order_index)
    select p_user, t.title, t.order_index
    from (
      select distinct on (order_index) title, order_index
      from public.milestones
      order by order_index, updated_at
    ) t;
  else
    insert into public.milestones (student_id, title, order_index)
    select p_user, x.title, x.ord::integer
    from unnest(public.default_milestone_titles()) with ordinality as x(title, ord);
  end if;
end $$;

create or replace function public.on_profile_ready()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.approved and new.role in ('student', 'coordinator') then
    perform public.seed_milestones_for(new.id);
  end if;
  return new;
end $$;

drop trigger if exists on_profile_ready on public.profiles;
create trigger on_profile_ready
  after insert or update of role, approved on public.profiles
  for each row execute function public.on_profile_ready();

-- ---------------------------------------------------------------------
-- 4. TRIGGER: MILESTONE, PESAN, TEMA
-- ---------------------------------------------------------------------

-- Pembatasan kolom yang boleh diubah per role + updated_at otomatis
create or replace function public.guard_milestone_update()
returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := public.app_role();
begin
  new.updated_at := now();
  if auth.uid() is null or r = 'coordinator' then return new; end if;

  if new.id is distinct from old.id
     or new.student_id is distinct from old.student_id
     or new.title is distinct from old.title
     or new.order_index is distinct from old.order_index then
    raise exception 'Judul dan urutan tahapan hanya dapat diubah oleh Coordinator.';
  end if;

  if r = 'lecturer' then
    if new.drive_link is distinct from old.drive_link then
      raise exception 'Pembimbing tidak dapat mengubah link berkas mahasiswa.';
    end if;
    return new;
  end if;

  -- mahasiswa (pemilik tahapan)
  if new.score is distinct from old.score then
    raise exception 'Mahasiswa tidak dapat mengubah nilai.';
  end if;
  if new.status is distinct from old.status then
    if new.status <> 'pending_review' then
      raise exception 'Mahasiswa hanya dapat mengumpulkan tahapan untuk direview.';
    end if;
    if old.status = 'approved' then
      raise exception 'Tahap yang sudah di-ACC tidak dapat dikumpulkan ulang.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists a_guard_milestone_update on public.milestones;
create trigger a_guard_milestone_update
  before update on public.milestones
  for each row execute function public.guard_milestone_update();

-- Perubahan status / nilai -> pesan sistem + notifikasi
create or replace function public.on_milestone_change()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  actor_name text;
  student_name text;
begin
  select full_name into actor_name from public.profiles where id = actor;
  actor_name := coalesce(actor_name, 'Sistem');
  select full_name into student_name from public.profiles where id = new.student_id;
  student_name := coalesce(student_name, 'Mahasiswa');

  if new.status is distinct from old.status then
    if new.status = 'pending_review' then
      insert into public.messages (milestone_id, sender_id, content, kind)
      values (new.id, actor, student_name || ' mengumpulkan berkas — status: Menunggu Review', 'system');
      perform public.notify_lecturers('Berkas baru', student_name || ' mengumpulkan ' || new.title, new.id);

    elsif new.status = 'revision' then
      insert into public.messages (milestone_id, sender_id, content, kind)
      values (new.id, actor, actor_name || ' meminta revisi', 'system');
      if actor is distinct from new.student_id then
        perform public.push_notification(new.student_id, 'Perlu revisi', actor_name || ' meminta revisi ' || new.title, new.id);
      end if;

    elsif new.status = 'approved' then
      insert into public.messages (milestone_id, sender_id, content, kind)
      values (new.id, actor, actor_name || ' meng-ACC tahap ini', 'system');
      if actor is distinct from new.student_id then
        perform public.push_notification(new.student_id, 'Tahap di-ACC', actor_name || ' meng-ACC ' || new.title, new.id);
      end if;
    end if;
  end if;

  if new.score is distinct from old.score and new.score is not null then
    insert into public.messages (milestone_id, sender_id, content, kind)
    values (new.id, actor, 'Nilai ' || new.score || ' diberikan', 'system');
    if actor is distinct from new.student_id then
      perform public.push_notification(new.student_id, 'Nilai baru', actor_name || ' memberi nilai ' || new.score || ' untuk ' || new.title, new.id);
    end if;
  end if;

  return new;
end $$;

drop trigger if exists on_milestone_change on public.milestones;
create trigger on_milestone_change
  after update on public.milestones
  for each row execute function public.on_milestone_change();

-- Pesan chat baru -> notifikasi ke lawan bicara
create or replace function public.on_message_insert()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m public.milestones%rowtype;
  sender_name text;
  student_name text;
begin
  if new.kind <> 'chat' then return new; end if;
  select * into m from public.milestones where id = new.milestone_id;
  select full_name into sender_name from public.profiles where id = new.sender_id;
  sender_name := coalesce(sender_name, 'Seseorang');

  if new.sender_id = m.student_id then
    select full_name into student_name from public.profiles where id = m.student_id;
    perform public.notify_lecturers(
      'Pesan baru', coalesce(student_name, 'Mahasiswa') || ' membalas diskusi ' || m.title, m.id);
  else
    perform public.push_notification(
      m.student_id, 'Komentar baru', sender_name || ' mengirim komentar di ' || m.title, m.id);
  end if;
  return new;
end $$;

drop trigger if exists on_message_insert on public.messages;
create trigger on_message_insert
  after insert on public.messages
  for each row execute function public.on_message_insert();

create or replace function public.touch_global_settings()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists touch_global_settings on public.global_settings;
create trigger touch_global_settings
  before update on public.global_settings
  for each row execute function public.touch_global_settings();

-- ---------------------------------------------------------------------
-- 5. FUNGSI KHUSUS COORDINATOR: kelola tahapan untuk SEMUA mahasiswa
-- ---------------------------------------------------------------------

create or replace function public.add_milestone_for_all(p_title text)
returns void
language plpgsql security definer set search_path = public as $$
declare next_idx integer;
begin
  if not public.is_coordinator() then
    raise exception 'Hanya Coordinator yang boleh menambah tahapan.';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception 'Nama tahapan wajib diisi.';
  end if;
  select coalesce(max(order_index), 0) + 1 into next_idx from public.milestones;
  insert into public.milestones (student_id, title, order_index)
  select id, trim(p_title), next_idx
  from public.profiles
  where approved and role in ('student', 'coordinator');
end $$;

create or replace function public.rename_milestone_for_all(p_old text, p_new text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_coordinator() then
    raise exception 'Hanya Coordinator yang boleh mengubah tahapan.';
  end if;
  if coalesce(trim(p_new), '') = '' then
    raise exception 'Nama tahapan wajib diisi.';
  end if;
  update public.milestones set title = trim(p_new) where title = p_old;
end $$;

create or replace function public.delete_milestone_for_all(p_title text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_coordinator() then
    raise exception 'Hanya Coordinator yang boleh menghapus tahapan.';
  end if;
  delete from public.milestones where title = p_title;
end $$;

-- Hapus akun sepenuhnya (auth.users -> profiles -> milestone, chat, notifikasi ikut terhapus).
-- Klien tidak bisa menghapus auth.users langsung, jadi lewat fungsi ini (khusus Coordinator).
create or replace function public.delete_user_account(p_user uuid)
returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_coordinator() then
    raise exception 'Hanya Coordinator yang boleh menghapus akun.';
  end if;
  if p_user = auth.uid() then
    raise exception 'Anda tidak dapat menghapus akun Anda sendiri.';
  end if;
  delete from auth.users where id = p_user;
end $$;

revoke all on function public.delete_user_account(uuid) from public, anon;
grant execute on function public.delete_user_account(uuid) to authenticated;

revoke all on function public.add_milestone_for_all(text) from public, anon;
revoke all on function public.rename_milestone_for_all(text, text) from public, anon;
revoke all on function public.delete_milestone_for_all(text) from public, anon;
grant execute on function public.add_milestone_for_all(text) to authenticated;
grant execute on function public.rename_milestone_for_all(text, text) to authenticated;
grant execute on function public.delete_milestone_for_all(text) to authenticated;

-- ---------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------

alter table public.profiles        enable row level security;
alter table public.role_whitelist  enable row level security;
alter table public.global_settings enable row level security;
alter table public.milestones      enable row level security;
alter table public.messages        enable row level security;
alter table public.notifications   enable row level security;

-- profiles: lihat diri sendiri; staff melihat semua; mahasiswa boleh melihat profil staff
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or public.is_staff()
    or (approved and role in ('lecturer', 'coordinator') and public.app_role() is not null)
  );

-- pengguna mengubah profilnya sendiri (kolom role/approved/email dijaga trigger);
-- Coordinator boleh mengubah profil siapa pun (mengatur role & persetujuan)
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists profiles_update_coordinator on public.profiles;
create policy profiles_update_coordinator on public.profiles for update to authenticated
  using (public.is_coordinator()) with check (public.is_coordinator());

-- role_whitelist: hanya Coordinator
drop policy if exists whitelist_all_coordinator on public.role_whitelist;
create policy whitelist_all_coordinator on public.role_whitelist for all to authenticated
  using (public.is_coordinator()) with check (public.is_coordinator());

-- global_settings: semua orang boleh membaca (agar halaman login ikut bertema);
-- hanya Coordinator yang boleh mengubah
drop policy if exists settings_select on public.global_settings;
create policy settings_select on public.global_settings for select to anon, authenticated
  using (true);

drop policy if exists settings_update_coordinator on public.global_settings;
create policy settings_update_coordinator on public.global_settings for update to authenticated
  using (public.is_coordinator()) with check (public.is_coordinator());

-- milestones: mahasiswa hanya miliknya; staff semuanya.
-- (INSERT/DELETE hanya lewat fungsi Coordinator di atas, tanpa policy langsung.)
drop policy if exists milestones_select on public.milestones;
create policy milestones_select on public.milestones for select to authenticated
  using ((student_id = auth.uid() and public.app_role() is not null) or public.is_staff());

drop policy if exists milestones_update on public.milestones;
create policy milestones_update on public.milestones for update to authenticated
  using ((student_id = auth.uid() and public.app_role() is not null) or public.is_staff())
  with check ((student_id = auth.uid() and public.app_role() is not null) or public.is_staff());

-- messages: baca/kirim di thread milik sendiri; staff di semua thread
drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.milestones m
      where m.id = messages.milestone_id and m.student_id = auth.uid()
    )
  );

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and kind = 'chat'
    and (
      public.is_staff()
      or exists (
        select 1 from public.milestones m
        where m.id = milestone_id and m.student_id = auth.uid()
      )
    )
  );

-- notifications: hanya milik sendiri (dibuat oleh trigger, bukan klien)
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid());

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists notifications_delete on public.notifications;
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- 6b. HAK AKSES TABEL (GRANT)
--     Proyek Supabase baru tidak selalu memberi hak otomatis ke role anon/authenticated.
--     Tanpa ini muncul error "permission denied for table ...". RLS di atas tetap
--     yang membatasi baris mana yang boleh diakses.
-- ---------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

grant select on public.global_settings to anon;
grant select, update on public.global_settings to authenticated;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.role_whitelist to authenticated;
grant select, update on public.milestones to authenticated;
grant select, insert on public.messages to authenticated;
grant select, update, delete on public.notifications to authenticated;

grant execute on function public.app_role() to anon, authenticated;
grant execute on function public.is_coordinator() to anon, authenticated;
grant execute on function public.is_staff() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. REALTIME
-- ---------------------------------------------------------------------

alter table public.milestones      replica identity full;
alter table public.messages        replica identity full;
alter table public.notifications   replica identity full;
alter table public.profiles        replica identity full;

do $$
declare t text;
begin
  foreach t in array array[
    'messages', 'notifications', 'milestones', 'global_settings', 'profiles', 'role_whitelist'
  ] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then
      null; -- sudah terdaftar
    end;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 7b. PENYESUAIAN UNTUK DATABASE YANG SUDAH TERPASANG (aman dijalankan ulang)
-- ---------------------------------------------------------------------

-- (dihapus pada pengetatan keamanan) approved kini default false; lihat bagian 7e

-- Aktifkan akun lama yang sempat tertahan "menunggu persetujuan"
-- (trigger otomatis membuatkan daftar tahapan untuk mereka).
-- (dihapus pada pengetatan keamanan) akun lama TIDAK lagi otomatis disetujui ulang saat skema dijalankan ulang

-- ---------------------------------------------------------------------
-- 7c. ETALASE PUBLIK (Guest / pengunjung tanpa login)
--     Guest TIDAK diberi akses ke tabel apa pun. Mereka hanya boleh memanggil satu
--     fungsi yang mengembalikan data ringkas & aman: nama, NIM, judul, review singkat,
--     serta progres agregat. Nilai, link Drive, catatan revisi, chat, notifikasi,
--     email, dan status per-bab TIDAK ikut keluar.
-- ---------------------------------------------------------------------

alter table public.profiles add column if not exists thesis_summary text;

create or replace function public.get_public_showcase()
returns table (
  id                  uuid,
  full_name           text,
  nim_or_nip          text,
  role                text,
  thesis_title        text,
  thesis_summary      text,
  total_milestones    integer,
  approved_milestones integer,
  current_stage       text
)
language sql stable security definer set search_path = public as $$
  select
    p.id,
    coalesce(nullif(trim(p.full_name), ''), 'Tanpa nama'),
    p.nim_or_nip,
    p.role,
    p.thesis_title,
    p.thesis_summary,
    (select count(*)::integer from public.milestones m where m.student_id = p.id),
    (select count(*)::integer from public.milestones m where m.student_id = p.id and m.status = 'approved'),
    (select m.title from public.milestones m
      where m.student_id = p.id and m.status <> 'approved'
      order by m.order_index limit 1)
  from public.profiles p
  where p.approved and p.role in ('student', 'coordinator')
  order by (p.role = 'coordinator') desc, p.full_name
$$;

revoke all on function public.get_public_showcase() from public;
grant execute on function public.get_public_showcase() to anon, authenticated;

-- Kunci tabel sensitif dari anon (RLS sudah memblokir baris; ini lapisan kedua)
revoke all on public.profiles       from anon;
revoke all on public.role_whitelist from anon;
revoke all on public.milestones     from anon;
revoke all on public.messages       from anon;
revoke all on public.notifications  from anon;

-- =====================================================================
--  7d. TAHAP 3 - Kalender & booking bimbingan, outbox notifikasi, hardening
--  (Untuk database yang sudah terpasang cukup jalankan supabase/patch-tahap3.sql)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 7d-1. Kolom notifikasi baru: jenis (kind) & tautan ke agenda (event_id)
-- ---------------------------------------------------------------------
alter table public.notifications add column if not exists kind text not null default 'info';
alter table public.notifications add column if not exists event_id uuid;

-- ---------------------------------------------------------------------
-- 7d-2. Tabel kalender
--   category: deadline_ta (merah) | jadwal_bimbingan (biru) | tugas_kuliah (kuning)
--   student_id NULL = agenda umum (terlihat semua pengguna aktif)
--   status: dipakai untuk booking bimbingan (pending -> approved / rejected);
--           agenda lain selalu 'approved'.
-- ---------------------------------------------------------------------
create table if not exists public.calendar_events (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (char_length(btrim(title)) between 1 and 160),
  description   text check (description is null or char_length(description) <= 1000),
  category      text not null check (category in ('deadline_ta', 'jadwal_bimbingan', 'tugas_kuliah')),
  start_at      timestamptz not null,
  end_at        timestamptz,
  student_id    uuid references public.profiles(id) on delete cascade,
  created_by    uuid references public.profiles(id) on delete set null,
  status        text not null default 'approved' check (status in ('pending', 'approved', 'rejected')),
  response_note text check (response_note is null or char_length(response_note) <= 300),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (end_at is null or end_at >= start_at)
);

do $$
begin
  alter table public.notifications
    add constraint notifications_event_fk
    foreign key (event_id) references public.calendar_events(id) on delete set null;
exception when duplicate_object then
  null;
end $$;

-- Indeks
create index if not exists calendar_events_start_idx   on public.calendar_events (start_at);
create index if not exists calendar_events_student_idx on public.calendar_events (student_id, start_at);
create index if not exists calendar_events_pending_idx on public.calendar_events (start_at) where status = 'pending';
create index if not exists calendar_events_global_idx  on public.calendar_events (category, start_at) where student_id is null;
create index if not exists notifications_unread_idx    on public.notifications (user_id, created_at desc) where not is_read;
create index if not exists notifications_event_idx     on public.notifications (event_id) where event_id is not null;
create index if not exists messages_sender_idx         on public.messages (sender_id);
create index if not exists profiles_role_idx           on public.profiles (role) where approved;
create index if not exists profiles_email_lower_idx    on public.profiles (lower(email));
create index if not exists whitelist_email_lower_idx   on public.role_whitelist (lower(email));

-- ---------------------------------------------------------------------
-- 7d-3. Notifikasi: fungsi pembuat notifikasi dengan jenis & tautan agenda
--       (fungsi internal; dipanggil trigger saja — TIDAK boleh dipanggil klien)
-- ---------------------------------------------------------------------
drop function if exists public.push_notification(uuid, text, text, uuid);
drop function if exists public.notify_lecturers(text, text, uuid);

create or replace function public.push_notification(
  p_user uuid, p_title text, p_message text, p_milestone uuid,
  p_kind text default 'info', p_event uuid default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  -- gabungkan notifikasi yang berdekatan (<2 dtk) untuk entitas yang sama agar tidak ganda
  if exists (
    select 1 from public.notifications n
    where n.user_id = p_user
      and n.milestone_id is not distinct from p_milestone
      and n.event_id is not distinct from p_event
      and not n.is_read
      and n.created_at > now() - interval '2 seconds'
  ) then
    return;
  end if;
  insert into public.notifications (user_id, title, message, milestone_id, kind, event_id)
  values (p_user, p_title, p_message, p_milestone, coalesce(p_kind, 'info'), p_event);
end $$;

create or replace function public.notify_lecturers(
  p_title text, p_message text, p_milestone uuid,
  p_kind text default 'info', p_event uuid default null
) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from public.profiles where role = 'lecturer' and approved loop
    perform public.push_notification(r.id, p_title, p_message, p_milestone, p_kind, p_event);
  end loop;
end $$;

-- Perubahan status / nilai tahapan -> pesan sistem + notifikasi (kini dengan jenis)
create or replace function public.on_milestone_change()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  actor_name text;
  student_name text;
begin
  select full_name into actor_name from public.profiles where id = actor;
  actor_name := coalesce(actor_name, 'Sistem');
  select full_name into student_name from public.profiles where id = new.student_id;
  student_name := coalesce(student_name, 'Mahasiswa');

  if new.status is distinct from old.status then
    if new.status = 'pending_review' then
      insert into public.messages (milestone_id, sender_id, content, kind)
      values (new.id, actor, student_name || ' mengumpulkan berkas — status: Menunggu Review', 'system');
      perform public.notify_lecturers('Berkas baru', student_name || ' mengumpulkan ' || new.title, new.id, 'submission');

    elsif new.status = 'revision' then
      insert into public.messages (milestone_id, sender_id, content, kind)
      values (new.id, actor, actor_name || ' meminta revisi', 'system');
      if actor is distinct from new.student_id then
        perform public.push_notification(new.student_id, 'Perlu revisi', actor_name || ' meminta revisi ' || new.title, new.id, 'revision');
      end if;

    elsif new.status = 'approved' then
      insert into public.messages (milestone_id, sender_id, content, kind)
      values (new.id, actor, actor_name || ' meng-ACC tahap ini', 'system');
      if actor is distinct from new.student_id then
        perform public.push_notification(new.student_id, 'Tahap di-ACC', actor_name || ' meng-ACC ' || new.title, new.id, 'approved');
      end if;
    end if;
  end if;

  if new.score is distinct from old.score and new.score is not null then
    insert into public.messages (milestone_id, sender_id, content, kind)
    values (new.id, actor, 'Nilai ' || new.score || ' diberikan', 'system');
    if actor is distinct from new.student_id then
      perform public.push_notification(new.student_id, 'Nilai baru', actor_name || ' memberi nilai ' || new.score || ' untuk ' || new.title, new.id, 'grade');
    end if;
  end if;

  return new;
end $$;

-- Pesan chat baru -> notifikasi ke lawan bicara (kini dengan jenis)
create or replace function public.on_message_insert()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m public.milestones%rowtype;
  sender_name text;
  student_name text;
begin
  if new.kind <> 'chat' then return new; end if;
  select * into m from public.milestones where id = new.milestone_id;
  select full_name into sender_name from public.profiles where id = new.sender_id;
  sender_name := coalesce(sender_name, 'Seseorang');

  if new.sender_id = m.student_id then
    select full_name into student_name from public.profiles where id = m.student_id;
    perform public.notify_lecturers(
      'Pesan baru', coalesce(student_name, 'Mahasiswa') || ' membalas diskusi ' || m.title, m.id, 'chat');
  else
    perform public.push_notification(
      m.student_id, 'Komentar baru', sender_name || ' mengirim komentar di ' || m.title, m.id, 'chat');
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 7d-4. Kalender: penjaga data (guard) & notifikasi
-- ---------------------------------------------------------------------

-- Aturan:
--  * Mahasiswa hanya membuat agenda untuk dirinya; booking bimbingan SELALU 'pending'.
--  * Mahasiswa tidak bisa mengubah status/kategori/pemilik/catatan; booking yang sudah diproses
--    tidak bisa diubah waktunya (batalkan lalu ajukan ulang).
--  * Dosen/Coordinator menyetujui (approved) atau menolak (rejected) booking; tidak boleh
--    menyetujui booking miliknya sendiri; jadwal approved tidak boleh bentrok.
create or replace function public.calendar_guard()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r text := public.app_role();
  uid uuid := auth.uid();
begin
  new.updated_at := now();
  if uid is null then return new; end if;  -- SQL Editor / service role
  if r is null then raise exception 'Akun belum aktif.'; end if;

  new.title := btrim(new.title);
  if new.end_at is not null and new.end_at < new.start_at then
    raise exception 'Waktu selesai harus setelah waktu mulai.';
  end if;

  if tg_op = 'INSERT' then
    new.created_by := uid;
    new.response_note := null;
    if r = 'student' then new.student_id := uid; end if;

    if new.category = 'jadwal_bimbingan' and new.student_id is not distinct from uid then
      new.status := 'pending';        -- pengajuan sendiri selalu menunggu persetujuan
    else
      new.status := 'approved';       -- agenda lain / agenda yang dibuat dosen untuk mahasiswa
    end if;

    if new.category = 'jadwal_bimbingan' and new.start_at < now() then
      raise exception 'Jadwal bimbingan harus di masa depan.';
    end if;
  else
    new.created_by := old.created_by;
    if r = 'student' then
      if new.student_id is distinct from old.student_id
         or new.status is distinct from old.status
         or new.response_note is distinct from old.response_note
         or new.category is distinct from old.category then
        raise exception 'Mahasiswa tidak dapat mengubah status, kategori, atau pemilik agenda.';
      end if;
      if old.category = 'jadwal_bimbingan' and old.status <> 'pending'
         and (new.start_at is distinct from old.start_at or new.end_at is distinct from old.end_at) then
        raise exception 'Booking yang sudah diproses tidak dapat diubah. Batalkan lalu ajukan ulang.';
      end if;
    else
      if new.status is distinct from old.status
         and new.status in ('approved', 'rejected')
         and old.category = 'jadwal_bimbingan'
         and old.student_id is not distinct from uid then
        raise exception 'Anda tidak dapat menyetujui atau menolak booking Anda sendiri.';
      end if;
    end if;
  end if;

  -- Cegah bentrok dengan bimbingan yang sudah disetujui
  if new.category = 'jadwal_bimbingan'
     and new.status in ('pending', 'approved')
     and (tg_op = 'INSERT'
          or new.start_at is distinct from old.start_at
          or new.end_at is distinct from old.end_at
          or new.status is distinct from old.status)
     and exists (
       select 1 from public.calendar_events e
       where e.category = 'jadwal_bimbingan'
         and e.status = 'approved'
         and e.id <> new.id
         and tstzrange(e.start_at, coalesce(e.end_at, e.start_at + interval '1 hour'))
             && tstzrange(new.start_at, coalesce(new.end_at, new.start_at + interval '1 hour'))
     ) then
    raise exception 'Slot tersebut bentrok dengan bimbingan lain yang sudah disetujui.';
  end if;

  return new;
end $$;

drop trigger if exists a_calendar_guard on public.calendar_events;
create trigger a_calendar_guard
  before insert or update on public.calendar_events
  for each row execute function public.calendar_guard();

-- Notifikasi perubahan kalender / booking
create or replace function public.calendar_notify()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  e public.calendar_events%rowtype;
  student_name text;
  actor_name text;
  when_txt text;
  s record;
begin
  if tg_op = 'DELETE' then e := old; else e := new; end if;

  select full_name into student_name from public.profiles where id = e.student_id;
  select full_name into actor_name from public.profiles where id = actor;
  student_name := coalesce(student_name, 'Mahasiswa');
  actor_name := coalesce(actor_name, 'Sistem');
  when_txt := to_char(e.start_at at time zone 'Asia/Jakarta', 'DD Mon YYYY HH24.MI');

  if tg_op = 'INSERT' then
    if e.category = 'jadwal_bimbingan' and e.status = 'pending' then
      perform public.notify_lecturers('Booking bimbingan baru', student_name || ' mengajukan bimbingan ' || when_txt, null, 'booking_request', e.id);
    elsif e.student_id is not null and e.student_id is distinct from actor then
      perform public.push_notification(e.student_id, 'Agenda baru', actor_name || ' menambahkan "' || e.title || '" · ' || when_txt, null, 'schedule', e.id);
    elsif e.student_id is null then
      for s in select id from public.profiles where approved and role in ('student', 'coordinator') and id is distinct from actor loop
        perform public.push_notification(s.id, 'Agenda baru', '"' || e.title || '" · ' || when_txt, null, 'schedule', e.id);
      end loop;
    end if;

  elsif tg_op = 'UPDATE' then
    if new.category = 'jadwal_bimbingan' and old.status = 'pending' and new.status in ('approved', 'rejected') then
      if new.student_id is distinct from actor then
        perform public.push_notification(
          new.student_id,
          case when new.status = 'approved' then 'Booking disetujui' else 'Booking ditolak' end,
          actor_name || case when new.status = 'approved' then ' menyetujui' else ' menolak' end
            || ' bimbingan ' || when_txt
            || coalesce(' — ' || nullif(new.response_note, ''), ''),
          null,
          case when new.status = 'approved' then 'booking_approved' else 'booking_rejected' end,
          new.id);
      end if;
    elsif new.start_at is distinct from old.start_at and new.status <> 'rejected' then
      if new.student_id is null then
        for s in select id from public.profiles where approved and role in ('student', 'coordinator') and id is distinct from actor loop
          perform public.push_notification(s.id, 'Jadwal diubah', '"' || new.title || '" pindah ke ' || when_txt, null, 'schedule_change', new.id);
        end loop;
      elsif actor = new.student_id then
        perform public.notify_lecturers('Jadwal booking diubah', student_name || ' mengubah jadwal menjadi ' || when_txt, null, 'schedule_change', new.id);
      else
        perform public.push_notification(new.student_id, 'Jadwal diubah', actor_name || ' mengubah "' || new.title || '" menjadi ' || when_txt, null, 'schedule_change', new.id);
      end if;
    end if;

  elsif tg_op = 'DELETE' then
    if old.category = 'jadwal_bimbingan' and old.student_id is not null
       and actor = old.student_id and old.status in ('pending', 'approved') then
      perform public.notify_lecturers('Booking dibatalkan', student_name || ' membatalkan bimbingan ' || when_txt, null, 'booking_cancelled', null);
    elsif old.student_id is not null and actor is distinct from old.student_id then
      perform public.push_notification(old.student_id, 'Agenda dibatalkan', actor_name || ' membatalkan "' || old.title || '" (' || when_txt || ')', null, 'schedule_change', null);
    end if;
  end if;

  return null;
end $$;

drop trigger if exists calendar_notify on public.calendar_events;
create trigger calendar_notify
  after insert or update or delete on public.calendar_events
  for each row execute function public.calendar_notify();

-- ---------------------------------------------------------------------
-- 7d-5. Outbox notifikasi (hook email / WhatsApp / webhook di masa depan)
--       Hanya notifikasi PENTING yang masuk, dengan dedupe per jam & batas per pengguna
--       agar tidak spam. Tabel ini TIDAK dapat diakses klien; hanya service role
--       (mis. Edge Function) yang membacanya.
-- ---------------------------------------------------------------------
create table if not exists public.notification_outbox (
  id              uuid primary key default gen_random_uuid(),
  notification_id uuid references public.notifications(id) on delete set null,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  kind            text not null,
  channel         text not null default 'any',
  payload         jsonb not null,
  dedupe_key      text not null unique,
  status          text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  attempts        integer not null default 0,
  last_error      text,
  created_at      timestamptz not null default now(),
  processed_at    timestamptz
);
create index if not exists notification_outbox_pending_idx on public.notification_outbox (created_at) where status = 'pending';
create index if not exists notification_outbox_user_idx    on public.notification_outbox (user_id, created_at desc);

alter table public.notification_outbox enable row level security;   -- tanpa policy = terkunci untuk klien
revoke all on public.notification_outbox from anon, authenticated;

create or replace function public.enqueue_notification_outbox()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  recent integer;
  hourly_cap constant integer := 6;   -- maksimum item aktif per pengguna per jam
begin
  if new.kind not in ('revision', 'approved', 'booking_request', 'booking_approved',
                      'booking_rejected', 'booking_cancelled', 'schedule_change') then
    return new;
  end if;

  select count(*) into recent
  from public.notification_outbox
  where user_id = new.user_id and created_at > now() - interval '1 hour' and status <> 'skipped';

  insert into public.notification_outbox (notification_id, user_id, kind, payload, dedupe_key, status)
  values (
    new.id, new.user_id, new.kind,
    jsonb_build_object(
      'title', new.title, 'message', new.message, 'kind', new.kind,
      'milestone_id', new.milestone_id, 'event_id', new.event_id,
      'created_at', new.created_at
    ),
    new.user_id::text || ':' || new.kind || ':' || coalesce(new.event_id::text, new.milestone_id::text, '-')
      || ':' || to_char(now(), 'YYYYMMDDHH24'),
    case when recent >= hourly_cap then 'skipped' else 'pending' end
  )
  on conflict (dedupe_key) do nothing;

  return new;
end $$;

drop trigger if exists enqueue_notification_outbox on public.notifications;
create trigger enqueue_notification_outbox
  after insert on public.notifications
  for each row execute function public.enqueue_notification_outbox();

-- ---------------------------------------------------------------------
-- 7d-6. RLS & hak akses kalender
-- ---------------------------------------------------------------------
alter table public.calendar_events enable row level security;

drop policy if exists calendar_select on public.calendar_events;
create policy calendar_select on public.calendar_events for select to authenticated
  using (
    public.is_staff()
    or (public.app_role() is not null and (student_id = auth.uid() or student_id is null))
  );

drop policy if exists calendar_insert on public.calendar_events;
create policy calendar_insert on public.calendar_events for insert to authenticated
  with check (
    public.app_role() is not null
    and (public.is_staff() or student_id = auth.uid())
  );

drop policy if exists calendar_update on public.calendar_events;
create policy calendar_update on public.calendar_events for update to authenticated
  using (public.app_role() is not null and (public.is_staff() or student_id = auth.uid()))
  with check (public.app_role() is not null and (public.is_staff() or student_id = auth.uid()));

drop policy if exists calendar_delete on public.calendar_events;
create policy calendar_delete on public.calendar_events for delete to authenticated
  using (public.app_role() is not null and (public.is_staff() or student_id = auth.uid()));

revoke all on public.calendar_events from anon;
grant select, insert, update, delete on public.calendar_events to authenticated;

-- Guest: hanya tenggat TA umum (tanpa data pribadi) lewat fungsi khusus
create or replace function public.get_public_agenda()
returns table (title text, category text, start_at timestamptz, end_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.title, e.category, e.start_at, e.end_at
  from public.calendar_events e
  where e.student_id is null
    and e.category = 'deadline_ta'
    and e.status = 'approved'
    and e.start_at >= now() - interval '1 day'
  order by e.start_at
  limit 8
$$;

revoke all on function public.get_public_agenda() from public;
grant execute on function public.get_public_agenda() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 7d-7. Hardening
-- ---------------------------------------------------------------------

-- (a) Fungsi internal TIDAK boleh dipanggil lewat API (/rest/v1/rpc/...) — mencegah pemalsuan notifikasi
revoke all on function public.push_notification(uuid, text, text, uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.notify_lecturers(text, text, uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.seed_milestones_for(uuid) from public, anon, authenticated;
revoke all on function public.calendar_guard() from public, anon, authenticated;
revoke all on function public.calendar_notify() from public, anon, authenticated;
revoke all on function public.enqueue_notification_outbox() from public, anon, authenticated;
revoke all on function public.on_milestone_change() from public, anon, authenticated;
revoke all on function public.on_message_insert() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.apply_whitelist() from public, anon, authenticated;
revoke all on function public.guard_profile_update() from public, anon, authenticated;
revoke all on function public.guard_milestone_update() from public, anon, authenticated;
revoke all on function public.on_profile_ready() from public, anon, authenticated;
revoke all on function public.touch_global_settings() from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- (b) Batasi kolom yang boleh diubah klien
revoke update on public.notifications from authenticated;
grant update (is_read) on public.notifications to authenticated;

revoke update on public.profiles from authenticated;
grant update (full_name, nim_or_nip, thesis_title, thesis_summary, avatar_url, role, approved)
  on public.profiles to authenticated;   -- role/approved tetap dijaga trigger (hanya Coordinator)

-- (c) Pemetaan peran dari whitelist: hak lebih tinggi (dosen/coordinator) HANYA untuk login lewat
--     penyedia terverifikasi (Google). Pendaftar email+password dengan email yang sama tetap 'student'
--     sampai Coordinator menaikkan perannya secara sadar lewat Kelola Pengguna. Ini mencegah orang lain
--     "mengklaim" email dosen/coordinator sebelum pemiliknya mendaftar.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  wl public.role_whitelist%rowtype;
  provider text := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
  assigned text := 'student';
begin
  select * into wl from public.role_whitelist where lower(email) = lower(new.email);

  if wl.email is not null then
    if wl.role = 'student'
       or (provider <> 'email'
           and (new.email_confirmed_at is not null
                or coalesce(new.raw_user_meta_data ->> 'email_verified', 'false') = 'true')) then
      assigned := wl.role;
    end if;
  end if;

  insert into public.profiles (id, full_name, nim_or_nip, email, role, avatar_url, approved)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      wl.full_name,
      split_part(new.email, '@', 1)
    ),
    coalesce(nullif(new.raw_user_meta_data ->> 'nim_or_nip', ''), wl.nim_or_nip),
    new.email,
    assigned,
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'),
    true
  );
  return new;
end $$;

create or replace function public.apply_whitelist()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles p
     set role = new.role,
         approved = true,
         full_name = coalesce(nullif(p.full_name, ''), new.full_name),
         nim_or_nip = coalesce(p.nim_or_nip, new.nim_or_nip)
   where lower(p.email) = lower(new.email)
     and (
       new.role = 'student'
       or exists (select 1 from auth.identities i where i.user_id = p.id and i.provider <> 'email')
     );
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 7d-8. Realtime untuk kalender (messages & notifications sudah aktif sebelumnya)
-- ---------------------------------------------------------------------
alter table public.calendar_events replica identity full;

do $$
begin
  execute 'alter publication supabase_realtime add table public.calendar_events';
exception when duplicate_object then
  null;
end $$;

-- =====================================================================
--  7e. PENGETATAN KEAMANAN - pendaftaran perlu persetujuan, validasi data, pembatas laju
--  (Untuk database yang sudah terpasang cukup jalankan supabase/patch-security.sql,
--   lalu buktikan dengan supabase/verify-security.sql)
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

-- ---------------------------------------------------------------------
-- 8. LANGKAH SETELAH MENJALANKAN SKRIP INI  (jalankan SEKALI, pisah dari skrip)
-- ---------------------------------------------------------------------
-- a) Jadikan akun Anda sebagai Coordinator.
--    - Jika BELUM mendaftar di aplikasi, jalankan ini lalu daftar dengan email tsb:
--
--      insert into public.role_whitelist (email, role, full_name)
--      values ('EMAIL_ANDA@gmail.com', 'coordinator', 'Ryan');
--
--    - Jika SUDAH mendaftar, jalankan ini:
--
--      update public.profiles
--         set role = 'coordinator', approved = true
--       where lower(email) = lower('EMAIL_ANDA@gmail.com');
--
-- b) Pak Sutopo & teman-teman cukup mendaftar sendiri di /login (otomatis 'student').
--    Login sebagai Coordinator > tab "Kelola Pengguna" > ubah role akun Pak Sutopo
--    menjadi 'Dosen Pembimbing' lewat dropdown.
