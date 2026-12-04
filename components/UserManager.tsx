'use client';

import { useState, type FormEvent } from 'react';
import { Clock, Plus, Trash2, UserCheck } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { displayName } from '@/lib/mappers';
import { initials } from '@/lib/format';
import type { DbRole } from '@/types/database';

const ROLE_LABEL: Record<DbRole, string> = {
  coordinator: 'Coordinator',
  lecturer: 'Dosen Pembimbing',
  student: 'Mahasiswa',
};
const ROLES: DbRole[] = ['student', 'lecturer', 'coordinator'];

export default function UserManager() {
  const {
    allProfiles,
    whitelist,
    userId,
    updateProfile,
    deleteUser,
    addWhitelist,
    removeWhitelist,
    openRegistration,
    setRegistrationOpen,
  } = useApp();
  const [regBusy, setRegBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<DbRole>('lecturer');
  const [busy, setBusy] = useState(false);
  const [workingId, setWorkingId] = useState<string | null>(null);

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

  const changeRole = async (id: string, newRole: DbRole) => {
    setWorkingId(id);
    await updateProfile(id, { role: newRole });
    setWorkingId(null);
  };

  const remove = async (id: string, label: string) => {
    if (
      !window.confirm(
        `Hapus akun ${label}?\n\nAkun login beserta seluruh progres, nilai, dan chat bimbingannya akan terhapus permanen dan tidak bisa dikembalikan.`,
      )
    )
      return;
    setWorkingId(id);
    await deleteUser(id);
    setWorkingId(null);
  };

  const accounts = [...allProfiles].sort(
    (a, b) =>
      ROLES.indexOf(b.role) - ROLES.indexOf(a.role) || (a.full_name ?? '').localeCompare(b.full_name ?? ''),
  );
  const count = (r: DbRole) => allProfiles.filter((p) => p.role === r && p.approved).length;
  const pending = accounts.filter((p) => !p.approved);

  const toggleRegistration = async () => {
    if (
      !openRegistration && // hendak membuka pendaftaran → minta konfirmasi
      !window.confirm(
        'Buka pendaftaran mandiri?\n\nSiapa pun yang mendaftar akan LANGSUNG aktif sebagai Mahasiswa dan muncul di etalase publik. Disarankan tetap tertutup dan menyetujui pendaftar satu per satu.',
      )
    )
      return;
    setRegBusy(true);
    await setRegistrationOpen(!openRegistration);
    setRegBusy(false);
  };

  return (
    <div className="space-y-6">
      <section className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-lg font-semibold">Pendaftaran Mandiri</h2>
          <p className="text-sm text-muted">
            {openRegistration
              ? 'TERBUKA — pendaftar baru langsung aktif sebagai Mahasiswa dan tampil di etalase publik.'
              : 'TERTUTUP (disarankan) — pendaftar baru menunggu persetujuan Anda. Email yang sudah ada di whitelist otomatis aktif.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={openRegistration}
          disabled={regBusy}
          onClick={toggleRegistration}
          className={`btn ${openRegistration ? 'btn-danger' : 'btn-secondary'}`}
        >
          {openRegistration ? 'Tutup pendaftaran' : 'Buka pendaftaran'}
        </button>
      </section>

      {pending.length > 0 && (
        <section className="card space-y-3 border-yellow-400/40 p-4" aria-label="Menunggu persetujuan">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Clock size={18} className="text-yellow-300" /> Menunggu Persetujuan ({pending.length})
          </h2>
          <p className="text-sm text-muted">
            Akun ini sudah mendaftar tetapi belum punya akses ke data apa pun. Setujui hanya yang Anda kenal; hapus yang
            tidak dikenal.
          </p>
          <ul className="divide-y rounded-lg border">
            {pending.map((p) => {
              const label = displayName(p);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="truncate text-sm font-medium">{label}</p>
                    <p className="truncate text-xs text-muted">{p.email}</p>
                  </div>
                  <select
                    value={p.role}
                    disabled={workingId === p.id}
                    onChange={(e) => changeRole(p.id, e.target.value as DbRole)}
                    className="input !w-auto"
                    aria-label={`Role untuk ${label}`}
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABEL[r]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => updateProfile(p.id, { approved: true })}
                    className="btn btn-success"
                  >
                    <UserCheck size={15} /> Setujui
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(p.id, label)}
                    disabled={workingId === p.id}
                    aria-label={`Hapus akun ${label}`}
                    className="btn btn-danger"
                  >
                    <Trash2 size={15} /> Tolak &amp; Hapus
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="card space-y-3 p-4">
        <div>
          <h2 className="text-lg font-semibold">Akun Terdaftar ({accounts.length})</h2>
          <p className="text-sm text-muted">
            Ubah role lewat dropdown — misalnya akun Pak Sutopo menjadi Dosen Pembimbing. {count('student')} mahasiswa ·{' '}
            {count('lecturer')} dosen · {count('coordinator')} coordinator aktif.
          </p>
        </div>

        <ul className="divide-y rounded-lg border">
          {accounts.map((p) => {
            const mine = p.id === userId;
            const label = displayName(p);
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                  {initials(label)}
                </span>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate text-sm font-medium">
                    {label}
                    {mine && <span className="ml-2 text-xs text-accent">(Anda)</span>}
                    {!p.approved && (
                      <span className="ml-2 rounded-full bg-yellow-400/15 px-2 py-0.5 text-xs text-yellow-300">
                        Belum aktif
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted">{p.email}</p>
                </div>

                <select
                  value={p.role}
                  disabled={mine || workingId === p.id}
                  onChange={(e) => changeRole(p.id, e.target.value as DbRole)}
                  className="input !w-auto"
                  aria-label={`Role untuk ${label}`}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>

                {!p.approved && (
                  <button
                    type="button"
                    onClick={() => updateProfile(p.id, { approved: true })}
                    className="btn btn-success"
                  >
                    <UserCheck size={15} /> Aktifkan
                  </button>
                )}
                {!mine && (
                  <button
                    type="button"
                    onClick={() => remove(p.id, label)}
                    disabled={workingId === p.id}
                    aria-label={`Hapus akun ${label}`}
                    className="btn btn-danger"
                  >
                    <Trash2 size={15} /> Hapus Akun
                  </button>
                )}
              </li>
            );
          })}
          {accounts.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-muted">Belum ada akun terdaftar.</li>
          )}
        </ul>
      </section>

      <section className="card space-y-3 p-4">
        <div>
          <h2 className="text-lg font-semibold">Whitelist Email (opsional)</h2>
          <p className="text-sm text-muted">
            Email di daftar ini otomatis mendapat role yang ditetapkan saat mendaftar, tanpa perlu diubah manual.
            Berguna untuk Dosen Pembimbing atau Coordinator tambahan. Jika akunnya sudah terdaftar, role langsung
            diterapkan.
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
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama (opsional)" className="input" />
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

        {whitelist.length > 0 && (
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
          </ul>
        )}
      </section>
    </div>
  );
}
