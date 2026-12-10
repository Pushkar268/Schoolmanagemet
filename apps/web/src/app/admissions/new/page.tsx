'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import {
  GENDERS,
  type AcademicYearDto,
  type ApplicationDto,
  type ClassDto,
  type EnquiryDto,
} from '@school/types';
import { applicationSchema } from '@school/validation';
import {
  GuardianFields,
  emptyGuardian,
  type GuardianDraft,
} from '@/components/guardian-fields';
import { NotAllowed, SchoolShell } from '@/components/school-shell';
import {
  Button,
  Card,
  ErrorText,
  Field,
  SectionTitle,
  SelectField,
  TextAreaField,
} from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { humanize } from '@/lib/format';
import { useSchool } from '@/lib/use-school';

function NewApplicationForm() {
  const router = useRouter();
  const enquiryId = useSearchParams().get('enquiry');
  const [years, setYears] = useState<AcademicYearDto[]>([]);
  const [classes, setClasses] = useState<ClassDto[]>([]);
  const [enquiry, setEnquiry] = useState<EnquiryDto | null>(null);
  const [guardians, setGuardians] = useState<GuardianDraft[]>([
    { ...emptyGuardian('father'), isPrimary: true },
  ]);
  const [fields, setFields] = useState({
    firstName: '',
    lastName: '',
    dateOfBirth: '',
    gender: 'female',
    classId: '',
    academicYearId: '',
    previousSchool: '',
    address: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      schoolFetch<AcademicYearDto[]>('/setup/academic-years'),
      schoolFetch<ClassDto[]>('/setup/classes'),
      enquiryId
        ? schoolFetch<EnquiryDto[]>('/admissions/enquiries?status=open')
        : Promise.resolve([]),
    ])
      .then(([y, c, enquiries]) => {
        setYears(y);
        setClasses(c);
        const current = y.find((x) => x.isCurrent) ?? y[0];
        const found = enquiries.find((e) => e.id === enquiryId) ?? null;
        setEnquiry(found);
        const [first, ...rest] = (found?.childName ?? '').split(' ');
        setFields((f) => ({
          ...f,
          academicYearId: current?.id ?? '',
          classId: found?.classId ?? '',
          firstName: first ?? '',
          lastName: rest.join(' '),
        }));
        if (found) {
          setGuardians([
            {
              ...emptyGuardian('mother'),
              name: found.guardianName,
              phoneNumber: found.phoneNumber,
              email: found.email ?? '',
              isPrimary: true,
            },
          ]);
        }
      })
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [enquiryId]);

  const set = (key: keyof typeof fields) => (value: string) =>
    setFields((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = applicationSchema.safeParse({
      ...fields,
      enquiryId: enquiry?.id ?? null,
      guardians,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(
        issue ? `${issue.path.join(' ')}: ${issue.message}` : 'Check the form',
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await schoolFetch<ApplicationDto>(
        '/admissions/applications',
        'POST',
        parsed.data,
      );
      router.push(`/admissions/${created.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  if (years.length === 0 && classes.length === 0 && !error) {
    return <p className="text-muted">Loading…</p>;
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">New application</h1>
      {enquiry ? (
        <p className="text-sm text-muted">
          From the enquiry for {enquiry.childName} ({enquiry.phoneNumber}).
        </p>
      ) : null}
      {classes.length === 0 || years.length === 0 ? (
        <Card>
          <p>
            Ask the school admin to set up the academic year and classes first.
          </p>
        </Card>
      ) : null}
      <Card>
        <SectionTitle>Child</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="First name"
            value={fields.firstName}
            onChange={(e) => set('firstName')(e.target.value)}
            required
          />
          <Field
            label="Last name"
            value={fields.lastName}
            onChange={(e) => set('lastName')(e.target.value)}
          />
          <Field
            label="Date of birth"
            type="date"
            value={fields.dateOfBirth}
            onChange={(e) => set('dateOfBirth')(e.target.value)}
            required
          />
          <SelectField
            label="Gender"
            value={fields.gender}
            onChange={(e) => set('gender')(e.target.value)}
          >
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {humanize(g)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Class applied for"
            value={fields.classId}
            onChange={(e) => set('classId')(e.target.value)}
            required
          >
            <option value="">Choose a class</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Academic year"
            value={fields.academicYearId}
            onChange={(e) => set('academicYearId')(e.target.value)}
            required
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
                {y.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </SelectField>
          <Field
            label="Previous school (optional)"
            value={fields.previousSchool}
            onChange={(e) => set('previousSchool')(e.target.value)}
          />
          <div className="sm:col-span-2">
            <TextAreaField
              label="Address"
              value={fields.address}
              onChange={(e) => set('address')(e.target.value)}
            />
          </div>
        </div>
      </Card>
      <Card>
        <SectionTitle>Parents and guardians</SectionTitle>
        <GuardianFields value={guardians} onChange={setGuardians} />
      </Card>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Submit application'}
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}

function Gate() {
  const { can } = useSchool();
  if (!can('admissions.manage')) return <NotAllowed />;
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <NewApplicationForm />
    </Suspense>
  );
}

export default function NewApplicationPage() {
  return (
    <SchoolShell>
      <Gate />
    </SchoolShell>
  );
}
