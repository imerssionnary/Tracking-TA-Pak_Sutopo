-- =====================================================================
--  TAHAP 3: Kalender & booking bimbingan, notifikasi lanjutan (outbox),
--  hardening keamanan.
--
--  CARA PAKAI (database yang SUDAH terpasang): Supabase Dashboard > SQL Editor >
--  New query, tempel SELURUH isi file ini, lalu Run. Aman dijalankan ulang.
--  (Isi yang sama sudah disertakan di supabase/schema.sql bagian 7d untuk instalasi baru.)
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
