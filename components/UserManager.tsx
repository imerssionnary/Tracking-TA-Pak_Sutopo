'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, Plus, Trash2, UserCheck } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { displayName } from '@/lib/mappers';
import type { DbRole } from '@/types/database';

const ROLE_LABEL: Record<DbRole, string> = {
  coordinator: 'Coordinator',
  lecturer: 'Dosen Pembimbing',
  student: 'Mahasiswa',
};
const ROLES: DbRole[] = ['student', 'lecturer', 'coordinator'];

export default function UserManager() {
  const { allProfiles, whitelist, userId, updateProfile, addWhitelist, removeWhitelist } = useApp();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<DbRole>('student');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    const ok = await addWhitelist(email, role, name);
    setBusy(false);
    if (ok) {
      setEmail('');
      setName('');
    }
  };

  const pending = allProfiles.filter((p) => !p.approved);
  const approved = allProfiles
    .filter((p) => p.approved)
    .sort((a, b) => a.role.localeCompare(b.role) || (a.full_name ?? '').localeCompare(b.full_name ?? ''));
  const studentCount = approved.filter((p) => p.role === 'student').length;

  return (
    <div className="space-y-6">
      <section className="card space-y-3 p-4">
        <div>
          <h2 className="text-lg font-semibold">Whitelist Email</h2>
          <p className="text-sm text-muted">
            Email di daftar ini otomatis mendapat role yang ditetapkan dan langsung aktif saat mendaftar atau login
            dengan Google. Jika akunnya sudah terdaftar, role langsung diterapkan.
          </p>
        </div>

        <form onSubmit={submit} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@contoh.com"
            className="input"
            required
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama (opsional)"
            className="input"
          />
          <select value={role} onChange={(e) => setRole(e.target.value as DbRole)} className="input sm:!w-auto" aria-label="Role">
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
          <button type="submit" disabled={busy || !email.trim()} className="btn btn-primary">
            <Plus size={16} /> Tambah
          </button>
        </form>

        <ul className="divide-y rounded-lg border">
          {whitelist.map((w) => {
            const registered = allProfiles.some((p) => p.email?.toLowerCase() === w.email.toLowerCase());
            return (
              <li key={w.email} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{w.email}</p>
                  <p className="truncate text-xs text-muted">
                    {ROLE_LABEL[w.role]}
                    {w.full_name ? ` · ${w.full_name}` : ''} · {registered ? 'sudah terdaftar' : 'belum mendaftar'}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Hapus ${w.email} dari whitelist`}
                  onClick={() => {
                    if (window.confirm(`Hapus ${w.email} dari whitelist? Akun yang sudah terdaftar tidak berubah.`))
                      removeWhitelist(w.email);
                  }}
                  className="btn btn-danger h-9 w-9 shrink-0 !p-0"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            );
          })}
          {whitelist.length === 0 && (
            <li className="px-3 py-5 text-center text-sm text-muted">Whitelist masih kosong.</li>
          )}
        </ul>
      </section>

      {pending.length > 0 && (
        <section className="card space-y-3 border-yellow-400/40 p-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Clock size={18} className="text-yellow-300" /> Menunggu Persetujuan ({pending.length})
          </h2>
          <ul className="divide-y rounded-lg border">
            {pending.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{displayName(p)}</p>
                  <p className="truncate text-xs text-muted">{p.email}</p>
                </div>
                <select
                  defaultValue={p.role}
                  onChange={(e) => updateProfile(p.id, { role: e.target.value as DbRole })}
                  className="input !w-auto"
                  aria-label={`Role untuk ${displayName(p)}`}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
                <button type="button" onClick={() => updateProfile(p.id, { approved: true })} className="btn btn-success">
                  <UserCheck size={15} /> Setujui
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card space-y-3 p-4">
        <div>
          <h2 className="text-lg font-semibold">Pengguna Aktif ({approved.length})</h2>
          <p className="text-sm text-muted">{studentCount} mahasiswa terdaftar. Role Anda sendiri tidak dapat diubah.</p>
        </div>
        <ul className="divide-y rounded-lg border">
          {approved.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <CheckCircle2 size={16} className="shrink-0 text-green-400" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {displayName(p)}
                  {p.id === userId && <span className="ml-2 text-xs text-accent">(Anda)</span>}
                </p>
                <p className="truncate text-xs text-muted">{p.email}</p>
              </div>
              <select
                value={p.role}
                disabled={p.id === userId}
                onChange={(e) => updateProfile(p.id, { role: e.target.value as DbRole })}
                className="input !w-auto"
                aria-label={`Role untuk ${displayName(p)}`}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
              {p.id !== userId && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Nonaktifkan akun ${displayName(p)}? Data bimbingannya tetap tersimpan.`))
                      updateProfile(p.id, { approved: false });
                  }}
                  className="btn btn-secondary"
                >
                  Nonaktifkan
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
