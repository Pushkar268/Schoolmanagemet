import { Suspense } from 'react';
import { SchoolShell } from '@/components/school-shell';
import { LedgerView } from './ledger-view';

export default function StudentFeesPage() {
  return (
    <SchoolShell>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <LedgerView />
      </Suspense>
    </SchoolShell>
  );
}
