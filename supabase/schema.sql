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

alter table public.profiles alter column approved set default true;

-- Aktifkan akun lama yang sempat tertahan "menunggu persetujuan"
-- (trigger otomatis membuatkan daftar tahapan untuk mereka).
update public.profiles set approved = true where not approved;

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
