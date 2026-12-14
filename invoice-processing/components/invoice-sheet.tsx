'use client';

import { Stamp } from '@/components/stamp';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { api, postJson } from '@/lib/api';
import { inrExact, shortDate } from '@/lib/fmt';
import {
  RULE_LABEL,
  allowedLevel,
  type ActionKind,
  type Actor,
  type InvoiceDetail,
  type Level,
} from '@/lib/status';
import { cn } from '@/lib/utils';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CircleAlert, X } from 'lucide-react';
import { useState } from 'react';

const LEVEL_LABEL: Record<string, string> = {
  VALIDATION: 'Validation',
  TRANSPORT: 'Transport',
  AP: 'Accounts Payable',
  ORACLE: 'Oracle',
};

const APPROVE_LABEL: Record<Level, string> = {
  TRANSPORT: 'Approve and send to Accounts Payable',
  AP: 'Approve for Oracle payment',
  ORACLE: 'Mark as uploaded to Oracle',
};

function waitingText(detail: InvoiceDetail, actor: Actor): string {
  const { status, assignedTransport, assignedAp } = detail.invoice;
  if (actor.role === 'NONE') return 'You are not registered as an approver, so this view is read-only.';
  if (actor.role === 'VIEWER') return 'Viewers can look but not decide.';
  if (status === 'PENDING_TRANSPORT') {
    return assignedTransport
      ? `Waiting for ${assignedTransport} at Transport.`
      : 'Waiting for a Transport approver.';
  }
  if (status === 'PENDING_AP' || status === 'READY_FOR_ORACLE') {
    return assignedAp ? `Waiting for ${assignedAp} at Accounts Payable.` : 'Waiting for an Accounts Payable approver.';
  }
  if (status === 'VALIDATION_FAILED') return 'Fix the failed checks, then re-run validation.';
  return 'No further action needed.';
}

export function InvoiceSheet({
  id,
  actor,
  onClose,
}: {
  id: number | null;
  actor: Actor | undefined;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  const detail = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => api<InvoiceDetail>(`/api/invoices/${id}`),
    enabled: id !== null,
  });

  const act = useMutation({
    mutationFn: (vars: { level: Level; action: ActionKind }) =>
      postJson(`/api/invoices/${id}/act`, { ...vars, comment }),
    onSuccess: () => {
      setComment('');
      setError(null);
      void qc.invalidateQueries();
    },
    onError: (e: Error) => setError(e.message),
  });

  const d = detail.data;
  const level = d && actor ? allowedLevel(actor, d.invoice) : null;

  return (
    <Sheet
      open={id !== null}
      onOpenChange={(open) => {
        if (!open) {
          setComment('');
          setError(null);
          onClose();
        }
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl">{d ? d.invoice.invoiceNumber : 'Invoice'}</SheetTitle>
          <SheetDescription>{d ? d.invoice.vendor : 'Loading invoice details'}</SheetDescription>
        </SheetHeader>

        {detail.isLoading && (
          <div className="mt-6 space-y-3" aria-busy="true">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        )}
        {detail.error && (
          <p role="alert" className="mt-6 text-sm text-destructive">
            {(detail.error as Error).message}
          </p>
        )}

        {d && (
          <div className="mt-5 space-y-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-4xl font-semibold leading-none">{inrExact(d.invoice.total)}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Net {inrExact(d.invoice.net)} + tax {inrExact(d.invoice.tax)}
                </p>
              </div>
              <Stamp status={d.invoice.status} />
            </div>

            {d.invoice.status === 'REJECTED' && d.invoice.rejectionReason && (
              <p className="rounded-md border border-destructive/40 p-3 text-sm">
                <span className="font-medium text-destructive">
                  Rejected at {LEVEL_LABEL[d.invoice.rejectedAtLevel ?? ''] ?? 'review'}:
                </span>{' '}
                {d.invoice.rejectionReason}
              </p>
            )}

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {[
                ['Trip / PO', d.invoice.tripRef || '—'],
                ['Invoice date', shortDate(d.invoice.invoiceDate)],
                ['Due date', shortDate(d.invoice.dueDate)],
                ['Oracle supplier', d.invoice.supplierNum ? `${d.invoice.supplierNum} · ${d.invoice.site ?? ''}` : '—'],
              ].map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="truncate font-medium">{v}</dd>
                </div>
              ))}
            </dl>

            <section aria-labelledby="checks-h">
              <h3 id="checks-h" className="mb-2 font-display text-lg">
                Validation
              </h3>
              {d.checks.length === 0 ? (
                <p className="text-sm text-muted-foreground">No validation results recorded yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {d.checks.map((c) => (
                    <li key={c.rule} className="flex items-start gap-2 text-sm">
                      {c.passed ? (
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-label="Passed" />
                      ) : (
                        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-label="Failed" />
                      )}
                      <span className={cn(!c.passed && 'font-medium text-destructive')}>
                        {c.passed ? (RULE_LABEL[c.rule] ?? c.rule) : c.message}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="timeline-h">
              <h3 id="timeline-h" className="mb-2 font-display text-lg">
                Approval trail
              </h3>
              {d.timeline.length === 0 ? (
                <p className="text-sm text-muted-foreground">No decisions yet.</p>
              ) : (
                <ol className="space-y-3 border-l pl-4">
                  {d.timeline.map((t, i) => (
                    <li key={i} className="relative text-sm">
                      <span
                        aria-hidden
                        className={cn(
                          'absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-card',
                          t.action === 'REJECTED' || t.action === 'FAILED' ? 'bg-destructive' : 'bg-success',
                        )}
                      />
                      <p className="font-medium">
                        {LEVEL_LABEL[t.level] ?? t.level} · {t.action.toLowerCase()}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t.actedBy} · {t.actedAt}
                      </p>
                      {t.comment && <p className="mt-0.5 text-muted-foreground">“{t.comment}”</p>}
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section aria-labelledby="decide-h" className="rounded-lg border bg-muted/50 p-4">
              <h3 id="decide-h" className="mb-2 font-display text-lg">
                Your decision
              </h3>
              {level && actor ? (
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Acting as {actor.displayName} ({actor.userName})
                  </p>
                  {level !== 'ORACLE' && (
                    <div>
                      <label htmlFor="decision-comment" className="mb-1 block text-xs font-medium">
                        Comment <span className="font-normal text-muted-foreground">(required to reject)</span>
                      </label>
                      <textarea
                        id="decision-comment"
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        rows={2}
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() => act.mutate({ level, action: level === 'ORACLE' ? 'UPLOAD' : 'APPROVE' })}
                      disabled={act.isPending}
                    >
                      <Check className="h-4 w-4" />
                      {APPROVE_LABEL[level]}
                    </Button>
                    {level !== 'ORACLE' && (
                      <Button
                        variant="outline"
                        className="border-destructive/50 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                        onClick={() => act.mutate({ level, action: 'REJECT' })}
                        disabled={act.isPending || comment.trim() === ''}
                      >
                        <X className="h-4 w-4" />
                        Reject
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{actor ? waitingText(d, actor) : 'Loading your profile…'}</p>
              )}
              {error && (
                <p role="alert" className="mt-3 text-sm font-medium text-destructive">
                  {error}
                </p>
              )}
            </section>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
