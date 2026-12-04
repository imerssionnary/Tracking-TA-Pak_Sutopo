'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  FileText,
  MessageSquare,
  Pencil,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { SITE } from '@/config/site';
import { formatDateTime, initials, isSafeUrl, linkHost } from '@/lib/format';
import { spotMove, tiltMove, tiltReset } from '@/lib/spotlight';
import type { Message, MilestoneStatus, MilestoneView } from '@/types';
import ChatPanel from './ChatPanel';
import ProgressRing from './ProgressRing';
import StatusBadge from './StatusBadge';

const NO_TITLE = 'Judul TA belum diisi';

/** Ringkasan satu tahap dari percakapannya: jumlah pesan, link Drive terakhir, catatan terakhir dosen */
function stageInfo(msgs: Message[]) {
  const chats = msgs.filter((x) => x.kind === 'chat');
  const link = [...chats].reverse().find((x) => x.driveLink && isSafeUrl(x.driveLink))?.driveLink;
  const note = [...chats].reverse().find((x) => x.senderRole === 'lecturer' && x.text.trim())?.text.trim();
  return { count: chats.length, link, note };
}

/** Tahap yang paling pantas dibuka berikutnya: mahasiswa = perbaiki revisi dulu; dosen = yang menunggu review */
function pickNext(ms: MilestoneView[], forOwner: boolean): MilestoneView | null {
  const order: MilestoneStatus[] = forOwner ? ['revisi', 'belum', 'menunggu'] : ['menunggu', 'revisi'];
  for (const st of order) {
    const hit = ms.find((m) => m.status === st);
    if (hit) return hit;
  }
  return null;
}

function Stat({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border bg-app/40 px-2.5 py-1 text-xs ${tone}`}>
      <span className="text-muted">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </span>
  );
}

export default function StudentProgress({ studentId, onBack }: { studentId: string; onBack?: () => void }) {
  const { students, milestonesFor, focus, selectMilestone, getMessages, userId, me, updateMyProfile } = useApp();
  const [editing, setEditing] = useState(false);
  const [topic, setTopic] = useState('');
  const [nrp, setNrp] = useState('');
  const [summary, setSummary] = useState('');
  const [fullSummary, setFullSummary] = useState(false);
  const student = students.find((s) => s.id === studentId);
  if (!student) {
    return <p className="py-10 text-center text-sm text-muted">Data mahasiswa belum tersedia.</p>;
  }
  const isMine = student.id === userId;

  const startEdit = () => {
    setTopic(me?.thesis_title ?? '');
    setNrp(me?.nim_or_nip ?? '');
    setSummary(me?.thesis_summary ?? '');
    setEditing(true);
  };
  const saveEdit = async () => {
    // Nama kolom database tetap nim_or_nip; hanya label di UI yang menjadi NRP.
    const ok = await updateMyProfile({
      thesis_title: topic.trim(),
      thesis_summary: summary.trim(),
      nim_or_nip: nrp.trim(),
    });
    if (ok) setEditing(false);
  };

  const milestones = milestonesFor(studentId);
  const active = milestones.find((m) => m.id === focus.milestoneId) ?? null;
  const accCount = milestones.filter((m) => m.status === 'acc').length;
  const waiting = milestones.filter((m) => m.status === 'menunggu').length;
  const revising = milestones.filter((m) => m.status === 'revisi').length;
  const percent = milestones.length ? Math.round((accCount / milestones.length) * 100) : 0;
  const graded = milestones.filter((m) => m.grade !== null);
  const avg = graded.length ? Math.round(graded.reduce((a, m) => a + (m.grade ?? 0), 0) / graded.length) : null;

  const noTitle = !student.topic || student.topic === NO_TITLE;
  const noSummary = !student.summary;
  const next = pickNext(milestones, isMine);
  const allDone = milestones.length > 0 && accCount === milestones.length;
  const longSummary = student.summary.length > 180;

  return (
    <div className="space-y-4">
      {onBack && (
        <button type="button" onClick={onBack} className="btn btn-secondary">
          <ArrowLeft size={16} /> Kembali ke daftar mahasiswa
        </button>
      )}

      {/* Kartu fokus TA */}
      <div
        className="card spot tilt animate-fade-in overflow-hidden p-4 sm:p-5"
        onPointerMove={tiltMove}
        onPointerLeave={tiltReset}
      >
        {/* cahaya aurora: dua gumpalan gradien yang melayang pelan di balik konten */}
        <span aria-hidden className="aurora animate-aurora -right-16 -top-24 h-72 w-72 sm:h-96 sm:w-96" />
        <span
          aria-hidden
          className="aurora animate-aurora -bottom-28 -left-10 h-56 w-56 opacity-50 [animation-direction:alternate-reverse]"
        />
        <div className="flex items-start gap-3 sm:gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent ring-1 ring-accent/30">
            {initials(student.name)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="truncate text-lg font-semibold">{student.name}</h2>
              {student.isCoordinator && (
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                  Coordinator
                </span>
              )}
              <span className="rounded-full border px-2 py-0.5 text-xs text-muted">NRP {student.nim}</span>
            </div>
            <p className="mt-0.5 text-xs text-muted">Pembimbing: {SITE.lecturerFullName}</p>

            {editing ? (
              <div className="mt-3 space-y-2">
                <input
                  value={nrp}
                  onChange={(e) => setNrp(e.target.value)}
                  placeholder="NRP / NIP"
                  maxLength={30}
                  className="input"
                />
                <label className="block text-xs text-muted">
                  Judul TA &amp; Review Singkat Topik TA
                  <input
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="Judul Tugas Akhir"
                    maxLength={250}
                    className="input mt-1 text-ink"
                  />
                </label>
                <textarea
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Jelaskan secara singkat topik / bahasan utama TA Anda (2–4 kalimat)."
                  rows={4}
                  maxLength={800}
                  className="input resize-y"
                />
                <p className="text-xs text-muted">
                  Judul dan review singkat ini tampil di <strong>halaman publik</strong> (dapat dilihat siapa pun tanpa
                  login). Jangan menulis data sensitif. {summary.length}/800
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={saveEdit} className="btn btn-primary">
                    <Check size={15} /> Simpan
                  </button>
                  <button type="button" onClick={() => setEditing(false)} className="btn btn-secondary">
                    <X size={15} /> Batal
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Judul Tugas Akhir</p>
                {noTitle ? (
                  <p className="mt-0.5 text-base font-medium italic leading-snug text-muted">{NO_TITLE}</p>
                ) : (
                  // judul muncul kata demi kata (tipografi kinetik); gradien dipasang per kata agar tetap tajam
                  <h3 className="mt-0.5 text-xl font-semibold leading-snug sm:text-2xl" aria-label={student.topic}>
                    {student.topic.split(/\s+/).map((w, i) => (
                      <span
                        key={`${i}-${w}`}
                        aria-hidden
                        className="gradient-text mr-[0.28em] inline-block animate-slide-up"
                        style={{ animationDelay: `${Math.min(i, 24) * 35}ms` }}
                      >
                        {w}
                      </span>
                    ))}
                  </h3>
                )}
                {student.summary && (
                  <>
                    <p
                      className={`mt-1.5 whitespace-pre-wrap text-sm text-muted ${
                        fullSummary ? '' : 'line-clamp-3'
                      }`}
                    >
                      {student.summary}
                    </p>
                    {longSummary && (
                      <button
                        type="button"
                        onClick={() => setFullSummary((v) => !v)}
                        className="mt-1 text-xs font-medium text-accent hover:underline"
                      >
                        {fullSummary ? 'Ringkas' : 'Selengkapnya'}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-center gap-2">
            <ProgressRing percent={percent} />
            {isMine && !editing && (
              <button
                type="button"
                onClick={startEdit}
                aria-label="Ubah judul TA dan NRP"
                className="btn btn-secondary h-8 w-8 !p-0"
              >
                <Pencil size={14} />
              </button>
            )}
          </div>
        </div>

        {!editing && (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              <Stat label="ACC" value={`${accCount}/${milestones.length}`} tone={accCount ? 'text-green-300' : ''} />
              <Stat label="Rata-rata nilai" value={avg !== null ? String(avg) : '–'} />
              {waiting > 0 && <Stat label="Menunggu review" value={String(waiting)} tone="text-yellow-300" />}
              {revising > 0 && <Stat label="Revisi" value={String(revising)} tone="text-red-300" />}
            </div>

            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface2" aria-hidden>
              <div className="bar-fill h-full rounded-full" style={{ width: `${percent}%` }} />
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {isMine && noTitle && (
                <button type="button" onClick={startEdit} className="btn btn-primary">
                  <Pencil size={15} /> Lengkapi Judul TA
                </button>
              )}
              {isMine && noSummary && (
                <button type="button" onClick={startEdit} className="btn btn-secondary">
                  <Sparkles size={15} /> Tambah Review Singkat
                </button>
              )}
              {next && (
                <button
                  type="button"
                  onClick={() => selectMilestone(next.id)}
                  className={`btn group ${isMine && !noTitle && !noSummary ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {isMine ? (next.status === 'revisi' ? 'Perbaiki' : 'Lanjutkan') : 'Review'}: {next.title}
                  <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                </button>
              )}
              {allDone && (
                <span className="inline-flex items-center gap-2 rounded-lg border border-green-400/40 bg-green-500/15 px-3 py-2 text-sm text-green-300">
                  <Trophy size={15} /> Seluruh tahapan sudah ACC
                </span>
              )}
            </div>
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="card overflow-hidden">
          <h3 className="border-b px-4 py-3 text-sm font-semibold">Tahapan Tugas Akhir</h3>
          <ul className="space-y-2 p-2.5">
            {milestones.map((m, i) => {
              const info = stageInfo(getMessages(m.id));
              const selected = active?.id === m.id;
              return (
                <li key={m.id} className="animate-slide-up" style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}>
                  <button
                    type="button"
                    onClick={() => selectMilestone(m.id)}
                    aria-current={selected}
                    data-active={selected}
                    onPointerMove={spotMove}
                    className={`spot group flex w-full items-start gap-3 overflow-hidden rounded-lg border px-3 py-2.5 text-left motion-safe:hover:-translate-y-0.5 ${
                      selected ? 'bg-accent-soft' : 'bg-surface hover:bg-surface2'
                    }`}
                  >
                    {/* angka berkontur sebagai watermark (tipografi besar ala referensi) */}
                    <span
                      aria-hidden
                      className="stroke-num pointer-events-none absolute -bottom-3 right-9 -z-10 select-none text-6xl font-black leading-none transition-transform duration-500 group-hover:-translate-x-1"
                    >
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums ${
                        m.status === 'acc' ? 'border-green-400/50 bg-green-500/15 text-green-300' : 'bg-app/40 text-muted'
                      }`}
                    >
                      {m.status === 'acc' ? <Check size={15} /> : i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{m.title}</span>
                        <StatusBadge status={m.status} />
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare size={12} /> {info.count}
                        </span>
                        <span>
                          Nilai: <span className="font-semibold text-ink">{m.grade ?? '–'}</span>
                        </span>
                        {m.updatedAt && <span>{formatDateTime(m.updatedAt)}</span>}
                      </span>
                      {info.link && (
                        <span className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-md border bg-app/40 px-2 py-0.5 text-xs text-accent">
                          <FileText size={12} className="shrink-0" />
                          <span className="truncate">Drive · {linkHost(info.link)}</span>
                        </span>
                      )}
                      {m.status === 'revisi' && info.note && (
                        <span className="mt-1.5 block line-clamp-2 rounded-md border border-red-400/25 bg-red-500/10 px-2 py-1 text-xs text-red-200">
                          Catatan revisi: {info.note}
                        </span>
                      )}
                      {m.status === 'belum' && info.count === 0 && (
                        <span className="mt-1.5 block text-xs italic text-muted">
                          {isMine ? 'Belum ada pengumpulan. Buka untuk mengirim link berkas.' : 'Belum ada aktivitas.'}
                        </span>
                      )}
                    </span>
                    <ChevronRight
                      size={16}
                      className={`mt-2 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 ${
                        selected ? 'translate-x-0.5 text-accent' : ''
                      }`}
                    />
                  </button>
                </li>
              );
            })}
            {milestones.length === 0 && <li className="px-2 py-4 text-sm text-muted">Belum ada tahapan.</li>}
          </ul>
        </div>

        {/* Mobile: panel penuh layar. Desktop: kolom kanan. */}
        {active ? (
          <div className="fixed inset-0 z-40 animate-panel-in lg:sticky lg:top-24 lg:z-auto lg:h-[calc(100dvh-8rem)] lg:min-h-[28rem] lg:self-start">
            <ChatPanel key={active.id} milestone={active} student={student} />
          </div>
        ) : (
          <div className="card hidden min-h-[16rem] items-center justify-center p-6 text-center lg:flex">
            <div className="max-w-xs">
              <MessageSquare className="mx-auto mb-2 text-accent" />
              {next ? (
                <>
                  <p className="text-sm font-medium">
                    {isMine ? 'Tahap yang disarankan berikutnya' : 'Tahap yang perlu ditinjau'}
                  </p>
                  <p className="mt-1 text-sm text-muted">{next.title}</p>
                  <button type="button" onClick={() => selectMilestone(next.id)} className="btn btn-primary group mt-3">
                    Buka Ruang Bimbingan
                    <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                  </button>
                </>
              ) : (
                <p className="text-sm text-muted">Pilih salah satu tahapan untuk membuka Ruang Bimbingan.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
