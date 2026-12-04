'use client';

import { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { initials } from '@/lib/format';
import { spotMove } from '@/lib/spotlight';
import type { MilestoneStatus, MilestoneView } from '@/types';
import StatusBadge from './StatusBadge';

type Filter = 'all' | 'review' | 'revisi' | 'acc';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'review', label: 'Perlu Review' },
  { id: 'revisi', label: 'Revisi' },
  { id: 'acc', label: 'ACC' },
];

function count(ms: MilestoneView[], status: MilestoneStatus) {
  return ms.filter((m) => m.status === status).length;
}

function matches(ms: MilestoneView[], f: Filter) {
  switch (f) {
    case 'review':
      return count(ms, 'menunggu') > 0;
    case 'revisi':
      return count(ms, 'revisi') > 0;
    case 'acc':
      return ms.length > 0 && count(ms, 'acc') === ms.length;
    default:
      return true;
  }
}

export default function StudentOverview() {
  const { students, milestonesFor, selectStudent } = useApp();
  const [filter, setFilter] = useState<Filter>('all');

  const rows = students.map((s) => ({ student: s, ms: milestonesFor(s.id) }));
  const countFor = (f: Filter) => rows.filter((r) => matches(r.ms, f)).length;
  const visible = rows.filter((r) => matches(r.ms, filter));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Total Mahasiswa', value: students.length },
          { label: 'Perlu Review', value: countFor('review') },
          { label: 'Sedang Revisi', value: countFor('revisi') },
          { label: 'Selesai (ACC semua)', value: countFor('acc') },
        ].map((s) => (
          <div key={s.label} className="card p-3">
            <p className="text-2xl font-bold">{s.value}</p>
            <p className="text-xs text-muted">{s.label}</p>
          </div>
        ))}
      </div>

      <div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter status">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={`rounded-full border px-3.5 py-1.5 text-sm transition ${
                filter === f.id ? 'border-transparent bg-accent text-app' : 'bg-surface hover:bg-surface2'
              }`}
            >
              {f.label}
              <span className="ml-1.5 opacity-70">{countFor(f.id)}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">
          Perlu Review = ada tahap menunggu review · Revisi = ada tahap yang harus direvisi · ACC = seluruh tahap sudah
          ACC.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map(({ student, ms }) => {
          const acc = count(ms, 'acc');
          const percent = ms.length ? Math.round((acc / ms.length) * 100) : 0;
          return (
            <button
              key={student.id}
              type="button"
              onClick={() => selectStudent(student.id)}
              onPointerMove={spotMove}
              className="card spot p-4 text-left hover:bg-surface2"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent">
                  {initials(student.name)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{student.name}</span>
                  <span className="block text-xs text-muted">NRP {student.nim}</span>
                </span>
              </div>
              <p className="mt-2 line-clamp-2 text-xs text-muted">{student.topic}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface2">
                <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
              </div>
              <p className="mt-1 text-xs text-muted">
                {acc}/{ms.length} tahap ACC
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(['menunggu', 'revisi'] as const).map(
                  (st) =>
                    count(ms, st) > 0 && (
                      <span key={st} className="inline-flex items-center gap-1">
                        <StatusBadge status={st} />
                        <span className="text-xs text-muted">×{count(ms, st)}</span>
                      </span>
                    ),
                )}
                {count(ms, 'menunggu') === 0 && count(ms, 'revisi') === 0 && acc === ms.length && ms.length > 0 && (
                  <StatusBadge status="acc" />
                )}
                {acc === 0 && count(ms, 'menunggu') === 0 && count(ms, 'revisi') === 0 && <StatusBadge status="belum" />}
              </div>
            </button>
          );
        })}
        {visible.length === 0 && (
          <p className="col-span-full rounded-xl border border-dashed p-8 text-center text-sm text-muted">
            Tidak ada mahasiswa pada filter ini.
          </p>
        )}
      </div>
    </div>
  );
}
