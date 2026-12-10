'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { AcademicYearDto, ClassDto } from '@school/types';
import {
  academicYearSchema,
  classSchema,
  sectionSchema,
} from '@school/validation';
import { NotAllowed, SchoolShell } from '@/components/school-shell';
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

interface Member {
  userId: string;
  name: string;
  role: string;
}

function AcademicYears() {
  const [years, setYears] = useState<AcademicYearDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    schoolFetch<AcademicYearDto[]>('/setup/academic-years')
      .then(setYears)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const parsed = academicYearSchema.safeParse({
      ...data,
      isCurrent: data.isCurrent === 'on',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    setError(null);
    try {
      await schoolFetch('/setup/academic-years', 'POST', parsed.data);
      form.reset();
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function makeCurrent(id: string) {
    try {
      await schoolFetch(`/setup/academic-years/${id}/make-current`, 'POST');
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Card>
      <SectionTitle>Academic years</SectionTitle>
      <ul className="mb-4 flex flex-col divide-y divide-line">
        {years.map((y) => (
          <li
            key={y.id}
            className="flex items-center justify-between gap-3 py-2 text-sm"
          >
            <span>
              <span className="font-medium">{y.name}</span>{' '}
              <span className="text-muted">
                {formatDate(y.startDate)} to {formatDate(y.endDate)}
              </span>
            </span>
            {y.isCurrent ? (
              <Badge tone="good">Current</Badge>
            ) : (
              <Button variant="ghost" onClick={() => makeCurrent(y.id)}>
                Make current
              </Button>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex flex-wrap items-end gap-3">
        <div className="w-28">
          <Field label="Name" name="name" placeholder="2026-27" required />
        </div>
        <div className="w-44">
          <Field label="Starts" name="startDate" type="date" required />
        </div>
        <div className="w-44">
          <Field label="Ends" name="endDate" type="date" required />
        </div>
        <label className="flex items-center gap-2 pb-3 text-sm">
          <input type="checkbox" name="isCurrent" /> Current year
        </label>
        <Button type="submit" variant="outline">
          Add year
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function Classes() {
  const [classes, setClasses] = useState<ClassDto[]>([]);
  const [teachers, setTeachers] = useState<Member[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    schoolFetch<ClassDto[]>('/setup/classes')
      .then(setClasses)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);
  useEffect(() => {
    load();
    schoolFetch<Member[]>('/members')
      .then((m) => setTeachers(m.filter((x) => x.role === 'teacher')))
      .catch(() => setTeachers([]));
  }, [load]);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function addClass(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const parsed = classSchema.safeParse({
      name: data.name,
      sortOrder: Number(data.sortOrder || classes.length + 1),
    });
    if (!parsed.success)
      return setError(parsed.error.issues[0]?.message ?? 'Check the form');
    await run(() => schoolFetch('/setup/classes', 'POST', parsed.data));
    form.reset();
  }

  async function addSection(e: FormEvent<HTMLFormElement>, classId: string) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const parsed = sectionSchema.safeParse({
      classId,
      name: data.name,
      capacity: data.capacity ? Number(data.capacity) : null,
      classTeacherUserId: data.classTeacherUserId || null,
    });
    if (!parsed.success)
      return setError(parsed.error.issues[0]?.message ?? 'Check the form');
    await run(() => schoolFetch('/setup/sections', 'POST', parsed.data));
    form.reset();
  }

  return (
    <Card>
      <SectionTitle>Classes and sections</SectionTitle>
      <div className="flex flex-col gap-4">
        {classes.map((c) => (
          <div key={c.id} className="rounded-xl border border-line p-4">
            <p className="mb-2 font-medium">{c.name}</p>
            <ul className="mb-3 flex flex-col gap-2 text-sm">
              {c.sections.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3">
                  <span className="w-16 font-medium">
                    {c.name.replace(/^Class\s+/i, '')} {s.name}
                  </span>
                  <span className="w-28 text-muted">
                    {s.studentCount}
                    {s.capacity ? ` of ${s.capacity}` : ''} students
                  </span>
                  <select
                    aria-label={`Class teacher of ${c.name} ${s.name}`}
                    className="h-9 rounded-lg border border-line bg-white px-2"
                    value={s.classTeacher?.userId ?? ''}
                    onChange={(e) =>
                      run(() =>
                        schoolFetch(`/setup/sections/${s.id}`, 'PATCH', {
                          classTeacherUserId: e.target.value || null,
                        }),
                      )
                    }
                  >
                    <option value="">No class teacher</option>
                    {teachers.map((t) => (
                      <option key={t.userId} value={t.userId}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
            <form
              onSubmit={(e) => addSection(e, c.id)}
              className="flex flex-wrap items-end gap-2"
            >
              <div className="w-24">
                <Field label="Section" name="name" placeholder="A" required />
              </div>
              <div className="w-28">
                <Field label="Seats" name="capacity" inputMode="numeric" />
              </div>
              <div className="w-56">
                <SelectField
                  label="Class teacher"
                  name="classTeacherUserId"
                  defaultValue=""
                >
                  <option value="">None yet</option>
                  {teachers.map((t) => (
                    <option key={t.userId} value={t.userId}>
                      {t.name}
                    </option>
                  ))}
                </SelectField>
              </div>
              <Button type="submit" variant="outline">
                Add section
              </Button>
            </form>
          </div>
        ))}
      </div>
      <form onSubmit={addClass} className="mt-4 flex flex-wrap items-end gap-3">
        <div className="w-44">
          <Field label="New class" name="name" placeholder="Class 6" required />
        </div>
        <div className="w-28">
          <Field label="Order" name="sortOrder" inputMode="numeric" />
        </div>
        <Button type="submit" variant="outline">
          Add class
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function Setup() {
  const { can } = useSchool();
  if (!can('school.settings.manage')) return <NotAllowed />;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">School setup</h1>
      <AcademicYears />
      <Classes />
    </div>
  );
}

export default function SetupPage() {
  return (
    <SchoolShell>
      <Setup />
    </SchoolShell>
  );
}
