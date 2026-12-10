'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { FeesSummaryDto, Paged, StudentSummaryDto } from '@school/types';
import { FeesNav, Stat, money, useFeesStaff } from '@/components/fees';
import { NotAllowed, SchoolShell } from '@/components/school-shell';
import { Card, ErrorText, Field, SectionTitle } from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { fullName } from '@/lib/format';
import { useSchool } from '@/lib/use-school';
import { MyFees } from './my-fees';

function FindStudent() {
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<StudentSummaryDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const shown = search.trim().length >= 2 ? found : [];

  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) return;
    const timer = setTimeout(() => {
      schoolFetch<Paged<StudentSummaryDto>>(
        `/students?${new URLSearchParams({ search: q, pageSize: '10', status: 'active' })}`,
      )
        .then((r) => setFound(r.items))
        .catch((e: unknown) => setError(errorMessage(e)));
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  return (
    <Card>
      <SectionTitle>Collect fees</SectionTitle>
      <div className="max-w-md">
        <Field
          label="Find a student"
          placeholder="Name, admission number or parent's mobile"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus
        />
      </div>
      <ErrorText>{error}</ErrorText>
      {shown.length > 0 ? (
        <ul className="mt-3 divide-y divide-line text-sm">
          {shown.map((s) => (
            <li key={s.id} className="py-2">
              <Link
                href={`/fees/students/${s.id}`}
                className="font-medium text-brand hover:underline"
              >
                {fullName(s)}
              </Link>
              <span className="ml-2 text-muted">
                {s.admissionNumber} · {s.currentClass ?? 'No class this year'}
              </span>
            </li>
          ))}
        </ul>
      ) : search.trim().length >= 2 ? (
        <p className="mt-3 text-sm text-muted">No students match.</p>
      ) : null}
    </Card>
  );
}

function StaffOverview() {
  const { can } = useSchool();
  const [summary, setSummary] = useState<FeesSummaryDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    schoolFetch<FeesSummaryDto>('/fees/summary')
      .then(setSummary)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Fees</h1>
      <FeesNav />
      <ErrorText>{error}</ErrorText>
      {summary ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <Stat
            label="Collected today"
            value={money(summary.collectedTodayPaise)}
          />
          <Stat
            label="Collected this month"
            value={money(summary.collectedThisMonthPaise)}
          />
          <Stat label="Outstanding" value={money(summary.outstandingPaise)} />
          <Stat
            label="Overdue"
            value={money(summary.overduePaise)}
            tone="bad"
          />
          <Stat label="Students overdue" value={summary.overdueStudents} />
          <Stat
            label="Concessions waiting"
            value={
              <Link
                href="/fees/concessions"
                className="text-brand hover:underline"
              >
                {summary.concessionsWaiting}
              </Link>
            }
          />
        </div>
      ) : null}
      {can('students.read') ? <FindStudent /> : null}
    </div>
  );
}

function FeesHome() {
  const { can } = useSchool();
  const staff = useFeesStaff();
  if (staff) return <StaffOverview />;
  if (can('fees.pay')) return <MyFees />;
  return <NotAllowed />;
}

export default function FeesPage() {
  return (
    <SchoolShell>
      <FeesHome />
    </SchoolShell>
  );
}
