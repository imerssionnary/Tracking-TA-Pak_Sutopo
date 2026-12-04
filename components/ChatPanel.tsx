'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ExternalLink, Eye, FileText, RotateCcw, Save, Send, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { displayName } from '@/lib/mappers';
import { formatDateTime, isSafeUrl, linkHost } from '@/lib/format';
import type { Message, MilestoneView, Student } from '@/types';
import StatusBadge from './StatusBadge';

type Mode = 'student' | 'lecturer' | 'readonly';

function DriveCard({ url }: { url: string }) {
  if (!isSafeUrl(url)) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 flex items-center gap-3 rounded-lg border bg-app/60 p-2.5 transition hover:bg-app"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
        <FileText size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">Berkas Google Drive</span>
        <span className="block truncate text-xs text-muted">{linkHost(url)}</span>
      </span>
      <ExternalLink size={16} className="shrink-0 text-muted" />
    </a>
  );
}

function Bubble({ msg, own }: { msg: Message; own: boolean }) {
  return (
    <div className={`flex ${own ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] rounded-2xl border px-3 py-2 sm:max-w-[75%] ${
          own ? 'rounded-br-sm bg-accent-soft' : 'rounded-bl-sm bg-surface2'
        }`}
      >
        {!own && <p className="mb-0.5 text-xs font-semibold text-accent">{msg.senderName}</p>}
        {msg.text && <p className="whitespace-pre-wrap break-words text-sm">{msg.text}</p>}
        {msg.driveLink && <DriveCard url={msg.driveLink} />}
        <p className="mt-1 text-right text-[11px] text-muted">{formatDateTime(msg.createdAt)}</p>
      </div>
    </div>
  );
}

export default function ChatPanel({ milestone, student }: { milestone: MilestoneView; student: Student }) {
  const {
    role,
    userId,
    me,
    getMessages,
    submitStudentMessage,
    sendLecturerMessage,
    saveGrade,
    requestRevision,
    accMilestone,
    closeThread,
  } = useApp();

  const messages = getMessages(milestone.id);
  // Pak Topo: kontrol penuh. Pemilik TA (mahasiswa / Coordinator di TA-nya): form kirim. Selain itu: pantau saja.
  const mode: Mode = role === 'lecturer' ? 'lecturer' : student.id === userId ? 'student' : 'readonly';

  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [grade, setGrade] = useState(milestone.grade === null ? '' : String(milestone.grade));
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, milestone.id]);

  const [busy, setBusy] = useState(false);

  const handleStudentSend = async (submit: boolean) => {
    const cleanLink = link.trim();
    if (cleanLink && !isSafeUrl(cleanLink)) {
      setError('Link harus diawali http:// atau https:// (mis. link Google Drive).');
      return;
    }
    const cleanText = text.trim();
    if (!cleanText && !cleanLink) {
      setError('Tulis pesan atau tempel link berkas terlebih dahulu.');
      return;
    }
    setBusy(true);
    const ok = await submitStudentMessage(
      milestone.id,
      cleanText || (submit ? 'Berkas telah dikumpulkan.' : ''),
      cleanLink,
      submit,
    );
    setBusy(false);
    if (ok) {
      setText('');
      setLink('');
      setError('');
    }
  };

  const handleLecturerSend = async () => {
    const clean = text.trim();
    if (!clean) return;
    setBusy(true);
    const ok = await sendLecturerMessage(milestone.id, clean);
    setBusy(false);
    if (ok) setText('');
  };

  const handleSaveGrade = async () => {
    const n = Number(grade);
    if (grade.trim() === '' || !Number.isInteger(n) || n < 0 || n > 100) {
      setError('Nilai harus bilangan bulat 0–100.');
      return;
    }
    setError('');
    setBusy(true);
    await saveGrade(milestone.id, n);
    setBusy(false);
  };

  const handleRevision = async () => {
    setBusy(true);
    const ok = await requestRevision(milestone.id, text.trim());
    setBusy(false);
    if (ok) {
      setText('');
      setError('');
    }
  };

  const handleAcc = async () => {
    setBusy(true);
    await accMilestone(milestone.id);
    setBusy(false);
  };

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden bg-app lg:rounded-xl lg:border">
      {/* Header */}
      <div className="flex items-center gap-3 border-b bg-surface px-3 py-2.5">
        <button
          type="button"
          onClick={closeThread}
          aria-label="Tutup ruang bimbingan"
          className="btn btn-secondary h-9 w-9 shrink-0 !p-0"
        >
          <ArrowLeft size={16} className="lg:hidden" />
          <X size={16} className="hidden lg:block" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">
            {milestone.title} · {student.name}
          </h2>
          <p className="truncate text-xs text-muted">
            Ruang Bimbingan
            {milestone.grade !== null && ` · Nilai ${milestone.grade}`}
          </p>
        </div>
        <StatusBadge status={milestone.status} />
      </div>

      {/* Panel kontrol Pak Topo */}
      {mode === 'lecturer' && (
        <div className="space-y-2 border-b bg-surface px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm">
              Nilai
              <input
                type="number"
                min={0}
                max={100}
                inputMode="numeric"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                placeholder="0-100"
                className="input !w-20"
              />
            </label>
            <button type="button" onClick={handleSaveGrade} disabled={busy} className="btn btn-secondary">
              <Save size={15} /> Simpan Nilai
            </button>
            <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
              <button
                type="button"
                onClick={handleRevision}
                disabled={busy || milestone.status === 'revisi'}
                className="btn btn-danger flex-1 sm:flex-none"
              >
                <RotateCcw size={15} /> Minta Revisi
              </button>
              <button
                type="button"
                onClick={handleAcc}
                disabled={busy || milestone.status === 'acc'}
                className="btn btn-success flex-1 sm:flex-none"
              >
                <Check size={15} /> ACC Tahap Ini
              </button>
            </div>
          </div>
          <p className="text-xs text-muted">
            Teks di kolom balasan ikut dikirim sebagai catatan saat menekan &quot;Minta Revisi&quot;.
          </p>
        </div>
      )}

      {/* Daftar pesan */}
      <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4">
        {messages.length === 0 && (
          <p className="py-10 text-center text-sm text-muted">
            Belum ada percakapan untuk tahap ini.
            {mode === 'student' && ' Tempel link berkas Anda di bawah untuk memulai.'}
          </p>
        )}
        {messages.map((msg) =>
          msg.kind === 'system' ? (
            <div key={msg.id} className="flex justify-center">
              <span className="rounded-full bg-surface2 px-3 py-1 text-center text-[11px] text-muted">
                {msg.text} · {formatDateTime(msg.createdAt)}
              </span>
            </div>
          ) : (
            <Bubble
              key={msg.id}
              msg={msg}
              own={mode === 'lecturer' ? msg.senderRole === 'lecturer' : msg.senderRole === 'student'}
            />
          ),
        )}
      </div>

      {/* Composer */}
      {mode === 'readonly' && (
        <div className="flex items-center gap-2 border-t bg-surface px-3 py-3 text-xs text-muted">
          <Eye size={14} /> Mode pantau: Anda hanya dapat membaca percakapan ini.
        </div>
      )}

      {mode === 'lecturer' && (
        <div className="border-t bg-surface p-3">
          {error && <p className="mb-2 text-xs text-red-300">{error}</p>}
          <div className="flex items-end gap-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleLecturerSend();
                }
              }}
              rows={2}
              maxLength={4000}
              placeholder={`Tulis komentar revisi sebagai ${displayName(me)}…`}
              className="input resize-none"
            />
            <button
              type="button"
              onClick={handleLecturerSend}
              disabled={busy || !text.trim()}
              aria-label="Kirim komentar"
              className="btn btn-primary h-10 w-10 shrink-0 !p-0"
            >
              <Send size={16} />
            </button>
          </div>
        </div>
      )}

      {mode === 'student' && (
        <div className="space-y-2 border-t bg-surface p-3">
          {milestone.status === 'acc' && (
            <p className="text-xs text-green-300">Tahap ini sudah di-ACC. Anda masih bisa membalas diskusi.</p>
          )}
          {error && <p className="text-xs text-red-300">{error}</p>}
          <input
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            maxLength={480}
            placeholder="Tempel link Google Drive berkas (opsional)"
            className="input"
          />
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={4000}
            rows={2}
            placeholder="Tulis pesan atau balasan untuk Pak Topo…"
            className="input resize-none"
          />
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => handleStudentSend(false)} disabled={busy} className="btn btn-secondary">
              <Send size={15} /> Kirim Pesan
            </button>
            <button
              type="button"
              onClick={() => handleStudentSend(true)}
              disabled={busy || milestone.status === 'acc'}
              className="btn btn-primary"
            >
              <Check size={15} /> Kirim / Selesai Revisi
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
