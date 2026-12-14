'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import type { AcademicYearDto, ExamDto, ReportCardDto } from '@school/types';
import { examSchema } from '@school/validation';
import {
  MyStudentPicker,
  NoStudents,
  ReportCard,
  useMyStudents,
  useSchoolData,
  useStaffScope,
} from '@/components/academics';
import { NotAllowed, SchoolShell } from '@/components/school-shell';
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  SectionTitle,
} from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useSchool } from '@/lib/use-school';

function NewExam({ onCreated }: { onCreated: () => void }) {
  const { data: years } = useSchoolData<AcademicYearDto[]>(
    '/setup/academic-years',
  );
  const [error, setError] = useState<string | null>(null);
  const year = years?.find((y) => y.isCurrent);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!year) return;
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form));
    const parsed = examSchema.safeParse({
      academicYearId: year.id,
      name: d.name,
      startsOn: d.startsOn || null,
      endsOn: d.endsOn || null,
    });
    if (!parsed.success)
      return setError(parsed.error.issues[0]?.message ?? 'Check the form');
    setError(null);
    try {
      await schoolFetch('/exams', 'POST', parsed.data);
      form.reset();
      onCreated();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (!year) return null;
  return (
    <Card>
      <SectionTitle>New exam, {year.name}</SectionTitle>
      <form onSubmit={add} className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <Field label="Name" name="name" placeholder="Term 1" required />
        </div>
        <div className="w-44">
          <Field label="First day" name="startsOn" type="date" />
        </div>
        <div className="w-44">
          <Field label="Last day" name="endsOn" type="date" />
        </div>
        <Button type="submit" variant="outline">
          Add exam
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function StaffExams() {
  const { can } = useSchool();
  const [version, setVersion] = useState(0);
  const { data, error } = useSchoolData<ExamDto[]>('/exams', version);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Exams and report cards</h1>
      <Card>
        <SectionTitle>This year&apos;s exams</SectionTitle>
        <ErrorText>{error}</ErrorText>
        {data && data.length === 0 ? (
          <p className="text-sm text-muted">No exams yet.</p>
        ) : null}
        <ul className="flex flex-col divide-y divide-line text-sm">
          {(data ?? []).map((e) => (
            <li
              key={e.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <span className="flex flex-col">
                <Link
                  href={`/exams/${e.id}`}
                  className="font-medium text-brand hover:underline"
                >
                  {e.name}
                </Link>
                <span className="text-muted">
                  {e.startsOn
                    ? `${formatDate(e.startsOn)} to ${formatDate(e.endsOn)}`
                    : 'Dates not set'}
                </span>
              </span>
              <span className="flex items-center gap-3">
                <span className="text-muted">
                  Marks {e.progress.entered} of {e.progress.expected}
                </span>
                {e.status === 'published' ? (
                  <Badge tone="good">Published</Badge>
                ) : (
                  <Badge tone="warn">Draft</Badge>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      {can('exams.manage') ? (
        <NewExam onCreated={() => setVersion((v) => v + 1)} />
      ) : null}
    </div>
  );
}

function FamilyResults() {
  const { students, current, setPicked, loaded } = useMyStudents();
  const { data, error } = useSchoolData<ReportCardDto>(
    current ? `/my/students/${current.studentId}/report-card` : null,
  );
  if (!current) return <NoStudents loaded={loaded} />;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <h1 className="text-xl font-semibold">Results, {current.name}</h1>
        <Button onClick={() => window.print()}>Print or save as PDF</Button>
      </div>
      <div className="print:hidden">
        <MyStudentPicker
          students={students}
          current={current}
          onPick={setPicked}
        />
      </div>
      <ErrorText>{error}</ErrorText>
      {data ? <ReportCard card={data} /> : null}
    </div>
  );
}

function ExamsHome() {
  const { can } = useSchool();
  const { staff } = useStaffScope('marks.read');
  if (staff) return <StaffExams />;
  if (can('marks.read')) return <FamilyResults />;
  return <NotAllowed />;
}

export default function ExamsPage() {
  return (
    <SchoolShell>
      <ExamsHome />
    </SchoolShell>
  );
}
