import { Suspense } from 'react';
import { SchoolShell } from '@/components/school-shell';
import { StructureView } from './structure-view';

export default function StructurePage() {
  return (
    <SchoolShell>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <StructureView />
      </Suspense>
    </SchoolShell>
  );
}
