'use client';

import { inrCompact } from '@/lib/fmt';
import { STAGE_LABEL, type AppRole, type Stage, type StageSummary } from '@/lib/status';
import { cn } from '@/lib/utils';
import { ArrowRight } from 'lucide-react';

const FLOW: Stage[] = ['PENDING_TRANSPORT', 'PENDING_AP', 'READY_FOR_ORACLE', 'UPLOADED_TO_ORACLE'];
const OFF_RAMP: Stage[] = ['VALIDATION_FAILED', 'REJECTED'];

const OWNER: Partial<Record<Stage, AppRole>> = {
  PENDING_TRANSPORT: 'TRANSPORT_APPROVER',
  PENDING_AP: 'AP_APPROVER',
  READY_FOR_ORACLE: 'AP_APPROVER',
};

interface Props {
  stages: StageSummary[] | undefined;
  active: Stage | 'ALL';
  role: AppRole;
  onSelect: (stage: Stage | 'ALL') => void;
}

/** The pipeline: where every rupee of invoice value sits right now. */
export function StageRail({ stages, active, role, onSelect }: Props) {
  const by = new Map((stages ?? []).map((s) => [s.stage, s]));
  const maxAmount = Math.max(1, ...FLOW.map((s) => by.get(s)?.amount ?? 0));

  return (
    <section
      aria-label="Invoice pipeline"
      className="ledger-lines animate-rise overflow-hidden rounded-xl border bg-card"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {FLOW.map((stage, i) => {
          const s = by.get(stage);
          const mine = OWNER[stage] === role;
          const selected = active === stage;
          return (
            <div key={stage} className="relative min-w-0">
              <button
                type="button"
                aria-pressed={selected}
                aria-label={`${STAGE_LABEL[stage]}: ${s?.count ?? 0} invoices, ${inrCompact(s?.amount ?? 0)}`}
                onClick={() => onSelect(selected ? 'ALL' : stage)}
                style={{ animationDelay: `${i * 90}ms` }}
                className={cn(
                  'animate-rise group flex h-full w-full min-w-0 flex-col gap-1 border-b border-r p-5 text-left outline-none transition-colors',
                  'hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                  selected && 'bg-accent',
                )}
              >
                <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <span className="truncate">{STAGE_LABEL[stage]}</span>
                  {mine && (
                    <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-foreground">
                      Your queue
                    </span>
                  )}
                </span>
                <span className="font-display text-5xl font-semibold leading-none tracking-tight sm:text-6xl">
                  {s ? s.count : '–'}
                </span>
                <span className="text-sm text-muted-foreground">{s ? inrCompact(s.amount) : 'Loading…'}</span>
                <span className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-border/60">
                  <span
                    className="animate-grow-x block h-full rounded-full bg-primary"
                    style={{ width: `${Math.max(4, ((s?.amount ?? 0) / maxAmount) * 100)}%`, animationDelay: `${300 + i * 90}ms` }}
                  />
                </span>
              </button>
              {i < FLOW.length - 1 && (
                <ArrowRight
                  aria-hidden
                  className="absolute -right-3 top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 rounded-full border bg-card p-1 text-muted-foreground lg:block"
                />
              )}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2">
        {OFF_RAMP.map((stage) => {
          const s = by.get(stage);
          const selected = active === stage;
          return (
            <button
              key={stage}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(selected ? 'ALL' : stage)}
              className={cn(
                'flex items-baseline justify-between gap-3 border-r px-5 py-3 text-left text-sm outline-none transition-colors',
                'hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                selected && 'bg-accent',
              )}
            >
              <span className="text-muted-foreground">{STAGE_LABEL[stage]}</span>
              <span>
                <span className="font-display text-xl font-semibold text-destructive">{s ? s.count : '–'}</span>
                <span className="ml-2 text-muted-foreground">{s ? inrCompact(s.amount) : ''}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
