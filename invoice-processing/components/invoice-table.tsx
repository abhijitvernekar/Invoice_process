'use client';

import { Stamp } from '@/components/stamp';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { inrExact, shortDate } from '@/lib/fmt';
import type { InvoiceRow } from '@/lib/status';
import { cn } from '@/lib/utils';

interface Props {
  rows: InvoiceRow[];
  total: number;
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  loadingMore: boolean;
  selectedId: number | null;
  onOpen: (id: number) => void;
  onMore: () => void;
}

export function InvoiceTable({ rows, total, loading, error, hasMore, loadingMore, selectedId, onOpen, onMore }: Props) {
  if (error) {
    return (
      <div role="alert" className="rounded-lg border border-destructive/40 bg-card p-6 text-sm text-destructive">
        {error}
      </div>
    );
  }
  if (loading) {
    return (
      <div className="space-y-2 rounded-lg border bg-card p-4" aria-busy="true" aria-label="Loading invoices">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border bg-card p-10 text-center">
        <p className="font-display text-xl">Nothing here</p>
        <p className="mt-1 text-sm text-muted-foreground">No invoices match this stage or search.</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Invoice</TableHead>
            <TableHead className="hidden md:table-cell">Trip</TableHead>
            <TableHead className="hidden sm:table-cell">Date</TableHead>
            <TableHead numeric>Amount</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow
              key={r.id}
              onClick={() => onOpen(r.id)}
              className={cn('cursor-pointer', selectedId === r.id && 'bg-accent')}
            >
              <TableCell className="max-w-[14rem] sm:max-w-none">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpen(r.id);
                  }}
                  className="block w-full min-w-0 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="block truncate font-mono text-[13px] font-medium">{r.invoiceNumber}</span>
                  <span className="block truncate text-xs text-muted-foreground">{r.vendor}</span>
                </button>
              </TableCell>
              <TableCell className="hidden font-mono text-xs text-muted-foreground md:table-cell">{r.tripRef}</TableCell>
              <TableCell className="hidden text-muted-foreground sm:table-cell">{shortDate(r.invoiceDate)}</TableCell>
              <TableCell numeric>{inrExact(r.total)}</TableCell>
              <TableCell>
                <Stamp status={r.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
        <span>
          Showing {rows.length} of {total}
        </span>
        {hasMore && (
          <Button variant="outline" size="sm" onClick={onMore} disabled={loadingMore}>
            {loadingMore ? 'Loading…' : 'Show more'}
          </Button>
        )}
      </div>
    </div>
  );
}
