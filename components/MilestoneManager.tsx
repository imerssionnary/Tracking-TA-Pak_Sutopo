'use client';

import { useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';

export default function MilestoneManager() {
  const { templates, students, addTemplate, renameTemplate, removeTemplate } = useApp();
  const [title, setTitle] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addTemplate(title);
    setTitle('');
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Tahapan Tugas Akhir</h2>
        <p className="text-sm text-muted">
          Daftar ini berlaku untuk seluruh {students.length} mahasiswa. Menambah tahapan membuat item baru berstatus
          &quot;Belum&quot; untuk semua mahasiswa.
        </p>
      </div>

      <form onSubmit={submit} className="flex gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Nama tahapan baru, mis. Sidang Akhir"
          className="input"
        />
        <button type="submit" disabled={!title.trim()} className="btn btn-primary shrink-0">
          <Plus size={16} /> Tambah
        </button>
      </form>

      <ul className="card divide-y">
        {templates.map((t, i) => (
          <li key={t.id} className="flex items-center gap-2 px-3 py-2.5">
            <span className="w-6 text-center text-xs text-muted">{i + 1}</span>
            {editingId === t.id ? (
              <>
                <input
                  autoFocus
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      renameTemplate(t.id, editValue);
                      setEditingId(null);
                    }
                    if (e.key === 'Escape') setEditingId(null);
                  }}
                  className="input"
                />
                <button
                  type="button"
                  aria-label="Simpan nama"
                  onClick={() => {
                    renameTemplate(t.id, editValue);
                    setEditingId(null);
                  }}
                  className="btn btn-primary h-9 w-9 !p-0"
                >
                  <Check size={16} />
                </button>
                <button
                  type="button"
                  aria-label="Batal"
                  onClick={() => setEditingId(null)}
                  className="btn btn-secondary h-9 w-9 !p-0"
                >
                  <X size={16} />
                </button>
              </>
            ) : (
              <>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.title}</span>
                <button
                  type="button"
                  aria-label={`Ubah ${t.title}`}
                  onClick={() => {
                    setEditingId(t.id);
                    setEditValue(t.title);
                  }}
                  className="btn btn-secondary h-9 w-9 !p-0"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  aria-label={`Hapus ${t.title}`}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Hapus tahapan "${t.title}"? Seluruh progres, nilai, dan chat tahap ini untuk semua mahasiswa ikut terhapus.`,
                      )
                    )
                      removeTemplate(t.id);
                  }}
                  className="btn btn-danger h-9 w-9 !p-0"
                >
                  <Trash2 size={15} />
                </button>
              </>
            )}
          </li>
        ))}
        {templates.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">Belum ada tahapan.</li>}
      </ul>
    </div>
  );
}
