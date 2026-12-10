'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CONCESSION_CATEGORY_LABELS, type ConcessionDto } from '@school/types';
import { FeesNav, money, useFeesStaff } from '@/components/fees';
import { NotAllowed, SchoolShell } from '@/components/school-shell';
import { Badge, Button, Card, ErrorText, SelectField } from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useSchool } from '@/lib/use-school';

const TONE = {
  requested: 'warn',
  approved: 'good',
  rejected: 'neutral',
} as const;

function Concessions() {
  const { can } = useSchool();
  const staff = useFeesStaff();
  const canDecide = can('fees.concession.approve');
  const [status, setStatus] = useState('requested');
  const [rows, setRows] = useState<ConcessionDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    schoolFetch<ConcessionDto[]>(
      `/fees/concessions${status ? `?status=${status}` : ''}`,
    )
      .then(setRows)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [status]);
  useEffect(() => {
    if (staff) load();
  }, [staff, load]);

  if (!staff) return <NotAllowed />;

  async function decide(c: ConcessionDto, decision: 'approved' | 'rejected') {
    const remarks =
      window.prompt(
        decision === 'approved' ? 'Remarks (optional)' : 'Why reject it?',
      ) ?? undefined;
    if (decision === 'rejected' && !remarks) return;
    try {
      await schoolFetch(`/fees/concessions/${c.id}/decision`, 'POST', {
        decision,
        remarks,
      });
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Concessions</h1>
      <FeesNav />
      <Card>
        <div className="mb-4 w-48">
          <SelectField
            label="Show"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="requested">Waiting for a decision</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="">All</option>
          </SelectField>
        </div>
        <ErrorText>{error}</ErrorText>
        {rows && rows.length === 0 ? (
          <p className="text-sm text-muted">Nothing here.</p>
        ) : null}
        <ul className="divide-y divide-line text-sm">
          {rows?.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-start justify-between gap-3 py-3"
            >
              <div>
                <Link
                  href={`/fees/students/${c.studentId}`}
                  className="font-medium text-brand hover:underline"
                >
                  {c.studentName}
                </Link>{' '}
                <span className="text-muted">{c.admissionNumber}</span>{' '}
                <Badge tone={TONE[c.status]}>{c.status}</Badge>
                <p>
                  {CONCESSION_CATEGORY_LABELS[c.category]}:{' '}
                  {c.kind === 'percent'
                    ? `${c.value}%`
                    : `${money(c.value)} per instalment`}{' '}
                  on {c.feeHeadName ?? 'all fee heads'}, {c.academicYearName}
                </p>
                <p className="text-muted">
                  “{c.reason}” · asked by {c.requestedByName ?? 'someone'} on{' '}
                  {formatDate(c.createdAt)}
                  {c.decidedByName
                    ? ` · ${c.status} by ${c.decidedByName}`
                    : ''}
                  {c.decisionRemarks ? `: ${c.decisionRemarks}` : ''}
                </p>
              </div>
              {canDecide && c.status === 'requested' ? (
                <div className="flex gap-2">
                  <Button onClick={() => decide(c, 'approved')}>Approve</Button>
                  <Button
                    variant="danger"
                    onClick={() => decide(c, 'rejected')}
                  >
                    Reject
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
        {canDecide ? (
          <p className="mt-3 text-xs text-muted">
            You cannot decide a concession you asked for yourself.
          </p>
        ) : null}
      </Card>
    </div>
  );
}

export default function ConcessionsPage() {
  return (
    <SchoolShell>
      <Concessions />
    </SchoolShell>
  );
}
