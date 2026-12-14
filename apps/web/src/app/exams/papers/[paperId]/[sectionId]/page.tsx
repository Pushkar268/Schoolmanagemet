import { Suspense } from 'react';
import { SchoolShell } from '@/components/school-shell';
import { MarksView } from './marks-view';

export default function Page() {
  return (
    <SchoolShell>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <MarksView />
      </Suspense>
    </SchoolShell>
  );
}
