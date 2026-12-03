import type { MilestoneStatus } from '@/types';

export const STATUS_META: Record<
  MilestoneStatus,
  { label: string; badge: string; dot: string; bar: string }
> = {
  belum: {
    label: 'Belum',
    badge: 'border-slate-400/30 bg-slate-500/20 text-slate-300',
    dot: 'bg-slate-400',
    bar: 'bg-slate-500',
  },
  menunggu: {
    label: 'Menunggu Review',
    badge: 'border-yellow-400/30 bg-yellow-400/15 text-yellow-300',
    dot: 'bg-yellow-400',
    bar: 'bg-yellow-400',
  },
  revisi: {
    label: 'Revisi',
    badge: 'border-red-400/30 bg-red-500/15 text-red-300',
    dot: 'bg-red-400',
    bar: 'bg-red-400',
  },
  acc: {
    label: 'ACC',
    badge: 'border-green-400/30 bg-green-500/15 text-green-300',
    dot: 'bg-green-400',
    bar: 'bg-green-400',
  },
};

export default function StatusBadge({ status }: { status: MilestoneStatus }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}
