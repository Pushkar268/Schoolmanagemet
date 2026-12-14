import { Suspense } from 'react';
import { SchoolShell } from '@/components/school-shell';
import { ExamView } from './exam-view';

export default function Page() {
  return (
    <SchoolShell>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <ExamView />
      </Suspense>
    </SchoolShell>
  );
}
