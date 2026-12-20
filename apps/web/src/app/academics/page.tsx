'use client';

import { useState, type FormEvent } from 'react';
import type {
  AcademicYearDto,
  PeriodDto,
  SubjectDto,
  TeachingAssignmentDto,
} from '@school/types';
import { periodSchema, subjectSchema } from '@school/validation';
import { SectionPicker, useSchoolData } from '@/components/academics';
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
import { useSchool } from '@/lib/use-school';

interface Member {
  userId: string;
  name: string;
  role: string;
}

function Subjects({ onChange }: { onChange: () => void }) {
  const [version, setVersion] = useState(0);
  const { data } = useSchoolData<SubjectDto[]>('/academics/subjects', version);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      setVersion((v) => v + 1);
      onChange();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form));
    const parsed = subjectSchema.safeParse({
      name: d.name,
      code: d.code,
      sortOrder: Number(d.sortOrder || (data?.length ?? 0) + 1),
    });
    if (!parsed.success)
      return setError(parsed.error.issues[0]?.message ?? 'Check the form');
    await run(() => schoolFetch('/academics/subjects', 'POST', parsed.data));
    form.reset();
  }

  return (
    <Card>
      <SectionTitle>Subjects</SectionTitle>
      <ul className="mb-4 flex flex-col divide-y divide-line text-sm">
        {(data ?? []).map((s) => (
          <li
            key={s.id}
            className="flex items-center justify-between gap-3 py-2"
          >
            <span>
              <span className="font-medium">{s.name}</span>{' '}
              {s.code ? <span className="text-muted">{s.code}</span> : null}{' '}
              {!s.active ? <Badge>Not taught</Badge> : null}
            </span>
            <Button
              variant="ghost"
              onClick={() =>
                run(() =>
                  schoolFetch(`/academics/subjects/${s.id}`, 'PATCH', {
                    active: !s.active,
                  }),
                )
              }
            >
              {s.active ? 'Stop teaching' : 'Teach again'}
            </Button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <Field
            label="Subject"
            name="name"
            placeholder="Mathematics"
            required
          />
        </div>
        <div className="w-24">
          <Field label="Code" name="code" placeholder="MAT" />
        </div>
        <div className="w-20">
          <Field label="Order" name="sortOrder" type="number" min={0} />
        </div>
        <Button type="submit" variant="outline">
          Add subject
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function Periods() {
  const { can } = useSchool();
  const [version, setVersion] = useState(0);
  const { data } = useSchoolData<PeriodDto[]>('/academics/periods', version);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      setVersion((v) => v + 1);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form));
    const parsed = periodSchema.safeParse({
      name: d.name,
      startTime: d.startTime,
      endTime: d.endTime,
      sortOrder: Number(d.sortOrder || (data?.length ?? 0) + 1),
      isBreak: d.isBreak === 'on',
    });
    if (!parsed.success)
      return setError(parsed.error.issues[0]?.message ?? 'Check the form');
    await run(() => schoolFetch('/academics/periods', 'POST', parsed.data));
    form.reset();
  }

  return (
    <Card>
      <SectionTitle>Periods (bell schedule)</SectionTitle>
      <ul className="mb-4 flex flex-col divide-y divide-line text-sm">
        {(data ?? []).map((p) => (
          <li
            key={p.id}
            className="flex items-center justify-between gap-3 py-2"
          >
            <span>
              <span className="font-medium">{p.name}</span>{' '}
              <span className="text-muted">
                {p.startTime}–{p.endTime}
              </span>{' '}
              {p.isBreak ? <Badge>Break</Badge> : null}
            </span>
            {can('records.delete') ? (
              <Button
                variant="danger"
                onClick={() =>
                  run(() => schoolFetch(`/academics/periods/${p.id}`, 'DELETE'))
                }
              >
                Remove
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex flex-wrap items-end gap-3">
        <div className="w-32">
          <Field label="Name" name="name" placeholder="Period 1" required />
        </div>
        <div className="w-32">
          <Field label="Starts" name="startTime" type="time" required />
        </div>
        <div className="w-32">
          <Field label="Ends" name="endTime" type="time" required />
        </div>
        <div className="w-20">
          <Field label="Order" name="sortOrder" type="number" min={0} />
        </div>
        <label className="flex items-center gap-2 pb-3 text-sm">
          <input type="checkbox" name="isBreak" /> Break
        </label>
        <Button type="submit" variant="outline">
          Add period
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function Teachers({ subjectsVersion }: { subjectsVersion: number }) {
  const [sectionId, setSectionId] = useState('');
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const { data: years } = useSchoolData<AcademicYearDto[]>(
    '/setup/academic-years',
  );
  const { data: subjects } = useSchoolData<SubjectDto[]>(
    '/academics/subjects',
    subjectsVersion,
  );
  const { data: members } = useSchoolData<Member[]>('/members');
  const { data: assignments } = useSchoolData<TeachingAssignmentDto[]>(
    '/academics/assignments',
    version,
  );
  const year = years?.find((y) => y.isCurrent);
  const teachers = (members ?? []).filter((m) => m.role === 'teacher');

  async function assign(subjectId: string, teacherUserId: string) {
    if (!year) return;
    setError(null);
    try {
      await schoolFetch('/academics/assignments', 'PUT', {
        academicYearId: year.id,
        sectionId,
        subjectId,
        teacherUserId: teacherUserId || null,
      });
      setVersion((v) => v + 1);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Card>
      <SectionTitle>
        Who teaches what{year ? `, ${year.name}` : ''}
      </SectionTitle>
      {!year ? (
        <p className="text-sm text-muted">
          Set the current academic year in School setup first.
        </p>
      ) : (
        <>
          <div className="mb-4 max-w-xs">
            <SectionPicker value={sectionId} onChange={setSectionId} />
          </div>
          {sectionId ? (
            <ul className="flex flex-col divide-y divide-line text-sm">
              {(subjects ?? [])
                .filter((s) => s.active)
                .map((s) => {
                  const current = assignments?.find(
                    (a) => a.sectionId === sectionId && a.subjectId === s.id,
                  );
                  return (
                    <li
                      key={s.id}
                      className="flex items-center justify-between gap-3 py-2"
                    >
                      <span className="font-medium">{s.name}</span>
                      <select
                        aria-label={`Teacher of ${s.name}`}
                        className="h-9 w-56 rounded-lg border border-line bg-white px-2"
                        value={current?.teacher.userId ?? ''}
                        onChange={(e) => assign(s.id, e.target.value)}
                      >
                        <option value="">Not assigned</option>
                        {teachers.map((t) => (
                          <option key={t.userId} value={t.userId}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </li>
                  );
                })}
            </ul>
          ) : null}
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function AcademicsSetup() {
  const { can } = useSchool();
  const [subjectsVersion, setSubjectsVersion] = useState(0);
  if (!can('school.settings.manage')) return <NotAllowed />;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Subjects and teachers</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        <Subjects onChange={() => setSubjectsVersion((v) => v + 1)} />
        <Periods />
      </div>
      <Teachers subjectsVersion={subjectsVersion} />
    </div>
  );
}

export default function AcademicsPage() {
  return (
    <SchoolShell>
      <AcademicsSetup />
    </SchoolShell>
  );
}
