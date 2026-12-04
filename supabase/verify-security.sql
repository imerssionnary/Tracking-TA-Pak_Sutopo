-- =====================================================================
--  VERIFIKASI KEAMANAN — buktikan bahwa penjagaan RLS/role benar-benar bekerja
--
--  CARA PAKAI: Supabase Dashboard > SQL Editor > New query, tempel SELURUH file ini, Run.
--  Hasil: satu tabel berisi tiap pengujian dan statusnya.
--
--  AMAN: skrip ini TIDAK mengubah data. Setiap percobaan menulis dijalankan di dalam sub-transaksi
--  yang selalu dibatalkan (rollback), dan semua objek bantu hanya ada di sesi ini (pg_temp).
--
--  Cara kerja: mensimulasikan permintaan dari klien nyata dengan menyetel role database
--  (anon / authenticated) dan klaim JWT (sub = id pengguna), persis seperti yang dilihat RLS.
--  Butuh minimal 1 akun mahasiswa aktif. Pengujian yang butuh akun lain (mahasiswa kedua, dosen)
--  dilewati otomatis bila akunnya belum ada.
--
--  Arti status:  AMAN = penjagaan bekerja · BAHAYA = ada celah, JANGAN diabaikan ·
--                OK/PERIKSA = pemeriksaan positif · INFO = informasi · LEWAT = dilewati
-- =====================================================================

drop table if exists pg_temp.sec_results;
create temp table sec_results (ord serial, pengujian text, harapan text, hasil text, status text);

-- Menjalankan satu pernyataan SQL sebagai pengguna tertentu lalu SELALU membatalkannya.
create or replace function pg_temp.sec_try(p_sub uuid, p_role text, p_sql text)
returns text
language plpgsql as $$
declare
  cnt bigint;
  outcome text;
begin
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', p_sub, 'role', p_role)::text, true);
    execute format('set local role %I', p_role);
    execute p_sql;
    get diagnostics cnt = row_count;
    outcome := 'DIIZINKAN (baris terpengaruh/terbaca: ' || cnt || ')';
    raise exception 'sec_try_rollback';
  exception when others then
    if sqlerrm <> 'sec_try_rollback' then
      outcome := 'DITOLAK: ' || left(sqlerrm, 110);
    end if;
  end;
  return outcome;
end $$;

-- expect: deny  = harus ditolak/ditegakkan error
--         zero  = harus ditolak ATAU tidak mengenai/membaca satu baris pun
--         allow = harus diizinkan (pemeriksaan positif)
--         info  = hanya informasi
create or replace function pg_temp.sec_run(p_label text, p_sub uuid, p_role text, p_sql text, p_expect text)
returns void
language plpgsql as $$
declare
  o text;
  st text;
begin
  o := pg_temp.sec_try(p_sub, p_role, p_sql);
  st := case p_expect
    when 'deny'  then case when o like 'DITOLAK%' then 'AMAN' else 'BAHAYA' end
    when 'zero'  then case when o like 'DITOLAK%' or o like '%terbaca: 0)' then 'AMAN' else 'BAHAYA' end
    when 'allow' then case when o like 'DIIZINKAN%' then 'OK' else 'PERIKSA' end
    else 'INFO'
  end;
  insert into pg_temp.sec_results (pengujian, harapan, hasil, status) values (p_label, p_expect, o, st);
end $$;

do $$
declare
  s uuid;   -- mahasiswa A
  t uuid;   -- mahasiswa B (opsional)
  c uuid;   -- coordinator
  l uuid;   -- dosen (opsional)
  mo uuid;  -- milestone milik B
  x uuid := '00000000-0000-4000-8000-000000000001'; -- akun asing / belum punya profil aktif
  n_coord integer;
begin
  select id into s from public.profiles where role = 'student' and approved order by created_at limit 1;
  select id into t from public.profiles where role = 'student' and approved and id <> s order by created_at limit 1;
  select id into c from public.profiles where role = 'coordinator' and approved order by created_at limit 1;
  select id into l from public.profiles where role = 'lecturer' and approved order by created_at limit 1;
  select count(*) into n_coord from public.profiles where role = 'coordinator' and approved;
  if t is not null then select id into mo from public.milestones where student_id = t limit 1; end if;

  insert into pg_temp.sec_results (pengujian, harapan, hasil, status) values
    ('Akun yang dipakai untuk simulasi', 'info',
     format('mahasiswa A=%s | mahasiswa B=%s | coordinator=%s | dosen=%s',
            coalesce(s::text, 'TIDAK ADA'), coalesce(t::text, 'tidak ada'), coalesce(c::text, 'TIDAK ADA'), coalesce(l::text, 'tidak ada')),
     'INFO');

  -- ===== A. MAHASISWA (authenticated, sub = A) =====
  if s is not null then
    perform pg_temp.sec_run('Mahasiswa menaikkan role sendiri menjadi coordinator', s, 'authenticated',
      format('update public.profiles set role = ''coordinator'' where id = %L', s), 'deny');
    perform pg_temp.sec_run('Mahasiswa menonaktifkan/mengubah status approved', s, 'authenticated',
      format('update public.profiles set approved = false where id = %L', s), 'deny');
    perform pg_temp.sec_run('Mahasiswa mengubah email profil', s, 'authenticated',
      format('update public.profiles set email = ''x@example.com'' where id = %L', s), 'deny');
    perform pg_temp.sec_run('Mahasiswa menulis judul TA terlalu panjang (>250)', s, 'authenticated',
      format('update public.profiles set thesis_title = repeat(''x'', 300) where id = %L', s), 'deny');
    perform pg_temp.sec_run('Mahasiswa memasang avatar_url non-https', s, 'authenticated',
      format('update public.profiles set avatar_url = ''javascript:alert(1)'' where id = %L', s), 'deny');
    perform pg_temp.sec_run('Mahasiswa membaca profil orang lain', s, 'authenticated',
      format('select 1 from public.profiles where id <> %L', s), 'zero');
    perform pg_temp.sec_run('Mahasiswa membaca email/NIP dosen & coordinator (profil staf)', s, 'authenticated',
      'select 1 from public.profiles where role in (''lecturer'', ''coordinator'')', 'zero');
    perform pg_temp.sec_run('Mahasiswa membaca tahapan (milestone) mahasiswa lain', s, 'authenticated',
      format('select 1 from public.milestones where student_id <> %L', s), 'zero');
    perform pg_temp.sec_run('Mahasiswa membaca chat thread mahasiswa lain', s, 'authenticated',
      format('select 1 from public.messages m join public.milestones ms on ms.id = m.milestone_id where ms.student_id <> %L', s), 'zero');
    perform pg_temp.sec_run('Mahasiswa mengubah milestone mahasiswa lain', s, 'authenticated',
      format('update public.milestones set drive_link = ''https://contoh.example/x'' where student_id <> %L', s), 'zero');
    perform pg_temp.sec_run('Mahasiswa mengisi nilai (score) sendiri', s, 'authenticated',
      format('update public.milestones set score = 100 where student_id = %L', s), 'deny');
    perform pg_temp.sec_run('Mahasiswa meng-ACC tahapnya sendiri', s, 'authenticated',
      format('update public.milestones set status = ''approved'' where student_id = %L', s), 'deny');
    perform pg_temp.sec_run('Mahasiswa memasang drive_link non-http', s, 'authenticated',
      format('update public.milestones set drive_link = ''javascript:alert(1)'' where student_id = %L', s), 'deny');
    perform pg_temp.sec_run('Mahasiswa mengirim notifikasi ke pengguna lain', s, 'authenticated',
      format('insert into public.notifications (user_id, title, message) values (%L, ''uji'', ''uji'')', coalesce(c, s)), 'deny');
    perform pg_temp.sec_run('Mahasiswa memanggil fungsi internal push_notification', s, 'authenticated',
      format('select public.push_notification(%L, ''uji'', ''uji'', null)', coalesce(c, s)), 'deny');
    perform pg_temp.sec_run('Mahasiswa memanggil add_milestone_for_all (khusus Coordinator)', s, 'authenticated',
      'select public.add_milestone_for_all(''Uji'')', 'deny');
    perform pg_temp.sec_run('Mahasiswa memanggil delete_user_account (khusus Coordinator)', s, 'authenticated',
      format('select public.delete_user_account(%L)', coalesce(t, c)), 'deny');
    perform pg_temp.sec_run('Mahasiswa menghapus baris profil', s, 'authenticated',
      format('delete from public.profiles where id = %L', coalesce(t, s)), 'deny');
    perform pg_temp.sec_run('Mahasiswa mengubah tema global', s, 'authenticated',
      'update public.global_settings set accent_color = ''#FF0000'' where id = 1', 'zero');
    perform pg_temp.sec_run('Mahasiswa membaca daftar whitelist', s, 'authenticated',
      'select 1 from public.role_whitelist', 'zero');
    perform pg_temp.sec_run('Mahasiswa membaca antrean outbox notifikasi', s, 'authenticated',
      'select 1 from public.notification_outbox', 'deny');
    perform pg_temp.sec_run('Mahasiswa membaca agenda pribadi mahasiswa lain', s, 'authenticated',
      format('select 1 from public.calendar_events where student_id is not null and student_id <> %L', s), 'zero');
    perform pg_temp.sec_run('Mahasiswa membuat agenda atas nama orang lain (harus dipaksa jadi miliknya)', s, 'authenticated',
      format('with ins as (insert into public.calendar_events (title, category, start_at, student_id) values (''uji'', ''tugas_kuliah'', now() + interval ''1 day'', %L) returning student_id) select 1 from ins where student_id <> %L',
             coalesce(t, c, s), s), 'zero');
    perform pg_temp.sec_run('Booking bimbingan mahasiswa dipaksa berstatus pending (bukan approved)', s, 'authenticated',
      format('with ins as (insert into public.calendar_events (title, category, start_at, student_id, status) values (''uji'', ''jadwal_bimbingan'', now() + interval ''40 days'', %L, ''approved'') returning status) select 1 from ins where status <> ''pending''', s), 'zero');
    perform pg_temp.sec_run('Mahasiswa memanggil get_staff_directory (hanya nama, positif)', s, 'authenticated',
      'select * from public.get_staff_directory()', 'allow');
    perform pg_temp.sec_run('Mahasiswa membaca milestone sendiri (positif)', s, 'authenticated',
      format('select 1 from public.milestones where student_id = %L', s), 'allow');

    if mo is not null then
      perform pg_temp.sec_run('Mahasiswa A menulis chat di thread mahasiswa B', s, 'authenticated',
        format('insert into public.messages (milestone_id, sender_id, content) values (%L, %L, ''uji'')', mo, s), 'deny');
    else
      insert into pg_temp.sec_results (pengujian, harapan, hasil, status)
        values ('Mahasiswa A menulis chat di thread mahasiswa B', 'deny', 'dilewati: belum ada mahasiswa kedua', 'LEWAT');
    end if;
  else
    insert into pg_temp.sec_results (pengujian, harapan, hasil, status)
      values ('Pengujian mahasiswa', 'info', 'dilewati: belum ada mahasiswa aktif', 'LEWAT');
  end if;

  -- ===== B. AKUN ASING / BELUM DISETUJUI (login valid tetapi tanpa profil aktif) =====
  perform pg_temp.sec_run('Akun asing membaca profil', x, 'authenticated', 'select 1 from public.profiles', 'zero');
  perform pg_temp.sec_run('Akun asing membaca milestone', x, 'authenticated', 'select 1 from public.milestones', 'zero');
  perform pg_temp.sec_run('Akun asing membaca chat', x, 'authenticated', 'select 1 from public.messages', 'zero');
  perform pg_temp.sec_run('Akun asing membaca agenda kalender', x, 'authenticated', 'select 1 from public.calendar_events', 'zero');
  perform pg_temp.sec_run('Akun asing membaca direktori staf', x, 'authenticated', 'select * from public.get_staff_directory()', 'zero');
  perform pg_temp.sec_run('Akun asing membuat agenda', x, 'authenticated',
    'insert into public.calendar_events (title, category, start_at, student_id) values (''uji'', ''tugas_kuliah'', now() + interval ''1 day'', null)', 'deny');

  -- ===== C. GUEST (anon) =====
  perform pg_temp.sec_run('Guest membaca tabel profiles', null, 'anon', 'select 1 from public.profiles', 'deny');
  perform pg_temp.sec_run('Guest membaca tabel milestones', null, 'anon', 'select 1 from public.milestones', 'deny');
  perform pg_temp.sec_run('Guest membaca tabel messages', null, 'anon', 'select 1 from public.messages', 'deny');
  perform pg_temp.sec_run('Guest membaca tabel notifications', null, 'anon', 'select 1 from public.notifications', 'deny');
  perform pg_temp.sec_run('Guest membaca tabel calendar_events', null, 'anon', 'select 1 from public.calendar_events', 'deny');
  perform pg_temp.sec_run('Guest membaca whitelist', null, 'anon', 'select 1 from public.role_whitelist', 'deny');
  perform pg_temp.sec_run('Guest membaca outbox notifikasi', null, 'anon', 'select 1 from public.notification_outbox', 'deny');
  perform pg_temp.sec_run('Guest memanggil push_notification', null, 'anon',
    'select public.push_notification(''00000000-0000-4000-8000-000000000001'', ''x'', ''x'', null)', 'deny');
  perform pg_temp.sec_run('Guest memanggil get_staff_directory', null, 'anon', 'select * from public.get_staff_directory()', 'deny');
  perform pg_temp.sec_run('Guest memanggil delete_user_account', null, 'anon',
    'select public.delete_user_account(''00000000-0000-4000-8000-000000000001'')', 'deny');
  perform pg_temp.sec_run('Guest membaca etalase publik (positif)', null, 'anon', 'select * from public.get_public_showcase()', 'allow');
  perform pg_temp.sec_run('Guest membaca tenggat publik (positif)', null, 'anon', 'select * from public.get_public_agenda()', 'allow');
  perform pg_temp.sec_run('Guest membaca tema global (positif)', null, 'anon', 'select 1 from public.global_settings', 'allow');

  -- ===== D. COORDINATOR =====
  if c is not null then
    perform pg_temp.sec_run('Coordinator melihat semua profil (positif)', c, 'authenticated', 'select 1 from public.profiles', 'allow');
    perform pg_temp.sec_run('Coordinator menghapus akunnya sendiri lewat delete_user_account', c, 'authenticated',
      format('select public.delete_user_account(%L)', c), 'deny');
    perform pg_temp.sec_run(
      case when n_coord = 1 then 'Coordinator menurunkan diri sendiri (satu-satunya coordinator)' else 'Coordinator menurunkan diri sendiri (ada coordinator lain: diizinkan, dibatalkan)' end,
      c, 'authenticated', format('update public.profiles set role = ''student'' where id = %L', c),
      case when n_coord = 1 then 'deny' else 'info' end);
  else
    insert into pg_temp.sec_results (pengujian, harapan, hasil, status)
      values ('Pengujian coordinator', 'info', 'dilewati: belum ada coordinator aktif', 'LEWAT');
  end if;

  -- ===== E. DOSEN =====
  if l is not null then
    perform pg_temp.sec_run('Dosen menaikkan role sendiri menjadi coordinator', l, 'authenticated',
      format('update public.profiles set role = ''coordinator'' where id = %L', l), 'deny');
    perform pg_temp.sec_run('Dosen mengubah link berkas milik mahasiswa', l, 'authenticated',
      'update public.milestones set drive_link = ''https://contoh.example/x''', 'deny');
    perform pg_temp.sec_run('Dosen mengubah tema global', l, 'authenticated',
      'update public.global_settings set accent_color = ''#FF0000'' where id = 1', 'zero');
    perform pg_temp.sec_run('Dosen memanggil add_milestone_for_all (khusus Coordinator)', l, 'authenticated',
      'select public.add_milestone_for_all(''Uji'')', 'deny');
    perform pg_temp.sec_run('Dosen membaca milestone mahasiswa (positif)', l, 'authenticated',
      'select 1 from public.milestones', 'allow');
  else
    insert into pg_temp.sec_results (pengujian, harapan, hasil, status)
      values ('Pengujian dosen', 'info', 'dilewati: belum ada akun dosen aktif', 'LEWAT');
  end if;

  -- ===== F. PENGATURAN & PENDAFTARAN =====
  insert into pg_temp.sec_results (pengujian, harapan, hasil, status)
    select 'Pendaftaran mandiri (open_registration)', 'info',
           case when open_registration then 'TERBUKA — pendaftar baru langsung aktif' else 'TERTUTUP — pendaftar baru menunggu persetujuan Coordinator (disarankan)' end,
           case when open_registration then 'PERIKSA' else 'AMAN' end
    from public.global_settings where id = 1;
end $$;

-- ===== RINGKASAN (hasil yang tampil di Supabase) =====
select ord, status, pengujian, harapan, hasil
from pg_temp.sec_results
order by case status when 'BAHAYA' then 0 when 'PERIKSA' then 1 else 2 end, ord;
