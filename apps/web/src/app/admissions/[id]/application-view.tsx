'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  APPLICATION_STATUS_LABELS,
  type ApplicationDto,
  type ClassDto,
} from '@school/types';
import { DocumentsPanel } from '@/components/documents-panel';
import { NotAllowed } from '@/components/school-shell';
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  SectionTitle,
  SelectField,
  TextAreaField,
} from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { STATUS_TONE, formatDate, fullName, humanize } from '@/lib/format';
import { useSchool } from '@/lib/use-school';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

function Assessment({
  application,
  onSaved,
}: {
  application: ApplicationDto;
  onSaved: () => void;
}) {
  const [on, setOn] = useState(application.assessmentOn ?? '');
  const [notes, setNotes] = useState(application.assessmentNotes ?? '');
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    try {
      await schoolFetch(`/admissions/applications/${application.id}`, 'PATCH', {
        assessmentOn: on || null,
        assessmentNotes: notes,
      });
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
      <Field
        label="Date"
        type="date"
        value={on}
        onChange={(e) => setOn(e.target.value)}
      />
      <TextAreaField
        label="Result and notes"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button variant="outline" onClick={save}>
          Save
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </div>
  );
}

function Decision({ id, onDone }: { id: string; onDone: () => void }) {
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function decide(decision: 'approved' | 'rejected') {
    setBusy(true);
    setError(null);
    try {
      await schoolFetch(`/admissions/applications/${id}/decision`, 'POST', {
        decision,
        remarks,
      });
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <TextAreaField
        label="Remarks (optional)"
        value={remarks}
        onChange={(e) => setRemarks(e.target.value)}
      />
      <div className="flex gap-2">
        <Button disabled={busy} onClick={() => decide('approved')}>
          Approve
        </Button>
        <Button
          variant="danger"
          disabled={busy}
          onClick={() => decide('rejected')}
        >
          Reject
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

function Admit({
  application,
  onDone,
}: {
  application: ApplicationDto;
  onDone: (studentId: string) => void;
}) {
  const [classes, setClasses] = useState<ClassDto[]>([]);
  const [sectionId, setSectionId] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    schoolFetch<ClassDto[]>('/setup/classes')
      .then(setClasses)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);

  const sections =
    classes.find((c) => c.id === application.classId)?.sections ?? [];

  async function admit() {
    if (!sectionId) return setError('Choose a section');
    setBusy(true);
    setError(null);
    try {
      const res = await schoolFetch<{
        studentId: string;
        admissionNumber: string;
      }>(`/admissions/applications/${application.id}/admit`, 'POST', {
        sectionId,
        rollNumber: rollNumber ? Number(rollNumber) : null,
      });
      onDone(res.studentId);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-56">
        <SelectField
          label={`Section of ${application.className}`}
          value={sectionId}
          onChange={(e) => setSectionId(e.target.value)}
        >
          <option value="">Choose</option>
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.studentCount}
              {s.capacity ? ` of ${s.capacity}` : ''})
            </option>
          ))}
        </SelectField>
      </div>
      <div className="w-32">
        <Field
          label="Roll number"
          inputMode="numeric"
          value={rollNumber}
          onChange={(e) => setRollNumber(e.target.value.replace(/\D/g, ''))}
        />
      </div>
      <Button disabled={busy} onClick={admit}>
        {busy ? 'Admitting…' : 'Admit and give admission number'}
      </Button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

export function ApplicationView() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSchool();
  const [a, setA] = useState<ApplicationDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [admittedId, setAdmittedId] = useState<string | null>(null);

  const load = useCallback(() => {
    schoolFetch<ApplicationDto>(`/admissions/applications/${id}`)
      .then(setA)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [id]);
  useEffect(load, [load]);

  async function withdraw() {
    try {
      await schoolFetch(`/admissions/applications/${id}/withdraw`, 'POST', {});
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  if (!can('admissions.read')) return <NotAllowed />;
  if (error && !a) return <ErrorText>{error}</ErrorText>;
  if (!a) return <p className="text-muted">Loading…</p>;
  const manage = can('admissions.manage');
  const studentId = a.studentId ?? admittedId;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/admissions"
            className="text-sm text-brand hover:underline"
          >
            ← Admissions
          </Link>
          <h1 className="mt-1 text-xl font-semibold">
            {fullName(a)}{' '}
            <span className="font-normal text-muted">
              · {a.applicationNumber}
            </span>
          </h1>
          <p className="text-sm text-muted">
            {a.className} · {a.academicYearName} · received{' '}
            {formatDate(a.createdAt)}
          </p>
        </div>
        <Badge tone={STATUS_TONE[a.status]}>
          {APPLICATION_STATUS_LABELS[a.status]}
        </Badge>
      </div>
      <ErrorText>{error}</ErrorText>

      {studentId ? (
        <Card>
          <p>
            Admitted.{' '}
            <Link
              href={`/students/${studentId}`}
              className="text-brand hover:underline"
            >
              Open the student record
            </Link>
          </p>
        </Card>
      ) : null}

      {a.status === 'submitted' && can('admissions.approve') ? (
        <Card>
          <SectionTitle>Decision</SectionTitle>
          <Decision id={a.id} onDone={load} />
        </Card>
      ) : null}

      {a.status === 'approved' && manage && !admittedId ? (
        <Card>
          <SectionTitle>Admit</SectionTitle>
          <Admit
            application={a}
            onDone={(sid) => {
              setAdmittedId(sid);
              load();
            }}
          />
        </Card>
      ) : null}

      <Card>
        <SectionTitle>Child</SectionTitle>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Row label="Date of birth">{formatDate(a.dateOfBirth)}</Row>
          <Row label="Gender">{humanize(a.gender)}</Row>
          <Row label="Previous school">{a.previousSchool ?? '—'}</Row>
          <Row label="Address">{a.address ?? '—'}</Row>
          {a.decidedAt ? (
            <Row label="Decision">
              {humanize(a.status)} by {a.decidedBy ?? 'unknown'} on{' '}
              {formatDate(a.decidedAt)}
              {a.decisionRemarks ? `: ${a.decisionRemarks}` : ''}
            </Row>
          ) : null}
        </dl>
      </Card>

      <Card>
        <SectionTitle>Parents and guardians</SectionTitle>
        <ul className="grid gap-3 sm:grid-cols-2">
          {a.guardians.map((g) => (
            <li
              key={g.phoneNumber}
              className="rounded-xl border border-line p-3 text-sm"
            >
              <p className="font-medium">
                {g.name}{' '}
                <span className="font-normal text-muted">
                  · {humanize(g.relation)}
                </span>{' '}
                {g.isPrimary ? <Badge tone="info">Main contact</Badge> : null}
              </p>
              <p className="text-muted">
                {g.phoneNumber}
                {g.email ? ` · ${g.email}` : ''}
                {g.occupation ? ` · ${g.occupation}` : ''}
              </p>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <SectionTitle>Test or interview</SectionTitle>
        {a.status === 'submitted' && manage ? (
          <Assessment application={a} onSaved={load} />
        ) : (
          <p className="text-sm">
            {a.assessmentOn ? `${formatDate(a.assessmentOn)}: ` : ''}
            {a.assessmentNotes ?? 'Not recorded.'}
          </p>
        )}
      </Card>

      <Card>
        <SectionTitle>Documents</SectionTitle>
        <DocumentsPanel
          basePath={`/admissions/applications/${a.id}/documents`}
          documents={a.documents}
          canUpload={
            manage && (a.status === 'submitted' || a.status === 'approved')
          }
          canVerify={manage}
          canDelete={
            can('records.delete') &&
            (a.status === 'submitted' || a.status === 'approved')
          }
          onChange={load}
        />
      </Card>

      {manage && (a.status === 'submitted' || a.status === 'approved') ? (
        <div>
          <Button variant="danger" onClick={withdraw}>
            Mark as withdrawn
          </Button>
        </div>
      ) : null}
    </div>
  );
}
