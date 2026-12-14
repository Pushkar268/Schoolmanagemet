import { Suspense } from 'react';
import { SchoolShell } from '@/components/school-shell';
import { ReportCardView } from './report-card-view';

export default function Page() {
  return (
    <SchoolShell>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <ReportCardView />
      </Suspense>
    </SchoolShell>
  );
}
