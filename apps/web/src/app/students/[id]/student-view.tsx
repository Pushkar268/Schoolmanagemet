'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { GENDERS, type ClassDto, type StudentDto } from '@school/types';
import {
  addGuardianSchema,
  studentSignInSchema,
  updateStudentSchema,
} from '@school/validation';
import { DocumentsPanel } from '@/components/documents-panel';
import {
  GuardianFields,
  emptyGuardian,
  type GuardianDraft,
} from '@/components/guardian-fields';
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
import { formatDate, fullName, humanize } from '@/lib/format';
import { useSchool } from '@/lib/use-school';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

function EditProfile({
  student,
  onSaved,
  onCancel,
}: {
  student: StudentDto;
  onSaved: (s: StudentDto) => void;
  onCancel: () => void;
}) {
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = updateStudentSchema.safeParse({
      ...data,
      bloodGroup: data.bloodGroup || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    try {
      onSaved(
        await schoolFetch<StudentDto>(
          `/students/${student.id}`,
          'PATCH',
          parsed.data,
        ),
      );
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
      <Field
        label="First name"
        name="firstName"
        defaultValue={student.firstName}
        required
      />
      <Field
        label="Last name"
        name="lastName"
        defaultValue={student.lastName ?? ''}
      />
      <Field
        label="Date of birth"
        name="dateOfBirth"
        type="date"
        defaultValue={student.dateOfBirth}
        required
      />
      <SelectField label="Gender" name="gender" defaultValue={student.gender}>
        {GENDERS.map((g) => (
          <option key={g} value={g}>
            {humanize(g)}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Blood group"
        name="bloodGroup"
        defaultValue={student.bloodGroup ?? ''}
      >
        <option value="">Not known</option>
        {BLOOD_GROUPS.map((b) => (
          <option key={b}>{b}</option>
        ))}
      </SelectField>
      <SelectField label="Status" name="status" defaultValue={student.status}>
        <option value="active">Studying</option>
        <option value="left">Left the school</option>
      </SelectField>
      <Field
        label="Previous school"
        name="previousSchool"
        defaultValue={student.previousSchool ?? ''}
      />
      <div className="sm:col-span-2">
        <TextAreaField
          label="Address"
          name="address"
          defaultValue={student.address ?? ''}
        />
      </div>
      <div className="flex items-center gap-3 sm:col-span-3">
        <Button type="submit">Save</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}

function Guardians({
  student,
  canManage,
  onChange,
}: {
  student: StudentDto;
  canManage: boolean;
  onChange: (s: StudentDto) => void;
}) {
  const { can } = useSchool();
  const [adding, setAdding] = useState<GuardianDraft[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<StudentDto>) {
    setError(null);
    try {
      onChange(await fn());
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function add() {
    const parsed = addGuardianSchema.safeParse(adding?.[0]);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    await run(() =>
      schoolFetch<StudentDto>(
        `/students/${student.id}/guardians`,
        'POST',
        parsed.data,
      ),
    );
    setAdding(null);
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="grid gap-3 sm:grid-cols-2">
        {student.guardians.map((g) => (
          <li key={g.id} className="rounded-xl border border-line p-3 text-sm">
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
            {canManage ? (
              <div className="mt-1 flex gap-1">
                {!g.isPrimary ? (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      run(() =>
                        schoolFetch<StudentDto>(
                          `/students/${student.id}/guardians/${g.id}`,
                          'PATCH',
                          { isPrimary: true },
                        ),
                      )
                    }
                  >
                    Make main contact
                  </Button>
                ) : null}
                {student.guardians.length > 1 && can('records.delete') ? (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      run(() =>
                        schoolFetch<StudentDto>(
                          `/students/${student.id}/guardians/${g.id}`,
                          'DELETE',
                        ),
                      )
                    }
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {canManage && adding ? (
        <div className="flex flex-col gap-3">
          <GuardianFields
            value={adding}
            onChange={(v) => setAdding(v.slice(0, 1))}
          />
          <div className="flex gap-2">
            <Button onClick={add}>Add guardian</Button>
            <Button variant="ghost" onClick={() => setAdding(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
      {canManage && !adding && student.guardians.length < 4 ? (
        <Button
          variant="outline"
          className="self-start"
          onClick={() => setAdding([emptyGuardian('guardian')])}
        >
          Add a parent or guardian
        </Button>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

function ChangeSection({
  student,
  onChange,
}: {
  student: StudentDto;
  onChange: (s: StudentDto) => void;
}) {
  const [classes, setClasses] = useState<ClassDto[]>([]);
  const [sectionId, setSectionId] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    schoolFetch<ClassDto[]>('/setup/classes')
      .then(setClasses)
      .catch(() => setClasses([]));
  }, []);

  async function save() {
    if (!sectionId) return setError('Choose a section');
    setError(null);
    try {
      onChange(
        await schoolFetch<StudentDto>(
          `/students/${student.id}/enrolment`,
          'PUT',
          {
            sectionId,
            rollNumber: rollNumber ? Number(rollNumber) : null,
          },
        ),
      );
      setSectionId('');
      setRollNumber('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-56">
        <SelectField
          label="Move to section (this year)"
          value={sectionId}
          onChange={(e) => setSectionId(e.target.value)}
        >
          <option value="">Choose</option>
          {classes.map((c) => (
            <optgroup key={c.id} label={c.name}>
              {c.sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {c.name} {s.name}
                </option>
              ))}
            </optgroup>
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
      <Button variant="outline" onClick={save}>
        Save
      </Button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

/** The student's own mobile sign-in, for attendance, timetable and results. */
function StudentSignIn({
  student,
  canManage,
  onChange,
}: {
  student: StudentDto;
  canManage: boolean;
  onChange: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  async function link(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const parsed = studentSignInSchema.safeParse(
      Object.fromEntries(new FormData(form)),
    );
    if (!parsed.success)
      return setError(parsed.error.issues[0]?.message ?? 'Check the number');
    setError(null);
    try {
      await schoolFetch(`/students/${student.id}/sign-in`, 'POST', parsed.data);
      form.reset();
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>
        {student.signIn
          ? `Signs in with ${student.signIn.phoneNumber ?? 'their mobile number'} to see their attendance, timetable and results.`
          : 'No sign-in yet. Parents see everything through their own sign-in.'}
      </p>
      {canManage ? (
        <form onSubmit={link} className="flex flex-wrap items-end gap-3">
          <div className="w-56">
            <Field
              label={
                student.signIn
                  ? 'Change mobile number'
                  : "Student's own mobile number"
              }
              name="phoneNumber"
              placeholder="+91 98765 43210"
              required
            />
          </div>
          <Button type="submit" variant="outline">
            {student.signIn ? 'Change' : 'Give sign-in'}
          </Button>
        </form>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

export function StudentView() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSchool();
  const [s, setS] = useState<StudentDto | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    schoolFetch<StudentDto>(`/students/${id}`)
      .then(setS)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [id]);
  useEffect(load, [load]);

  if (!can('students.read')) return <NotAllowed />;
  if (error && !s) return <ErrorText>{error}</ErrorText>;
  if (!s) return <p className="text-muted">Loading…</p>;
  const manage = can('students.manage');

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/students" className="text-sm text-brand hover:underline">
            ← Students
          </Link>
          <h1 className="mt-1 text-xl font-semibold">
            {fullName(s)}{' '}
            <span className="font-normal text-muted">
              · {s.admissionNumber}
            </span>
          </h1>
          <p className="text-sm text-muted">
            {s.currentClass ?? 'No class this year'} · admitted{' '}
            {formatDate(s.admittedOn)}
          </p>
        </div>
        <Badge tone={s.status === 'active' ? 'good' : 'neutral'}>
          {s.status === 'active' ? 'Studying' : 'Left'}
        </Badge>
      </div>

      <Card>
        <SectionTitle
          action={
            manage && !editing ? (
              <Button variant="outline" onClick={() => setEditing(true)}>
                Edit
              </Button>
            ) : null
          }
        >
          Profile
        </SectionTitle>
        {editing ? (
          <EditProfile
            student={s}
            onSaved={(next) => {
              setS(next);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <dl className="grid gap-4 sm:grid-cols-3">
            <Row label="Date of birth">{formatDate(s.dateOfBirth)}</Row>
            <Row label="Gender">{humanize(s.gender)}</Row>
            <Row label="Blood group">{s.bloodGroup ?? '—'}</Row>
            <Row label="Previous school">{s.previousSchool ?? '—'}</Row>
            <Row label="Address">{s.address ?? '—'}</Row>
            {s.applicationId && can('admissions.read') ? (
              <Row label="Application">
                <Link
                  href={`/admissions/${s.applicationId}`}
                  className="text-brand hover:underline"
                >
                  Open
                </Link>
              </Row>
            ) : null}
          </dl>
        )}
      </Card>

      <Card>
        <SectionTitle>Parents and guardians</SectionTitle>
        <Guardians student={s} canManage={manage} onChange={setS} />
        {s.siblings.length > 0 ? (
          <p className="mt-4 text-sm">
            <span className="text-muted">Siblings at this school: </span>
            {s.siblings.map((x, i) => (
              <span key={x.id}>
                {i > 0 ? ', ' : ''}
                <Link
                  href={`/students/${x.id}`}
                  className="text-brand hover:underline"
                >
                  {x.name}
                </Link>{' '}
                ({x.admissionNumber})
              </span>
            ))}
          </p>
        ) : null}
      </Card>

      <Card>
        <SectionTitle>Class</SectionTitle>
        <ul className="mb-4 flex flex-col gap-1 text-sm">
          {s.enrolments.map((e) => (
            <li key={e.id}>
              {e.academicYearName}: {e.className} {e.sectionName}
              {e.rollNumber ? `, roll ${e.rollNumber}` : ''}
            </li>
          ))}
        </ul>
        {manage ? <ChangeSection student={s} onChange={setS} /> : null}
      </Card>

      <Card>
        <SectionTitle
          action={
            can('marks.read') ? (
              <Link
                href={`/report-cards/${s.id}`}
                className="text-sm text-brand hover:underline"
              >
                Report card
              </Link>
            ) : null
          }
        >
          Student sign-in
        </SectionTitle>
        <StudentSignIn student={s} canManage={manage} onChange={load} />
      </Card>

      <Card>
        <SectionTitle>Documents</SectionTitle>
        <DocumentsPanel
          basePath={`/students/${s.id}/documents`}
          documents={s.documents}
          canUpload={manage}
          canVerify={manage}
          onChange={load}
        />
      </Card>
    </div>
  );
}
