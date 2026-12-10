import { Suspense } from 'react';
import { SchoolShell } from '@/components/school-shell';
import { ReceiptView } from './receipt-view';

export default function ReceiptPage() {
  return (
    <SchoolShell>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <ReceiptView />
      </Suspense>
    </SchoolShell>
  );
}
