import { InvoiceApp } from '@/components/invoice-app';
import { Suspense } from 'react';

// The page reads search params for its state, so it renders per request.
export const dynamic = 'force-dynamic';

export default function Home() {
  return (
    <Suspense>
      <InvoiceApp />
    </Suspense>
  );
}
