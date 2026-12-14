import { Suspense } from 'react';
import { SchoolShell } from '@/components/school-shell';
import { ResultsView } from './results-view';

export default function Page() {
  return (
    <SchoolShell>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <ResultsView />
      </Suspense>
    </SchoolShell>
  );
}
