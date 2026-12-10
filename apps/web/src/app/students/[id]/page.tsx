import { Suspense } from 'react';
import { SchoolShell } from '@/components/school-shell';
import { StudentView } from './student-view';

export default function StudentPage() {
  return (
    <SchoolShell>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <StudentView />
      </Suspense>
    </SchoolShell>
  );
}
