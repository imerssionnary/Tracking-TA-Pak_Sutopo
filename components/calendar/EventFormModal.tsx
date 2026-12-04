'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import { SITE } from '@/config/site';
import { useApp, type NewEventInput } from '@/context/AppContext';
import { CATEGORY_META, CATEGORY_ORDER, todayKey, toIso } from '@/lib/calendar';
import type { DbCalendarCategory } from '@/types/database';

export type EventFormMode = 'booking' | 'event';

/**
 * Form agenda.
 *  - booking : mahasiswa mengajukan slot bimbingan (status pending, menunggu persetujuan dosen)
 *  - event   : agenda umum / pribadi (tenggat TA, tugas kuliah, jadwal bimbingan yang dibuat dosen)
 */
export default function EventFormModal({
  mode,
  defaultDate,
  onClose,
}: {
  mode: EventFormMode;
  defaultDate: string;
  onClose: () => void;
}) {
  const { role, userId, students, createEvent } = useApp();
  const isStaff = role !== 'student';

  const categories: DbCalendarCategory[] =
    mode === 'booking' ? ['jadwal_bimbingan'] : isStaff ? CATEGORY_ORDER : ['tugas_kuliah', 'deadline_ta'];

  const [category, setCategory] = useState<DbCalendarCategory>(categories[0]);
  const [title, setTitle] = useState(mode === 'booking' ? 'Bimbingan TA' : '');
  const [date, setDate] = useState(defaultDate >= todayKey() ? defaultDate : todayKey());
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [description, setDescription] = useState('');
  const [target, setTarget] = useState<string>(''); // '' = agenda umum (staf)
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const titleText =
    mode === 'booking' ? 'Ajukan Slot Bimbingan' : isStaff ? 'Tambah Agenda' : 'Tambah Agenda Pribadi';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) return setError('Judul wajib diisi.');
    if (!date || !start) return setError('Tanggal dan jam mulai wajib diisi.');
    if (end && end <= start) return setError('Jam selesai harus setelah jam mulai.');
    const startAt = toIso(date, start);
    if (category === 'jadwal_bimbingan' && new Date(startAt).getTime() < Date.now()) {
      return setError('Jadwal bimbingan harus di masa depan.');
    }

    const input: NewEventInput = {
      title,
      description,
      category,
      startAt,
      endAt: end ? toIso(date, end) : null,
      // booking selalu atas nama sendiri (mahasiswa maupun Coordinator untuk TA-nya); agenda staf boleh umum / per mahasiswa
      studentId: mode === 'booking' ? userId : isStaff && target ? target : null,
    };
    setBusy(true);
    const ok = await createEvent(input);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={titleText}
    >
      <form
        onSubmit={submit}
        className="glass-strong animate-slide-up max-h-[92dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-2xl p-5 shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{titleText}</h2>
            {mode === 'booking' && (
              <p className="text-sm text-muted">
                Pengajuan berstatus <strong>Menunggu</strong> sampai disetujui oleh {SITE.lecturerFullName}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="btn btn-secondary h-9 w-9 shrink-0 !p-0">
            <X size={16} />
          </button>
        </div>

        {categories.length > 1 && (
          <fieldset>
            <legend className="mb-1 text-sm text-muted">Kategori</legend>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <label
                  key={c}
                  className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${
                    category === c ? CATEGORY_META[c].chip : 'text-muted hover:text-ink'
                  }`}
                >
                  <input type="radio" name="category" value={c} checked={category === c} onChange={() => setCategory(c)} className="sr-only" />
                  <span className={`h-2.5 w-2.5 rounded-full ${CATEGORY_META[c].dot}`} />
                  {CATEGORY_META[c].label}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <label className="block text-sm">
          <span className="mb-1 block text-muted">Judul</span>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required />
        </label>

        <div className="grid grid-cols-3 gap-2">
          <label className="col-span-3 block text-sm sm:col-span-1">
            <span className="mb-1 block text-muted">Tanggal (WIB)</span>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted">Mulai</span>
            <input type="time" className="input" value={start} onChange={(e) => setStart(e.target.value)} required />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted">Selesai</span>
            <input type="time" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>

        {isStaff && mode === 'event' && (
          <label className="block text-sm">
            <span className="mb-1 block text-muted">Untuk</span>
            <select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Semua mahasiswa (agenda umum)</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="block text-sm">
          <span className="mb-1 block text-muted">{mode === 'booking' ? 'Topik / catatan untuk dosen' : 'Keterangan (opsional)'}</span>
          <textarea
            className="input resize-none"
            rows={3}
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={mode === 'booking' ? 'Mis. diskusi revisi Bab 2' : ''}
          />
        </label>

        {error && (
          <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Batal
          </button>
          <button type="submit" disabled={busy} className="btn btn-primary">
            {busy && <Loader2 size={16} className="animate-spin" />}
            {mode === 'booking' ? 'Kirim Pengajuan' : 'Simpan Agenda'}
          </button>
        </div>
      </form>
    </div>
  );
}
