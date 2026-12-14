import { STAGE_STAMP, type Stage } from '@/lib/status';
import { cn } from '@/lib/utils';

const TONE = {
  ok: 'text-success',
  wait: 'text-warning',
  bad: 'text-destructive',
  done: 'text-muted-foreground',
} as const;

/** Rubber-stamp status mark. The text, not only the color, carries the meaning. */
export function Stamp({ status, className }: { status: Stage; className?: string }) {
  const s = STAGE_STAMP[status];
  return <span className={cn('stamp', TONE[s.tone], className)}>{s.text}</span>;
}
