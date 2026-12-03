'use client';

import { useState } from 'react';
import { ArrowLeft, Check, ChevronRight, MessageSquare, Pencil, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatDateTime, initials } from '@/lib/format';
import ChatPanel from './ChatPanel';
import StatusBadge, { STATUS_META } from './StatusBadge';

export default function StudentProgress({ studentId, onBack }: { studentId: string; onBack?: () => void }) {
  const { students, milestonesFor, focus, selectMilestone, getMessages, userId, me, updateMyProfile } = useApp();
  const [editing, setEditing] = useState(false);
  const [topic, setTopic] = useState('');
  const [nim, setNim] = useState('');
  const [summary, setSummary] = useState('');
  const student = students.find((s) => s.id === studentId);
  if (!student) {
    return <p className="py-10 text-center text-sm text-muted">Data mahasiswa belum tersedia.</p>;
  }
  const isMine = student.id === userId;

  const startEdit = () => {
    setTopic(me?.thesis_title ?? '');
    setNim(me?.nim_or_nip ?? '');
    setSummary(me?.thesis_summary ?? '');
    setEditing(true);
  };
  const saveEdit = async () => {
    const ok = await updateMyProfile({
      thesis_title: topic.trim(),
      thesis_summary: summary.trim(),
      nim_or_nip: nim.trim(),
    });
    if (ok) setEditing(false);
  };

  const milestones = milestonesFor(studentId);
  const active = milestones.find((m) => m.id === focus.milestoneId) ?? null;
  const accCount = milestones.filter((m) => m.status === 'acc').length;
  const percent = milestones.length ? Math.round((accCount / milestones.length) * 100) : 0;
  const graded = milestones.filter((m) => m.grade !== null);
  const avg = graded.length ? Math.round(graded.reduce((a, m) => a + (m.grade ?? 0), 0) / graded.length) : null;

  return (
    <div className="space-y-4">
      {onBack && (
        <button type="button" onClick={onBack} className="btn btn-secondary">
          <ArrowLeft size={16} /> Kembali ke daftar mahasiswa
        </button>
      )}

      <div className="card p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent">
            {initials(student.name)}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold">
              {student.name}
              {student.isCoordinator && (
                <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 align-middle text-xs font-medium text-accent">
                  Coordinator
                </span>
              )}
            </h2>
            {editing ? (
              <div className="mt-2 space-y-2">
                <input
                  value={nim}
                  onChange={(e) => setNim(e.target.value)}
                  placeholder="NIM / NIP"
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
              <>
                <p className="text-sm text-muted">NIM {student.nim}</p>
                <p className="mt-1 text-sm">{student.topic}</p>
                {student.summary ? (
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{student.summary}</p>
                ) : (
                  isMine && (
                    <p className="mt-1 text-xs text-yellow-300">
                      Review singkat topik TA belum diisi — klik ikon pensil untuk menambahkannya.
                    </p>
                  )
                )}
              </>
            )}
          </div>
          {isMine && !editing && (
            <button
              type="button"
              onClick={startEdit}
              aria-label="Ubah judul TA dan NIM"
              className="btn btn-secondary h-9 w-9 shrink-0 !p-0"
            >
              <Pencil size={15} />
            </button>
          )}
        </div>
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>
              {accCount} dari {milestones.length} tahap ACC
            </span>
            <span>{avg !== null ? `Rata-rata nilai ${avg}` : 'Belum ada nilai'}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface2">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${percent}%` }} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="card overflow-hidden">
          <h3 className="border-b px-4 py-3 text-sm font-semibold">Tahapan Tugas Akhir</h3>
          <ul className="divide-y">
            {milestones.map((m) => {
              const msgs = getMessages(m.id).filter((x) => x.kind === 'chat');
              const selected = active?.id === m.id;
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => selectMilestone(m.id)}
                    aria-current={selected}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface2 ${
                      selected ? 'bg-accent-soft' : ''
                    }`}
                  >
                    <span className={`h-9 w-1 shrink-0 rounded-full ${STATUS_META[m.status].bar}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{m.title}</span>
                      <span className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                        <MessageSquare size={12} /> {msgs.length}
                        {m.updatedAt && <span>· {formatDateTime(m.updatedAt)}</span>}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <StatusBadge status={m.status} />
                      <span className="text-xs text-muted">
                        Nilai: <span className="font-semibold text-ink">{m.grade ?? '–'}</span>
                      </span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-muted" />
                  </button>
                </li>
              );
            })}
            {milestones.length === 0 && <li className="px-4 py-6 text-sm text-muted">Belum ada tahapan.</li>}
          </ul>
        </div>

        {/* Mobile: panel penuh layar. Desktop: kolom kanan. */}
        {active ? (
          <div className="fixed inset-0 z-40 lg:sticky lg:top-24 lg:z-auto lg:h-[calc(100dvh-8rem)] lg:min-h-[28rem] lg:self-start">
            <ChatPanel key={active.id} milestone={active} student={student} />
          </div>
        ) : (
          <div className="card hidden min-h-[16rem] items-center justify-center p-6 text-center text-sm text-muted lg:flex">
            <div>
              <MessageSquare className="mx-auto mb-2" />
              Pilih salah satu tahapan untuk membuka Ruang Bimbingan.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
