import { Suspense } from 'react';
import { SchoolShell } from '@/components/school-shell';
import { ApplicationView } from './application-view';

export default function ApplicationPage() {
  return (
    <SchoolShell>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <ApplicationView />
      </Suspense>
    </SchoolShell>
  );
}
