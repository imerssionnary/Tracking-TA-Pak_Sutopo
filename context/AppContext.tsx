'use client';

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { DEFAULT_THEME, THEME_FIELDS } from '@/data/themes';
import { getBrowserClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { settingsToTheme, toMessage, toMilestoneView, toNotification, toStudent } from '@/lib/mappers';
import type {
  CalendarEventRow,
  DbCalendarCategory,
  DbRole,
  MessageRow,
  MilestoneRow,
  NotificationRow,
  ProfileRow,
  SettingsRow,
  WhitelistRow,
} from '@/types/database';
import type {
  AppNotification,
  Message,
  MilestoneTemplate,
  MilestoneView,
  Role,
  Student,
  ThemeColors,
} from '@/types';

const THEME_KEY = 'bimbingan-ta-theme-cache-v2';

export type CoordTab = 'monitor' | 'mine' | 'milestones' | 'users';
/** Bagian utama aplikasi setelah login */
export type Section = 'bimbingan' | 'kalender';

export interface NewEventInput {
  title: string;
  description: string;
  category: DbCalendarCategory;
  startAt: string;
  endAt: string | null;
  /** null = agenda umum (hanya dosen/coordinator); mahasiswa selalu untuk dirinya sendiri */
  studentId: string | null;
}
export type AppStatus = 'unconfigured' | 'loading' | 'signedout' | 'noprofile' | 'pending' | 'ready';

interface Focus {
  studentId: string | null;
  milestoneId: string | null;
}

interface ProfilePatch {
  full_name?: string;
  nim_or_nip?: string;
  thesis_title?: string;
  thesis_summary?: string;
}

interface AppContextValue {
  status: AppStatus;
  me: ProfileRow | null;
  userId: string;
  role: Role;
  signOut: () => Promise<void>;
  /** pesan bila sesi berakhir sendiri (bukan karena menekan Keluar); null bila tidak ada */
  sessionNotice: string | null;
  clearSessionNotice: () => void;

  students: Student[];
  templates: MilestoneTemplate[];
  milestonesFor: (studentId: string) => MilestoneView[];
  getMessages: (milestoneId: string) => Message[];

  focus: Focus;
  selectStudent: (studentId: string | null) => void;
  selectMilestone: (milestoneId: string) => void;
  closeThread: () => void;
  openThread: (studentId: string, milestoneId: string) => void;
  coordTab: CoordTab;
  setCoordTab: (tab: CoordTab) => void;

  notifications: AppNotification[];
  unreadCount: number;
  markNotificationRead: (id: string) => void;
  markAllRead: () => void;

  section: Section;
  setSection: (s: Section) => void;
  events: CalendarEventRow[];
  /** false bila tabel calendar_events belum ada di database (SQL Tahap 3 belum dijalankan) */
  calendarReady: boolean;
  pendingBookingCount: number;
  focusEventId: string | null;
  clearFocusEvent: () => void;
  openCalendarEvent: (eventId: string) => void;
  createEvent: (input: NewEventInput) => Promise<boolean>;
  respondBooking: (eventId: string, status: 'approved' | 'rejected', note: string) => Promise<boolean>;
  removeEvent: (eventId: string) => Promise<boolean>;

  submitStudentMessage: (milestoneId: string, text: string, link: string, submit: boolean) => Promise<boolean>;
  sendLecturerMessage: (milestoneId: string, text: string) => Promise<boolean>;
  saveGrade: (milestoneId: string, grade: number) => Promise<boolean>;
  requestRevision: (milestoneId: string, text: string) => Promise<boolean>;
  accMilestone: (milestoneId: string) => Promise<boolean>;

  addTemplate: (title: string) => Promise<boolean>;
  renameTemplate: (id: string, title: string) => Promise<boolean>;
  removeTemplate: (id: string) => Promise<boolean>;

  updateMyProfile: (patch: ProfilePatch) => Promise<boolean>;
  allProfiles: ProfileRow[];
  whitelist: WhitelistRow[];
  updateProfile: (id: string, patch: { role?: DbRole; approved?: boolean }) => Promise<boolean>;
  deleteUser: (id: string) => Promise<boolean>;
  addWhitelist: (email: string, role: DbRole, fullName: string) => Promise<boolean>;
  removeWhitelist: (email: string) => Promise<boolean>;

  /** true = pendaftar baru langsung aktif; false = menunggu persetujuan Coordinator (disarankan) */
  openRegistration: boolean;
  setRegistrationOpen: (open: boolean) => Promise<boolean>;

  theme: ThemeColors;
  themeName: string;
  setTheme: (theme: ThemeColors, name?: string) => void;
  setThemeColor: (key: keyof ThemeColors, value: string) => void;

  actionError: string | null;
  clearActionError: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

type Payload = RealtimePostgresChangesPayload<{ [key: string]: any }>; // eslint-disable-line @typescript-eslint/no-explicit-any

function upsertById<T extends { id: string }>(list: T[], row: T): T[] {
  return list.some((x) => x.id === row.id) ? list.map((x) => (x.id === row.id ? row : x)) : [...list, row];
}

function applyChange<T extends { id: string }>(setter: Dispatch<SetStateAction<T[]>>, p: Payload) {
  if (p.eventType === 'DELETE') {
    const id = (p.old as { id?: string }).id;
    if (id) setter((prev) => prev.filter((x) => x.id !== id));
  } else {
    const row = p.new as unknown as T;
    setter((prev) => upsertById(prev, row));
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [authChecked, setAuthChecked] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const hadSession = useRef(false); // pernah ada sesi → membedakan "sesi berakhir" dari kunjungan pertama
  const manualSignOut = useRef(false); // true saat pengguna sendiri menekan Keluar
  const [me, setMe] = useState<ProfileRow | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [milestoneRows, setMilestoneRows] = useState<MilestoneRow[]>([]);
  const [messageRows, setMessageRows] = useState<MessageRow[]>([]);
  const [notificationRows, setNotificationRows] = useState<NotificationRow[]>([]);
  const [whitelist, setWhitelist] = useState<WhitelistRow[]>([]);
  const [eventRows, setEventRows] = useState<CalendarEventRow[]>([]);
  const [calendarReady, setCalendarReady] = useState(true);
  const [section, setSectionState] = useState<Section>('bimbingan');
  const [focusEventId, setFocusEventId] = useState<string | null>(null);

  const [theme, setThemeState] = useState<ThemeColors>(DEFAULT_THEME);
  const [themeName, setThemeName] = useState('Slate + Indigo');
  const [openRegistration, setOpenRegistration] = useState(true);
  const themeRef = useRef(theme);
  const lastLocalTheme = useRef(0);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [focus, setFocus] = useState<Focus>({ studentId: null, milestoneId: null });
  const [coordTab, setCoordTabState] = useState<CoordTab>('monitor');
  const [actionError, setActionError] = useState<string | null>(null);

  const approved = Boolean(me?.approved);
  const role: Role = me?.role ?? 'student';

  // --- Tema: cache lokal agar tidak berkedip, lalu sinkron dari database + realtime ---
  useEffect(() => {
    themeRef.current = theme;
    THEME_FIELDS.forEach((f) => document.documentElement.style.setProperty(f.cssVar, theme[f.key]));
  }, [theme]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(THEME_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { colors?: Partial<ThemeColors>; name?: string };
        if (parsed.colors && THEME_FIELDS.every((f) => typeof parsed.colors?.[f.key] === 'string')) {
          setThemeState(parsed.colors as ThemeColors);
          if (parsed.name) setThemeName(parsed.name);
        }
      }
    } catch {
      /* cache rusak: abaikan */
    }

    const sb = getBrowserClient();
    if (!sb) {
      setAuthChecked(true);
      return;
    }
    let active = true;

    const applyRemote = (row: SettingsRow) => {
      // sebelum SQL pengetatan dijalankan kolom ini belum ada: anggap pendaftaran terbuka (perilaku lama)
      setOpenRegistration(row.open_registration ?? true);
      // abaikan "gema" dari perubahan yang baru saja kita simpan sendiri
      if (Date.now() - lastLocalTheme.current < 1500) return;
      const colors = settingsToTheme(row);
      setThemeState(colors);
      setThemeName(row.theme_name);
      localStorage.setItem(THEME_KEY, JSON.stringify({ colors, name: row.theme_name }));
    };

    // Sesi dibaca LOKAL (cookie/penyimpanan browser) → tampilan dashboard tidak menunggu jaringan.
    // Ini hanya untuk menentukan "sudah masuk atau belum" di UI; hak akses data tetap diputuskan database
    // (RLS memvalidasi JWT di server) dan role selalu dibaca dari tabel profiles, bukan dari sesi.
    sb.auth.getSession().then(({ data }) => {
      if (!active) return;
      hadSession.current = Boolean(data.session);
      setUserId(data.session?.user.id ?? null);
      setAuthChecked(true);
      // Verifikasi ke server di latar belakang: sesi yang sudah dicabut/rusak dibersihkan otomatis.
      if (data.session) {
        void sb.auth.getUser().then(({ error }) => {
          const status = (error as { status?: number; name?: string } | null)?.status;
          const name = (error as { name?: string } | null)?.name;
          if (error && (status === 401 || status === 403 || name === 'AuthSessionMissingError')) void sb.auth.signOut();
        });
      }
    });
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      setUserId(session?.user.id ?? null);
      if (event === 'SIGNED_IN') setSessionNotice(null);
      if (event === 'SIGNED_OUT' && hadSession.current && !manualSignOut.current) {
        setSessionNotice('Sesi Anda telah berakhir. Silakan masuk kembali.'); // bukan keluar atas kemauan sendiri
      }
      hadSession.current = Boolean(session);
    });

    sb.from('global_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (active && data) applyRemote(data as SettingsRow);
      });
    const channel = sb
      .channel('global-settings')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'global_settings' }, (p: Payload) => {
        if (p.eventType !== 'DELETE') applyRemote(p.new as SettingsRow);
      })
      .subscribe();

    return () => {
      active = false;
      sub.subscription.unsubscribe();
      sb.removeChannel(channel);
    };
  }, []);

  // --- Profil milik sendiri (+ realtime: mis. saat Coordinator menyetujui akun) ---
  useEffect(() => {
    const sb = getBrowserClient();
    if (!sb || !userId) {
      setMe(null);
      setProfileLoaded(false);
      setSectionState('bimbingan'); // sesi berakhir/keluar → login berikutnya mulai dari tampilan awal
      return;
    }
    let active = true;
    setProfileLoaded(false);
    sb.from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        setMe((data as ProfileRow | null) ?? null);
        setProfileLoaded(true);
      });
    const channel = sb
      .channel(`me-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` },
        (p: Payload) => {
          if (p.eventType !== 'DELETE') setMe(p.new as unknown as ProfileRow);
        },
      )
      .subscribe();
    return () => {
      active = false;
      sb.removeChannel(channel);
    };
  }, [userId]);

  // --- Data aplikasi (hanya setelah akun disetujui) + realtime ---
  useEffect(() => {
    const sb = getBrowserClient();
    if (!sb || !userId || !approved) {
      setProfiles([]);
      setMilestoneRows([]);
      setMessageRows([]);
      setNotificationRows([]);
      setWhitelist([]);
      setEventRows([]);
      return;
    }
    let active = true;

    // Kalender memakai channel TERPISAH: bila tabel belum ada (SQL Tahap 3 belum dijalankan),
    // realtime bimbingan/chat/notifikasi tetap berjalan normal.
    const calChannel = sb
      .channel(`cal-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calendar_events' }, (p: Payload) =>
        applyChange(setEventRows, p),
      )
      .subscribe();
    sb.from('calendar_events')
      .select('*')
      .order('start_at')
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setCalendarReady(false);
          setEventRows([]);
        } else {
          setCalendarReady(true);
          setEventRows((data as CalendarEventRow[]) ?? []);
        }
      });

    let channel = sb
      .channel(`data-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'milestones' }, (p: Payload) =>
        applyChange(setMilestoneRows, p),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (p: Payload) =>
        applyChange(setMessageRows, p),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (p: Payload) => applyChange(setNotificationRows, p),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (p: Payload) =>
        applyChange(setProfiles, p),
      );

    if (role === 'coordinator') {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table: 'role_whitelist' }, (p: Payload) => {
        if (p.eventType === 'DELETE') {
          const email = (p.old as { email?: string }).email;
          if (email) setWhitelist((prev) => prev.filter((w) => w.email !== email));
        } else {
          const row = p.new as unknown as WhitelistRow;
          setWhitelist((prev) =>
            prev.some((w) => w.email === row.email) ? prev.map((w) => (w.email === row.email ? row : w)) : [...prev, row],
          );
        }
      });
    }
    channel.subscribe();

    (async () => {
      const isStaffRole = role === 'coordinator' || role === 'lecturer';
      const [pr, ms, mg, nt, wl, dir] = await Promise.all([
        sb.from('profiles').select('*'),
        sb.from('milestones').select('*'),
        sb.from('messages').select('*').order('created_at'),
        sb.from('notifications').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
        role === 'coordinator' ? sb.from('role_whitelist').select('*').order('created_at') : Promise.resolve({ data: [], error: null }),
        // Mahasiswa tidak boleh membaca profil staf (email/NIP); mereka hanya mendapat id + nama + peran staf
        isStaffRole ? Promise.resolve({ data: null, error: null }) : sb.rpc('get_staff_directory'),
      ]);
      if (!active) return;
      const err = pr.error ?? ms.error ?? mg.error ?? nt.error ?? wl.error;
      if (err) setActionError(`Gagal memuat data: ${err.message}`);
      const ownRows = (pr.data as ProfileRow[]) ?? [];
      // Kegagalan direktori diabaikan (mis. SQL pengetatan belum dijalankan: profil staf masih terbaca langsung)
      const staffRows: ProfileRow[] = ((dir.data as { id: string; full_name: string; role: DbRole }[] | null) ?? [])
        .filter((d) => !ownRows.some((p) => p.id === d.id))
        .map((d) => ({
          id: d.id,
          full_name: d.full_name,
          nim_or_nip: null,
          email: null,
          role: d.role,
          thesis_title: null,
          thesis_summary: null,
          avatar_url: null,
          approved: true,
          created_at: '',
        }));
      setProfiles([...ownRows, ...staffRows]);
      setMilestoneRows((ms.data as MilestoneRow[]) ?? []);
      setMessageRows((mg.data as MessageRow[]) ?? []);
      setNotificationRows((nt.data as NotificationRow[]) ?? []);
      setWhitelist((wl.data as WhitelistRow[]) ?? []);
    })();

    return () => {
      active = false;
      sb.removeChannel(channel);
      sb.removeChannel(calChannel);
    };
  }, [userId, approved, role]);

  // --- Selector ---
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const milestoneMap = new Map(milestoneRows.map((m) => [m.id, m]));

  const students: Student[] = profiles
    .filter((p) => p.approved && (p.role === 'student' || p.role === 'coordinator'))
    .sort((a, b) => (a.role === b.role ? (a.full_name ?? '').localeCompare(b.full_name ?? '') : a.role === 'coordinator' ? -1 : 1))
    .map(toStudent);

  const templateMap = new Map<number, string>();
  milestoneRows.forEach((m) => {
    if (!templateMap.has(m.order_index)) templateMap.set(m.order_index, m.title);
  });
  const templates: MilestoneTemplate[] = [...templateMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([idx, title]) => ({ id: String(idx), title }));

  const milestonesFor = (studentId: string): MilestoneView[] =>
    milestoneRows
      .filter((m) => m.student_id === studentId)
      .sort((a, b) => a.order_index - b.order_index)
      .map(toMilestoneView);

  const getMessages = (milestoneId: string): Message[] => {
    const owner = milestoneMap.get(milestoneId)?.student_id;
    return messageRows
      .filter((m) => m.milestone_id === milestoneId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((m) => toMessage(m, owner, profileMap));
  };

  const notifications: AppNotification[] = notificationRows
    .map((n) => toNotification(n, milestoneMap))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unreadCount = notifications.filter((n) => !n.read).length;

  let status: AppStatus;
  if (!isSupabaseConfigured) status = 'unconfigured';
  else if (!authChecked) status = 'loading';
  else if (!userId) status = 'signedout';
  else if (!profileLoaded) status = 'loading';
  else if (!me) status = 'noprofile';
  else if (!me.approved) status = 'pending';
  else status = 'ready';

  // --- Navigasi ---
  const setCoordTab = (tab: CoordTab) => {
    setCoordTabState(tab);
    setFocus({ studentId: null, milestoneId: null });
  };
  const selectStudent = (studentId: string | null) => setFocus({ studentId, milestoneId: null });
  const selectMilestone = (milestoneId: string) => setFocus((f) => ({ ...f, milestoneId }));
  const closeThread = () => setFocus((f) => ({ ...f, milestoneId: null }));
  const openThread = (studentId: string, milestoneId: string) => {
    if (!studentId || !milestoneId) return;
    setSectionState('bimbingan');
    if (role === 'coordinator') setCoordTabState(studentId === userId ? 'mine' : 'monitor');
    setFocus({ studentId, milestoneId });
  };

  const setSection = (s: Section) => setSectionState(s);
  const openCalendarEvent = (eventId: string) => {
    setSectionState('kalender');
    setFocusEventId(eventId);
  };
  const clearFocusEvent = () => setFocusEventId(null);

  const pendingBookingCount = eventRows.filter(
    (e) => e.category === 'jadwal_bimbingan' && e.status === 'pending' && e.student_id !== userId,
  ).length;

  // Keluar tanpa reload halaman: status berubah lewat onAuthStateChange sehingga layar sambutan muncul
  // seketika dan audio latar tidak terputus.
  const signOut = async () => {
    manualSignOut.current = true;
    try {
      await getBrowserClient()?.auth.signOut();
    } finally {
      manualSignOut.current = false;
    }
    try {
      window.sessionStorage.removeItem('ta-gate-stage-v1'); // kembali ke layar sambutan, bukan etalase tamu
    } catch {
      /* penyimpanan diblokir: abaikan */
    }
    setSectionState('bimbingan');
    setFocus({ studentId: null, milestoneId: null });
    setCoordTabState('monitor');
  };

  // --- Helper aksi ---
  const clearActionError = () => setActionError(null);
  const fail = (message: string) => {
    setActionError(message);
    return false;
  };

  async function updateMilestone(id: string, patch: Partial<MilestoneRow>): Promise<boolean> {
    const sb = getBrowserClient();
    if (!sb) return false;
    const { data, error } = await sb.from('milestones').update(patch).eq('id', id).select().single();
    if (error) return fail(error.message);
    setMilestoneRows((prev) => upsertById(prev, data as MilestoneRow));
    return true;
  }

  async function insertMessage(milestoneId: string, content: string, link: string): Promise<boolean> {
    const sb = getBrowserClient();
    if (!sb || !userId) return false;
    const { data, error } = await sb
      .from('messages')
      .insert({
        milestone_id: milestoneId,
        sender_id: userId,
        content,
        attachment_url: link || null,
        kind: 'chat',
      })
      .select()
      .single();
    if (error) return fail(error.message);
    setMessageRows((prev) => upsertById(prev, data as MessageRow));
    return true;
  }

  // Urutan penting: ubah status DULU, baru kirim pesan. Trigger database menggabungkan
  // notifikasi yang berdekatan, sehingga penerima hanya melihat notifikasi status (lebih informatif).
  const submitStudentMessage = async (milestoneId: string, text: string, link: string, submit: boolean) => {
    if (submit) {
      const patch: Partial<MilestoneRow> = { status: 'pending_review' };
      if (link) patch.drive_link = link;
      if (!(await updateMilestone(milestoneId, patch))) return false;
    }
    if (text || link) return insertMessage(milestoneId, text, link);
    return true;
  };

  const sendLecturerMessage = (milestoneId: string, text: string) => insertMessage(milestoneId, text, '');
  const saveGrade = (milestoneId: string, grade: number) => updateMilestone(milestoneId, { score: grade });
  const accMilestone = (milestoneId: string) => updateMilestone(milestoneId, { status: 'approved' });
  const requestRevision = async (milestoneId: string, text: string) => {
    if (!(await updateMilestone(milestoneId, { status: 'revision' }))) return false;
    return text ? insertMessage(milestoneId, text, '') : true;
  };

  // --- Kalender & booking bimbingan ---
  const createEvent = async (input: NewEventInput) => {
    const sb = getBrowserClient();
    if (!sb || !userId) return false;
    const { data, error } = await sb
      .from('calendar_events')
      .insert({
        title: input.title.trim(),
        description: input.description.trim() || null,
        category: input.category,
        start_at: input.startAt,
        end_at: input.endAt,
        // mahasiswa selalu untuk dirinya; database juga memaksakan ini
        student_id: role === 'student' ? userId : input.studentId,
      })
      .select()
      .single();
    if (error) return fail(error.message);
    setEventRows((prev) => upsertById(prev, data as CalendarEventRow));
    return true;
  };

  const respondBooking = async (eventId: string, status: 'approved' | 'rejected', note: string) => {
    const sb = getBrowserClient();
    if (!sb) return false;
    const { data, error } = await sb
      .from('calendar_events')
      .update({ status, response_note: note.trim() || null })
      .eq('id', eventId)
      .select()
      .single();
    if (error) return fail(error.message);
    setEventRows((prev) => upsertById(prev, data as CalendarEventRow));
    return true;
  };

  const removeEvent = async (eventId: string) => {
    const sb = getBrowserClient();
    if (!sb) return false;
    const { data, error } = await sb.from('calendar_events').delete().eq('id', eventId).select('id');
    if (error) return fail(error.message);
    if (!data || data.length === 0) return fail('Agenda tidak dapat dihapus (tidak ditemukan atau tidak ada izin).');
    setEventRows((prev) => prev.filter((e) => e.id !== eventId));
    return true;
  };

  // --- Kelola tahapan (Coordinator) ---
  async function reloadMilestones() {
    const sb = getBrowserClient();
    if (!sb) return;
    const { data, error } = await sb.from('milestones').select('*');
    if (error) {
      setActionError(error.message);
      return;
    }
    const rows = (data as MilestoneRow[]) ?? [];
    const ids = new Set(rows.map((m) => m.id));
    setMilestoneRows(rows);
    setMessageRows((prev) => prev.filter((m) => ids.has(m.milestone_id)));
    setNotificationRows((prev) => prev.filter((n) => !n.milestone_id || ids.has(n.milestone_id)));
  }

  async function callRpc(fn: string, args: Record<string, string>): Promise<boolean> {
    const sb = getBrowserClient();
    if (!sb) return false;
    const { error } = await sb.rpc(fn, args);
    if (error) return fail(error.message);
    await reloadMilestones();
    return true;
  }

  const addTemplate = (title: string) => callRpc('add_milestone_for_all', { p_title: title.trim() });
  const renameTemplate = (id: string, title: string) => {
    const old = templates.find((t) => t.id === id)?.title;
    return old ? callRpc('rename_milestone_for_all', { p_old: old, p_new: title.trim() }) : Promise.resolve(false);
  };
  const removeTemplate = async (id: string) => {
    const old = templates.find((t) => t.id === id)?.title;
    if (!old) return false;
    const ok = await callRpc('delete_milestone_for_all', { p_title: old });
    if (ok) setFocus((f) => ({ ...f, milestoneId: null }));
    return ok;
  };

  // --- Notifikasi ---
  const markNotificationRead = (id: string) => {
    setNotificationRows((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    getBrowserClient()?.from('notifications').update({ is_read: true }).eq('id', id).then(({ error }) => {
      if (error) setActionError(error.message);
    });
  };
  const markAllRead = () => {
    if (!userId) return;
    setNotificationRows((prev) => prev.map((n) => ({ ...n, is_read: true })));
    getBrowserClient()
      ?.from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false)
      .then(({ error }) => {
        if (error) setActionError(error.message);
      });
  };

  // --- Profil & manajemen pengguna ---
  const updateMyProfile = async (patch: ProfilePatch) => {
    const sb = getBrowserClient();
    if (!sb || !userId) return false;
    const { data, error } = await sb.from('profiles').update(patch).eq('id', userId).select().single();
    if (error) return fail(error.message);
    setMe(data as ProfileRow);
    setProfiles((prev) => upsertById(prev, data as ProfileRow));
    return true;
  };

  const updateProfile = async (id: string, patch: { role?: DbRole; approved?: boolean }) => {
    const sb = getBrowserClient();
    if (!sb) return false;
    const { data, error } = await sb.from('profiles').update(patch).eq('id', id).select().single();
    if (error) return fail(error.message);
    setProfiles((prev) => upsertById(prev, data as ProfileRow));
    return true;
  };

  const deleteUser = async (id: string) => {
    const sb = getBrowserClient();
    if (!sb) return false;
    const { error } = await sb.rpc('delete_user_account', { p_user: id });
    if (error) return fail(error.message);
    setProfiles((prev) => prev.filter((p) => p.id !== id));
    setFocus((f) => (f.studentId === id ? { studentId: null, milestoneId: null } : f));
    await reloadMilestones(); // tahapan, chat, dan notifikasi akun itu ikut terhapus
    return true;
  };

  const addWhitelist = async (email: string, wlRole: DbRole, fullName: string) => {
    const sb = getBrowserClient();
    if (!sb) return false;
    const clean = email.trim().toLowerCase();
    const { data, error } = await sb
      .from('role_whitelist')
      .upsert({ email: clean, role: wlRole, full_name: fullName.trim() || null }, { onConflict: 'email' })
      .select()
      .single();
    if (error) return fail(error.message);
    const row = data as WhitelistRow;
    setWhitelist((prev) => (prev.some((w) => w.email === row.email) ? prev.map((w) => (w.email === row.email ? row : w)) : [...prev, row]));
    return true;
  };

  const removeWhitelist = async (email: string) => {
    const sb = getBrowserClient();
    if (!sb) return false;
    const { error } = await sb.from('role_whitelist').delete().eq('email', email);
    if (error) return fail(error.message);
    setWhitelist((prev) => prev.filter((w) => w.email !== email));
    return true;
  };

  // --- Tema global (simpan otomatis ke database, ditayangkan realtime ke semua perangkat) ---
  const setTheme = (colors: ThemeColors, name = 'Custom') => {
    setThemeState({ ...colors });
    setThemeName(name);
    localStorage.setItem(THEME_KEY, JSON.stringify({ colors, name }));
    if (role !== 'coordinator') return;
    lastLocalTheme.current = Date.now();
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const sb = getBrowserClient();
      if (!sb) return;
      const { error } = await sb
        .from('global_settings')
        .update({
          theme_name: name,
          bg_color: colors.bg,
          surface_color: colors.surface,
          border_color: colors.border,
          text_color: colors.text,
          accent_color: colors.accent,
        })
        .eq('id', 1);
      lastLocalTheme.current = Date.now();
      if (error) setActionError(`Tema gagal disimpan: ${error.message}`);
    }, 400);
  };
  // Buka/tutup pendaftaran mandiri (hanya Coordinator; RLS + database juga memaksakan ini)
  const setRegistrationOpen = async (open: boolean) => {
    const sb = getBrowserClient();
    if (!sb || role !== 'coordinator') return false;
    const { error } = await sb.from('global_settings').update({ open_registration: open }).eq('id', 1);
    if (error) return fail(error.message);
    setOpenRegistration(open);
    return true;
  };

  const setThemeColor = (key: keyof ThemeColors, value: string) =>
    setTheme({ ...themeRef.current, [key]: value }, 'Custom');

  const value: AppContextValue = {
    status,
    me,
    userId: userId ?? '',
    role,
    signOut,
    sessionNotice,
    clearSessionNotice: () => setSessionNotice(null),
    students,
    templates,
    milestonesFor,
    getMessages,
    focus,
    selectStudent,
    selectMilestone,
    closeThread,
    openThread,
    coordTab,
    setCoordTab,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllRead,
    section,
    setSection,
    events: eventRows,
    calendarReady,
    pendingBookingCount,
    focusEventId,
    clearFocusEvent,
    openCalendarEvent,
    createEvent,
    respondBooking,
    removeEvent,
    submitStudentMessage,
    sendLecturerMessage,
    saveGrade,
    requestRevision,
    accMilestone,
    addTemplate,
    renameTemplate,
    removeTemplate,
    updateMyProfile,
    allProfiles: profiles,
    whitelist,
    updateProfile,
    deleteUser,
    addWhitelist,
    removeWhitelist,
    openRegistration,
    setRegistrationOpen,
    theme,
    themeName,
    setTheme,
    setThemeColor,
    actionError,
    clearActionError,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus dipakai di dalam <AppProvider>');
  return ctx;
}
