'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { ClassDto, Paged, StudentSummaryDto } from '@school/types';
import { NotAllowed, SchoolShell } from '@/components/school-shell';
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  SelectField,
} from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { fullName } from '@/lib/format';
import { useSchool } from '@/lib/use-school';

const PAGE_SIZE = 50;

function StudentList() {
  const { can } = useSchool();
  const allowed = can('students.read');
  const [classes, setClasses] = useState<ClassDto[]>([]);
  const [search, setSearch] = useState('');
  const [placement, setPlacement] = useState('');
  const [status, setStatus] = useState('active');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<StudentSummaryDto> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!allowed) return;
    schoolFetch<ClassDto[]>('/setup/classes')
      .then(setClasses)
      .catch(() => setClasses([]));
  }, [allowed]);

  useEffect(() => {
    if (!allowed) return;
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (search.trim()) params.set('search', search.trim());
    if (status) params.set('status', status);
    if (placement.startsWith('class:'))
      params.set('classId', placement.slice(6));
    if (placement.startsWith('section:')) {
      params.set('sectionId', placement.slice(8));
    }
    const timer = setTimeout(() => {
      schoolFetch<Paged<StudentSummaryDto>>(`/students?${params}`)
        .then(setData)
        .catch((e: unknown) => setError(errorMessage(e)));
    }, 200);
    return () => clearTimeout(timer);
  }, [allowed, search, placement, status, page]);

  if (!allowed) return <NotAllowed />;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Students</h1>
      <Card>
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="w-72">
            <Field
              label="Search"
              placeholder="Name, admission number or parent's mobile"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="w-56">
            <SelectField
              label="Class"
              value={placement}
              onChange={(e) => {
                setPlacement(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All classes</option>
              {classes.map((c) => (
                <optgroup key={c.id} label={c.name}>
                  <option value={`class:${c.id}`}>All of {c.name}</option>
                  {c.sections.map((s) => (
                    <option key={s.id} value={`section:${s.id}`}>
                      {c.name} {s.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </SelectField>
          </div>
          <div className="w-40">
            <SelectField
              label="Status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="active">Studying</option>
              <option value="left">Left</option>
              <option value="">All</option>
            </SelectField>
          </div>
        </div>
        <ErrorText>{error}</ErrorText>
        {data && data.items.length === 0 ? (
          <p className="text-sm text-muted">No students match.</p>
        ) : null}
        {data && data.items.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">Admission no.</th>
                  <th className="py-2 pr-3 font-medium">Name</th>
                  <th className="py-2 pr-3 font-medium">Class</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((s) => (
                  <tr key={s.id} className="border-t border-line">
                    <td className="py-2 pr-3 tabular-nums">
                      {s.admissionNumber}
                    </td>
                    <td className="py-2 pr-3">
                      <Link
                        href={`/students/${s.id}`}
                        className="font-medium text-brand hover:underline"
                      >
                        {fullName(s)}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">{s.currentClass ?? '—'}</td>
                    <td className="py-2">
                      <Badge tone={s.status === 'active' ? 'good' : 'neutral'}>
                        {s.status === 'active' ? 'Studying' : 'Left'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {data && pages > 1 ? (
          <div className="mt-4 flex items-center gap-3 text-sm">
            <Button
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span className="text-muted">
              Page {page} of {pages} · {data.total} students
            </span>
            <Button
              variant="outline"
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        ) : null}
      </Card>
    </div>
  );
}

export default function StudentsPage() {
  return (
    <SchoolShell>
      <StudentList />
    </SchoolShell>
  );
}
