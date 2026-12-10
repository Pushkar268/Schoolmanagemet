'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABELS,
  ENQUIRY_SOURCES,
  type ApplicationStatus,
  type ApplicationSummaryDto,
  type ClassDto,
  type EnquiryDto,
} from '@school/types';
import { enquirySchema } from '@school/validation';
import { NotAllowed, SchoolShell } from '@/components/school-shell';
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

interface Summary {
  applications: Record<ApplicationStatus, number>;
  openEnquiries: number;
  followUpsDue: number;
}

function Applications() {
  const [status, setStatus] = useState<ApplicationStatus | ''>('submitted');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<ApplicationSummaryDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (search.trim()) params.set('search', search.trim());
    const timer = setTimeout(() => {
      schoolFetch<ApplicationSummaryDto[]>(`/admissions/applications?${params}`)
        .then(setRows)
        .catch((e: unknown) => setError(errorMessage(e)));
    }, 200);
    return () => clearTimeout(timer);
  }, [status, search]);

  return (
    <Card>
      <SectionTitle>Applications</SectionTitle>
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="w-56">
          <SelectField
            label="Status"
            value={status}
            onChange={(e) =>
              setStatus(e.target.value as ApplicationStatus | '')
            }
          >
            <option value="">All</option>
            {APPLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {APPLICATION_STATUS_LABELS[s]}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="w-64">
          <Field
            label="Search"
            placeholder="Name or application number"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
      {rows && rows.length === 0 ? (
        <p className="text-sm text-muted">No applications here.</p>
      ) : null}
      {rows && rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="py-2 pr-3 font-medium">Number</th>
                <th className="py-2 pr-3 font-medium">Child</th>
                <th className="py-2 pr-3 font-medium">Class</th>
                <th className="py-2 pr-3 font-medium">Contact</th>
                <th className="py-2 pr-3 font-medium">Received</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="py-2 pr-3">
                    <Link
                      href={`/admissions/${a.id}`}
                      className="font-medium text-brand hover:underline"
                    >
                      {a.applicationNumber}
                    </Link>
                  </td>
                  <td className="py-2 pr-3">{fullName(a)}</td>
                  <td className="py-2 pr-3">
                    {a.className} · {a.academicYearName}
                  </td>
                  <td className="py-2 pr-3">{a.primaryGuardianPhone ?? '—'}</td>
                  <td className="py-2 pr-3">{formatDate(a.createdAt)}</td>
                  <td className="py-2">
                    <Badge tone={STATUS_TONE[a.status]}>
                      {APPLICATION_STATUS_LABELS[a.status]}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Card>
  );
}

function NewEnquiry({
  classes,
  onSaved,
}: {
  classes: ClassDto[];
  onSaved: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const parsed = enquirySchema.safeParse({
      ...data,
      classId: data.classId || null,
      followUpOn: data.followUpOn || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await schoolFetch('/admissions/enquiries', 'POST', parsed.data);
      form.reset();
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <Field label="Child's name" name="childName" required />
      <SelectField label="Class sought" name="classId" defaultValue="">
        <option value="">Not decided</option>
        {classes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>
      <Field label="Parent's name" name="guardianName" required />
      <Field
        label="Mobile number"
        name="phoneNumber"
        inputMode="tel"
        placeholder="98765 43210"
        required
      />
      <SelectField label="How they heard" name="source" defaultValue="walk_in">
        {ENQUIRY_SOURCES.map((s) => (
          <option key={s} value={s}>
            {humanize(s)}
          </option>
        ))}
      </SelectField>
      <Field label="Follow up on" name="followUpOn" type="date" />
      <div className="sm:col-span-2">
        <TextAreaField label="Notes" name="notes" />
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save enquiry'}
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}

function Enquiries({ canManage }: { canManage: boolean }) {
  const [rows, setRows] = useState<EnquiryDto[] | null>(null);
  const [classes, setClasses] = useState<ClassDto[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [onlyDue, setOnlyDue] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    schoolFetch<EnquiryDto[]>(
      onlyDue
        ? '/admissions/enquiries?due=true'
        : '/admissions/enquiries?status=open',
    )
      .then(setRows)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [onlyDue]);

  useEffect(() => {
    load();
    schoolFetch<ClassDto[]>('/setup/classes')
      .then(setClasses)
      .catch(() => setClasses([]));
  }, [load]);

  async function close(id: string) {
    try {
      await schoolFetch(`/admissions/enquiries/${id}`, 'PATCH', {
        status: 'closed',
      });
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Card>
      <SectionTitle
        action={
          canManage ? (
            <Button variant="outline" onClick={() => setShowForm((v) => !v)}>
              {showForm ? 'Cancel' : 'New enquiry'}
            </Button>
          ) : null
        }
      >
        Open enquiries
      </SectionTitle>
      {showForm ? (
        <div className="mb-6 rounded-xl border border-line p-4">
          <NewEnquiry
            classes={classes}
            onSaved={() => {
              setShowForm(false);
              load();
            }}
          />
        </div>
      ) : null}
      <label className="mb-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={onlyDue}
          onChange={(e) => setOnlyDue(e.target.checked)}
        />
        Only follow-ups due today or earlier
      </label>
      <ErrorText>{error}</ErrorText>
      {rows && rows.length === 0 ? (
        <p className="text-sm text-muted">No open enquiries.</p>
      ) : null}
      <ul className="flex flex-col divide-y divide-line">
        {rows?.map((e) => (
          <li
            key={e.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div>
              <p className="font-medium">
                {e.childName}
                {e.className ? (
                  <span className="font-normal text-muted">
                    {' '}
                    · {e.className}
                  </span>
                ) : null}
              </p>
              <p className="text-sm text-muted">
                {e.guardianName} · {e.phoneNumber} · {humanize(e.source)}
                {e.followUpOn ? ` · follow up ${formatDate(e.followUpOn)}` : ''}
              </p>
              {e.notes ? <p className="mt-1 text-sm">{e.notes}</p> : null}
            </div>
            {canManage ? (
              <div className="flex gap-2">
                <Link
                  href={`/admissions/new?enquiry=${e.id}`}
                  className="inline-flex h-11 items-center rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-dark"
                >
                  Start application
                </Link>
                <Button variant="ghost" onClick={() => close(e.id)}>
                  Close
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function AdmissionsHome() {
  const { can } = useSchool();
  const allowed = can('admissions.read');
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    if (!allowed) return;
    schoolFetch<Summary>('/admissions/summary')
      .then(setSummary)
      .catch(() => setSummary(null));
  }, [allowed]);

  if (!allowed) return <NotAllowed />;
  const tiles = summary
    ? [
        ['Waiting for decision', summary.applications.submitted],
        ['Approved, to admit', summary.applications.approved],
        ['Admitted', summary.applications.admitted],
        ['Open enquiries', summary.openEnquiries],
        ['Follow-ups due', summary.followUpsDue],
      ]
    : [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Admissions</h1>
        {can('admissions.manage') ? (
          <Link
            href="/admissions/new"
            className="inline-flex h-11 items-center rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-dark"
          >
            New application
          </Link>
        ) : null}
      </div>
      {summary ? (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {tiles.map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-line bg-surface p-4 shadow-sm"
            >
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <Applications />
      <Enquiries canManage={can('admissions.manage')} />
    </div>
  );
}

export default function AdmissionsPage() {
  return (
    <SchoolShell>
      <AdmissionsHome />
    </SchoolShell>
  );
}
