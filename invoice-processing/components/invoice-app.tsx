'use client';

import { ActorSwitcher } from '@/components/actor-switcher';
import { InvoiceSheet } from '@/components/invoice-sheet';
import { InvoiceTable } from '@/components/invoice-table';
import { NewInvoiceDialog } from '@/components/new-invoice-dialog';
import { StageRail } from '@/components/stage-rail';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { api, postJson } from '@/lib/api';
import { SCHEMA } from '@/lib/constants';
import { inrCompact } from '@/lib/fmt';
import {
  RULE_LABEL,
  STAGES,
  STAGE_LABEL,
  type Actor,
  type AppRole,
  type InvoiceList,
  type Stage,
  type Summary,
} from '@/lib/status';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FilePlus2, RefreshCw, Search, Upload } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

const PAGE = 25;

function defaultStage(role: AppRole): Stage | 'ALL' {
  if (role === 'TRANSPORT_APPROVER') return 'PENDING_TRANSPORT';
  if (role === 'AP_APPROVER') return 'PENDING_AP';
  return 'ALL';
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function headline(actor: Actor, summary: Summary): string {
  const get = (s: Stage) => summary.stages.find((x) => x.stage === s) ?? { count: 0, amount: 0 };
  const t = get('PENDING_TRANSPORT');
  const a = get('PENDING_AP');
  const o = get('READY_FOR_ORACLE');
  if (actor.role === 'TRANSPORT_APPROVER') {
    return `${plural(t.count, 'invoice')} worth ${inrCompact(t.amount)} ${t.count === 1 ? 'is' : 'are'} waiting for Transport approval.`;
  }
  if (actor.role === 'AP_APPROVER') {
    return `${plural(a.count, 'invoice')} worth ${inrCompact(a.amount)} ${a.count === 1 ? 'awaits' : 'await'} your approval, and ${o.count} ${o.count === 1 ? 'is' : 'are'} cleared for the Oracle upload.`;
  }
  const inFlight = t.count + a.count + o.count;
  return `${plural(inFlight, 'invoice')} worth ${inrCompact(t.amount + a.amount + o.amount)} ${inFlight === 1 ? 'is' : 'are'} moving through approval.`;
}

export function InvoiceApp() {
  const router = useRouter();
  const sp = useSearchParams();
  const qc = useQueryClient();

  const stageParam = sp.get('stage');
  const q = sp.get('q') ?? '';
  const openId = sp.get('invoice') ? Number(sp.get('invoice')) : null;

  const [search, setSearch] = useState(q);
  const [newOpen, setNewOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const setParams = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') p.delete(k);
      else p.set(k, v);
    }
    const qs = p.toString();
    router.replace(qs ? `?${qs}` : '?', { scroll: false });
  };

  useEffect(() => {
    if (search === q) return;
    const t = setTimeout(() => setParams({ q: search.trim() || null }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const me = useQuery({ queryKey: ['me'], queryFn: () => api<Actor>('/api/me') });
  const summary = useQuery({ queryKey: ['summary'], queryFn: () => api<Summary>('/api/summary') });
  const actor = me.data;

  const stage: Stage | 'ALL' =
    stageParam === 'ALL' ? 'ALL' : (STAGES as string[]).includes(stageParam ?? '') ? (stageParam as Stage) : actor ? defaultStage(actor.role) : 'ALL';

  const list = useInfiniteQuery({
    queryKey: ['invoices', stage, q],
    enabled: !!actor,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ limit: String(PAGE), offset: String(pageParam) });
      if (stage !== 'ALL') p.set('stage', stage);
      if (q) p.set('q', q);
      return api<InvoiceList>(`/api/invoices?${p.toString()}`);
    },
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((n, pg) => n + pg.rows.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
  });
  const rows = list.data?.pages.flatMap((p) => p.rows) ?? [];
  const total = list.data?.pages[0]?.total ?? 0;

  const upload = useMutation({
    mutationFn: () => postJson<{ uploaded: number; skipped: number }>('/api/oracle/upload', {}),
    onSuccess: (r) => {
      setNotice(`Marked ${plural(r.uploaded, 'invoice')} as uploaded to Oracle${r.skipped ? `; ${r.skipped} skipped` : ''}.`);
      void qc.invalidateQueries();
    },
    onError: (e: Error) => setNotice(e.message),
  });
  const revalidate = useMutation({
    mutationFn: () => postJson<{ stillFailing: number }>('/api/validate', {}),
    onSuccess: (r) => {
      setNotice(`Validation re-run. ${plural(r.stillFailing, 'invoice')} still failing.`);
      void qc.invalidateQueries();
    },
    onError: (e: Error) => setNotice(e.message),
  });

  const readyCount = summary.data?.stages.find((s) => s.stage === 'READY_FOR_ORACLE')?.count ?? 0;
  const canWrite = actor?.role === 'TRANSPORT_APPROVER' || actor?.role === 'AP_APPROVER';
  const maxFail = Math.max(1, ...(summary.data?.failures.map((f) => f.count) ?? [1]));

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="h-11 w-11 shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-semibold leading-none tracking-tight sm:text-4xl">Invoice Ledger</h1>
            <p className="mt-1 text-sm text-muted-foreground">Transport, then Accounts Payable, then Oracle.</p>
          </div>
        </div>
        <div className="flex items-end gap-2">
          <ActorSwitcher actor={actor} />
          <ThemeToggle />
        </div>
      </header>

      <p className="animate-rise mb-4 max-w-3xl font-display text-xl leading-snug sm:text-2xl" aria-live="polite">
        {actor && summary.data ? headline(actor, summary.data) : 'Loading the ledger…'}
      </p>
      {summary.error && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {(summary.error as Error).message}
        </p>
      )}

      <StageRail
        stages={summary.data?.stages}
        active={stage}
        role={actor?.role ?? 'NONE'}
        onSelect={(s) => setParams({ stage: s === 'ALL' ? 'ALL' : s })}
      />

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <section aria-labelledby="list-h" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 id="list-h" className="mr-auto font-display text-2xl">
              {stage === 'ALL' ? 'All invoices' : STAGE_LABEL[stage]}
            </h2>
            <div className="relative">
              <label htmlFor="search" className="sr-only">
                Search invoices
              </label>
              <Search aria-hidden className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                id="search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Invoice, vendor or trip"
                className="h-9 w-52 rounded-md border border-input bg-background pl-8 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            {stage !== 'ALL' && (
              <Button variant="ghost" size="sm" onClick={() => setParams({ stage: 'ALL' })}>
                Show all
              </Button>
            )}
            {canWrite && (
              <Button size="sm" onClick={() => setNewOpen(true)}>
                <FilePlus2 className="h-4 w-4" />
                New invoice
              </Button>
            )}
          </div>

          {stage === 'READY_FOR_ORACLE' && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 text-sm">
              <span className="mr-auto text-muted-foreground">
                {actor?.role === 'AP_APPROVER'
                  ? 'Export the file, load it into Oracle, then mark these invoices uploaded.'
                  : 'Only Accounts Payable approvers can export or mark uploads.'}
              </span>
              {actor?.role === 'AP_APPROVER' && (
                <>
                  <Button variant="outline" size="sm" asChild>
                    <a href="/api/export" download>
                      <Download className="h-4 w-4" />
                      Export CSV
                    </a>
                  </Button>
                  <Button
                    size="sm"
                    disabled={readyCount === 0 || upload.isPending}
                    onClick={() => {
                      if (window.confirm(`Mark ${plural(readyCount, 'invoice')} as uploaded to Oracle? This cannot be undone.`)) {
                        upload.mutate();
                      }
                    }}
                  >
                    <Upload className="h-4 w-4" />
                    Mark all uploaded
                  </Button>
                </>
              )}
            </div>
          )}
          {stage === 'VALIDATION_FAILED' && canWrite && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 text-sm">
              <span className="mr-auto text-muted-foreground">Invoices stay here until every check passes.</span>
              <Button variant="outline" size="sm" disabled={revalidate.isPending} onClick={() => revalidate.mutate()}>
                <RefreshCw className="h-4 w-4" />
                Re-run validation
              </Button>
            </div>
          )}
          {notice && (
            <p role="status" className="mb-3 rounded-md border bg-card px-3 py-2 text-sm">
              {notice}
            </p>
          )}

          <InvoiceTable
            rows={rows}
            total={total}
            loading={!actor || list.isLoading}
            error={list.error ? (list.error as Error).message : null}
            hasMore={!!list.hasNextPage}
            loadingMore={list.isFetchingNextPage}
            selectedId={openId}
            onOpen={(id) => setParams({ invoice: String(id) })}
            onMore={() => void list.fetchNextPage()}
          />
        </section>

        <aside aria-labelledby="fail-h" className="min-w-0">
          <h2 id="fail-h" className="mb-3 font-display text-2xl">
            Why invoices fail
          </h2>
          {summary.data && summary.data.failures.length === 0 && (
            <p className="text-sm text-muted-foreground">No invoices are failing validation.</p>
          )}
          <ul className="space-y-3">
            {summary.data?.failures.map((f) => (
              <li key={f.rule}>
                <button
                  type="button"
                  onClick={() => setParams({ stage: 'VALIDATION_FAILED' })}
                  className="w-full rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate">{RULE_LABEL[f.rule] ?? f.rule}</span>
                    <span className="font-medium">{f.count}</span>
                  </span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-border/60">
                    <span
                      className="animate-grow-x block h-full rounded-full bg-destructive"
                      style={{ width: `${(f.count / maxFail) * 100}%` }}
                    />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
            Source: {SCHEMA}. Amounts in INR. Counts as of {summary.data ? new Date(summary.data.asOf).toLocaleTimeString() : '…'}; times in
            the approval trail are recorded server time.
          </p>
        </aside>
      </div>

      <InvoiceSheet id={openId} actor={actor} onClose={() => setParams({ invoice: null })} />
      <NewInvoiceDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        onCreated={(id, status) => {
          setNotice(
            status === 'VALIDATION_FAILED'
              ? 'The invoice failed validation. Open it to see which checks failed.'
              : 'The invoice passed validation and is now with Transport.',
          );
          setParams({ invoice: String(id) });
        }}
      />
    </main>
  );
}
