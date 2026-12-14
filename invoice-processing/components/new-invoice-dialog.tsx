'use client';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { api, postJson } from '@/lib/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

const INPUT =
  'h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

function Field({ label, id, hint, children }: { label: string; id: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-xs font-medium">
        {label}
        {hint && <span className="font-normal text-muted-foreground"> {hint}</span>}
      </label>
      {children}
    </div>
  );
}

const money = (n: number) => (Number.isFinite(n) ? (Math.round(n * 100) / 100).toFixed(2) : '');

export function NewInvoiceDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (id: number, status: string) => void;
}) {
  const qc = useQueryClient();
  const vendors = useQuery({
    queryKey: ['vendors'],
    queryFn: () => api<{ id: number; name: string }[]>('/api/vendors'),
    enabled: open,
  });

  const [form, setForm] = useState({
    invoiceNumber: '',
    vendorId: '',
    tripRef: '',
    invoiceDate: new Date().toISOString().slice(0, 10),
    net: '',
    tax: '',
    total: '',
  });
  const [totalTouched, setTotalTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const onNet = (value: string) =>
    setForm((f) => {
      const net = Number.parseFloat(value);
      const tax = Number.isFinite(net) ? money(net * 0.18) : '';
      const total = Number.isFinite(net) ? money(net * 1.18) : '';
      return { ...f, net: value, tax, total: totalTouched ? f.total : total };
    });

  const submit = useMutation({
    mutationFn: () => postJson<{ id: number; status: string }>('/api/invoices', form),
    onSuccess: (res) => {
      void qc.invalidateQueries();
      setError(null);
      onOpenChange(false);
      onCreated(res.id, res.status);
    },
    onError: (e: Error) => setError(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">New invoice</DialogTitle>
          <DialogDescription>
            It is validated as soon as you submit. Edit the total to see the amount check fail.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid grid-cols-2 gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            submit.mutate();
          }}
        >
          <Field label="Invoice number" id="f-number">
            <input id="f-number" required className={INPUT} value={form.invoiceNumber} onChange={(e) => set('invoiceNumber', e.target.value)} />
          </Field>
          <Field label="Invoice date" id="f-date">
            <input id="f-date" type="date" required className={INPUT} value={form.invoiceDate} onChange={(e) => set('invoiceDate', e.target.value)} />
          </Field>
          <div className="col-span-2">
            <Field label="Vendor" id="f-vendor">
              <select id="f-vendor" required className={INPUT} value={form.vendorId} onChange={(e) => set('vendorId', e.target.value)}>
                <option value="">{vendors.isLoading ? 'Loading vendors…' : 'Choose a vendor'}</option>
                {vendors.data?.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="col-span-2">
            <Field label="Trip reference" id="f-trip" hint="e.g. TRIP-00012">
              <input id="f-trip" className={INPUT} value={form.tripRef} onChange={(e) => set('tripRef', e.target.value)} />
            </Field>
          </div>
          <Field label="Net amount (₹)" id="f-net">
            <input id="f-net" required inputMode="decimal" className={INPUT} value={form.net} onChange={(e) => onNet(e.target.value)} />
          </Field>
          <Field label="Tax (₹)" id="f-tax">
            <input id="f-tax" required inputMode="decimal" className={INPUT} value={form.tax} onChange={(e) => set('tax', e.target.value)} />
          </Field>
          <div className="col-span-2">
            <Field label="Total (₹)" id="f-total" hint="net + tax">
              <input
                id="f-total"
                required
                inputMode="decimal"
                className={INPUT}
                value={form.total}
                onChange={(e) => {
                  setTotalTouched(true);
                  set('total', e.target.value);
                }}
              />
            </Field>
          </div>
          {error && (
            <p role="alert" className="col-span-2 text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          <DialogFooter className="col-span-2 mt-2 gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submit.isPending}>
              {submit.isPending ? 'Validating…' : 'Submit and validate'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
