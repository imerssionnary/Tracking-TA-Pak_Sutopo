import { KeyRound } from 'lucide-react';

/** Ditampilkan selama .env.local belum berisi kunci Supabase */
export default function SetupNotice() {
  return (
    <div className="card mx-auto max-w-xl space-y-3 p-5">
      <div className="flex items-center gap-2">
        <KeyRound size={18} className="text-accent" />
        <h2 className="font-semibold">Supabase belum dikonfigurasi</h2>
      </div>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm">
        <li>
          Salin <code className="rounded bg-surface2 px-1">.env.local.example</code> menjadi{' '}
          <code className="rounded bg-surface2 px-1">.env.local</code>.
        </li>
        <li>
          Isi <code className="rounded bg-surface2 px-1">NEXT_PUBLIC_SUPABASE_URL</code> dan{' '}
          <code className="rounded bg-surface2 px-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> dari Supabase Dashboard →
          Project Settings → API.
        </li>
        <li>
          Jalankan <code className="rounded bg-surface2 px-1">supabase/schema.sql</code> di SQL Editor.
        </li>
        <li>Restart server (Ctrl+C lalu npm run dev).</li>
      </ol>
      <p className="text-xs text-muted">Panduan lengkap ada di README.md.</p>
    </div>
  );
}
