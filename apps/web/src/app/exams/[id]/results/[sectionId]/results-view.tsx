'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { ResultsDto } from '@school/types';
import { useSchoolData } from '@/components/academics';
import { Badge, Button, Card, ErrorText } from '@/components/ui';

export function ResultsView() {
  const { id, sectionId } = useParams<{ id: string; sectionId: string }>();
  const { data, error } = useSchoolData<ResultsDto>(
    `/exams/${id}/results/${sectionId}`,
  );
  if (error) return <ErrorText>{error}</ErrorText>;
  if (!data) return <p className="text-muted">Loading…</p>;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href={`/exams/${id}`}
            className="text-sm text-brand hover:underline print:hidden"
          >
            ← {data.exam.name}
          </Link>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            {data.exam.name} results, {data.section.className}{' '}
            {data.section.name}
            {data.exam.status === 'draft' ? (
              <Badge tone="warn">Draft</Badge>
            ) : null}
          </h1>
        </div>
        <Button className="print:hidden" onClick={() => window.print()}>
          Print
        </Button>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th className="border-b border-line py-2 pr-2">Roll</th>
              <th className="border-b border-line py-2 pr-2">Student</th>
              {data.subjects.map((s) => (
                <th
                  key={s.paperId}
                  className="border-b border-line py-2 pr-2 text-right"
                >
                  {s.subjectName}
                  <span className="block text-xs font-normal">
                    /{s.maxMarks}
                  </span>
                </th>
              ))}
              <th className="border-b border-line py-2 pr-2 text-right">
                Total
              </th>
              <th className="border-b border-line py-2 pr-2 text-right">%</th>
              <th className="border-b border-line py-2 pr-2 text-right">
                Grade
              </th>
              <th className="border-b border-line py-2 print:hidden" />
            </tr>
          </thead>
          <tbody>
            {data.students.map((st) => (
              <tr key={st.studentId}>
                <td className="border-b border-line py-2 pr-2 text-muted">
                  {st.rollNumber ?? ''}
                </td>
                <td className="border-b border-line py-2 pr-2 font-medium">
                  {st.name}
                </td>
                {st.marks.map((m, i) => (
                  <td
                    key={data.subjects[i]!.paperId}
                    className={`border-b border-line py-2 pr-2 text-right ${!m.absent && m.marks !== null && m.marks < data.subjects[i]!.passMarks ? 'text-danger' : ''}`}
                  >
                    {m.absent ? 'AB' : (m.marks ?? '—')}
                  </td>
                ))}
                <td className="border-b border-line py-2 pr-2 text-right">
                  {st.summary.obtained}/{st.summary.max}
                </td>
                <td className="border-b border-line py-2 pr-2 text-right">
                  {st.summary.percent ?? '—'}
                </td>
                <td className="border-b border-line py-2 pr-2 text-right font-medium">
                  {st.summary.grade ?? '—'}
                </td>
                <td className="border-b border-line py-2 text-right print:hidden">
                  <Link
                    href={`/report-cards/${st.studentId}`}
                    className="text-brand hover:underline"
                  >
                    Report card
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
