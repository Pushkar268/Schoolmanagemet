'use client';

import { useParams } from 'next/navigation';
import type { ReportCardDto } from '@school/types';
import { ReportCard, useSchoolData } from '@/components/academics';
import { Button, ErrorText } from '@/components/ui';

/** Staff view of a student's report card; draft exams are marked. */
export function ReportCardView() {
  const { studentId } = useParams<{ studentId: string }>();
  const { data, error } = useSchoolData<ReportCardDto>(
    `/exams/report-cards/${studentId}`,
  );
  if (error) return <ErrorText>{error}</ErrorText>;
  if (!data) return <p className="text-muted">Loading…</p>;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 print:hidden">
        <Button onClick={() => window.print()}>Print or save as PDF</Button>
        <Button variant="outline" onClick={() => window.history.back()}>
          Back
        </Button>
      </div>
      <ReportCard card={data} />
    </div>
  );
}
