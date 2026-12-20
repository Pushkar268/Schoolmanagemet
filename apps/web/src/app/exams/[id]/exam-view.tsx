'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { ClassDto, ExamDetailDto, SubjectDto } from '@school/types';
import { examPaperSchema, unpublishSchema } from '@school/validation';
import { useSchoolData } from '@/components/academics';
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  SectionTitle,
  SelectField,
} from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useSchool } from '@/lib/use-school';

function AddPaper({
  examId,
  onAdded,
}: {
  examId: string;
  onAdded: () => void;
}) {
  const { data: classes } = useSchoolData<ClassDto[]>('/setup/classes');
  const { data: subjects } = useSchoolData<SubjectDto[]>('/academics/subjects');
  const [error, setError] = useState<string | null>(null);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form));
    const parsed = examPaperSchema.safeParse({
      classId: d.classId,
      subjectId: d.subjectId,
      maxMarks: Number(d.maxMarks),
      passMarks: Number(d.passMarks),
      heldOn: d.heldOn || null,
    });
    if (!parsed.success)
      return setError(parsed.error.issues[0]?.message ?? 'Check the form');
    setError(null);
    try {
      await schoolFetch(`/exams/${examId}/papers`, 'POST', parsed.data);
      onAdded();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Card>
      <SectionTitle>Add a paper</SectionTitle>
      <form onSubmit={add} className="flex flex-wrap items-end gap-3">
        <div className="w-40">
          <SelectField label="Class" name="classId" required>
            <option value="">Pick</option>
            {(classes ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="w-44">
          <SelectField label="Subject" name="subjectId" required>
            <option value="">Pick</option>
            {(subjects ?? [])
              .filter((s) => s.active)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </SelectField>
        </div>
        <div className="w-24">
          <Field
            label="Out of"
            name="maxMarks"
            type="number"
            min={1}
            defaultValue={100}
            required
          />
        </div>
        <div className="w-24">
          <Field
            label="Pass marks"
            name="passMarks"
            type="number"
            min={0}
            defaultValue={33}
            required
          />
        </div>
        <div className="w-44">
          <Field label="Date" name="heldOn" type="date" />
        </div>
        <Button type="submit" variant="outline">
          Add paper
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

export function ExamView() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSchool();
  const [version, setVersion] = useState(0);
  const { data: exam, error } = useSchoolData<ExamDetailDto>(
    `/exams/${id}`,
    version,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const reload = () => setVersion((v) => v + 1);

  async function act(fn: () => Promise<unknown>) {
    setActionError(null);
    try {
      await fn();
      reload();
    } catch (e) {
      setActionError(errorMessage(e));
    }
  }

  function unpublish() {
    const reason = window.prompt('Why are you unpublishing these results?');
    if (reason === null) return;
    const parsed = unpublishSchema.safeParse({ reason });
    if (!parsed.success)
      return setActionError(parsed.error.issues[0]?.message ?? 'Say why');
    void act(() => schoolFetch(`/exams/${id}/unpublish`, 'POST', parsed.data));
  }

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!exam) return <p className="text-muted">Loading…</p>;
  const draft = exam.status === 'draft';
  const sections = exam.papers
    .flatMap((p) =>
      p.sections.map((s) => ({
        id: s.sectionId,
        label: `${p.className} ${s.sectionName}`,
      })),
    )
    .filter((s, i, all) => all.findIndex((x) => x.id === s.id) === i);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/exams" className="text-sm text-brand hover:underline">
            ← Exams
          </Link>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            {exam.name}
            {draft ? (
              <Badge tone="warn">Draft</Badge>
            ) : (
              <Badge tone="good">Published</Badge>
            )}
          </h1>
          <p className="text-sm text-muted">
            {exam.academicYearName}
            {exam.startsOn
              ? `, ${formatDate(exam.startsOn)} to ${formatDate(exam.endsOn)}`
              : ''}
            . Marks entered {exam.progress.entered} of {exam.progress.expected}.
          </p>
        </div>
        {can('marks.publish') ? (
          draft ? (
            <Button
              onClick={() => {
                const missing = exam.progress.expected - exam.progress.entered;
                if (
                  missing > 0 &&
                  !window.confirm(
                    `${missing} marks are not entered yet. Publish anyway?`,
                  )
                )
                  return;
                void act(() => schoolFetch(`/exams/${id}/publish`, 'POST'));
              }}
            >
              Publish results
            </Button>
          ) : (
            <Button variant="danger" onClick={unpublish}>
              Unpublish
            </Button>
          )
        ) : null}
      </div>
      <ErrorText>{actionError}</ErrorText>

      <Card>
        <SectionTitle>Papers</SectionTitle>
        {exam.papers.length === 0 ? (
          <p className="text-sm text-muted">No papers yet.</p>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-left text-muted">
                <th className="border-b border-line py-2">Class</th>
                <th className="border-b border-line py-2">Subject</th>
                <th className="border-b border-line py-2">Out of</th>
                <th className="border-b border-line py-2">Sections</th>
                <th className="border-b border-line py-2" />
              </tr>
            </thead>
            <tbody>
              {exam.papers.map((p) => (
                <tr key={p.id} className="align-top">
                  <td className="border-b border-line py-2">{p.className}</td>
                  <td className="border-b border-line py-2 font-medium">
                    {p.subjectName}
                  </td>
                  <td className="border-b border-line py-2">
                    {p.maxMarks} (pass {p.passMarks})
                  </td>
                  <td className="border-b border-line py-2">
                    <ul className="flex flex-col gap-1">
                      {p.sections.map((s) => (
                        <li
                          key={s.sectionId}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <Link
                            href={`/exams/papers/${p.id}/${s.sectionId}`}
                            className="text-brand hover:underline"
                          >
                            {s.sectionName}:{' '}
                            {s.canEnter ? 'enter marks' : 'view marks'}
                          </Link>
                          <span className="text-muted">
                            {s.entered}/{s.enrolled}
                            {s.teacher ? `, ${s.teacher.name}` : ''}
                          </span>
                          {s.enrolled > 0 && s.entered === s.enrolled ? (
                            <Badge tone="good">Done</Badge>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="border-b border-line py-2 text-right">
                    {draft && can('records.delete') ? (
                      <Button
                        variant="ghost"
                        onClick={() =>
                          act(() =>
                            schoolFetch(`/exams/papers/${p.id}`, 'DELETE'),
                          )
                        }
                      >
                        Remove
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {sections.length > 0 ? (
        <Card>
          <SectionTitle>Results by section</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {sections.map((s) => (
              <Link
                key={s.id}
                href={`/exams/${id}/results/${s.id}`}
                className="rounded-lg border border-line px-3 py-2 text-sm hover:border-brand"
              >
                {s.label}
              </Link>
            ))}
          </div>
        </Card>
      ) : null}

      {draft && can('exams.manage') ? (
        <AddPaper examId={id} onAdded={reload} />
      ) : null}
    </div>
  );
}
