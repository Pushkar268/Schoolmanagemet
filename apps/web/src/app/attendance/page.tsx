'use client';

import { useState } from 'react';
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_LABELS,
  ATTENDANCE_STATUS_SHORT,
  type AttendanceOverviewDto,
  type AttendanceStatus,
  type MyClassesDto,
  type SectionAttendanceDto,
  type StudentAttendanceDto,
} from '@school/types';
import {
  MyStudentPicker,
  NoStudents,
  STATUS_TONE,
  SectionPicker,
  StatusBadge,
  TallyLine,
  useMyStudents,
  useSchoolData,
  useStaffScope,
} from '@/components/academics';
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
import { formatDate } from '@/lib/format';
import { useSchool } from '@/lib/use-school';

/** Today in India, as YYYY-MM-DD. */
function today(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

const TONE_CLASS = {
  good: 'border-green-600 bg-green-50 text-green-800',
  bad: 'border-red-600 bg-red-50 text-red-800',
  warn: 'border-amber-600 bg-amber-50 text-amber-800',
  info: 'border-blue-600 bg-blue-50 text-blue-800',
  neutral: 'border-slate-500 bg-slate-50 text-slate-700',
} as const;

function Register({ sectionId, date }: { sectionId: string; date: string }) {
  const [version, setVersion] = useState(0);
  const { data, error } = useSchoolData<SectionAttendanceDto>(
    `/attendance/sections/${sectionId}?date=${date}`,
    version,
  );
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Everyone starts present (or as saved); the teacher marks the exceptions.
  const statusOf = (s: SectionAttendanceDto['students'][number]) =>
    marks[s.studentId] ?? s.status ?? 'present';

  async function save() {
    if (!data) return;
    setSaving(true);
    setSaveError(null);
    setMessage(null);
    try {
      await schoolFetch(`/attendance/sections/${sectionId}`, 'PUT', {
        date,
        entries: data.students.map((s) => ({
          studentId: s.studentId,
          status: statusOf(s),
        })),
      });
      setMessage('Attendance saved.');
      setMarks({});
      setVersion((v) => v + 1);
    } catch (e) {
      setSaveError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!data) return <p className="text-muted">Loading…</p>;
  const counts = ATTENDANCE_STATUSES.map(
    (st) =>
      [st, data.students.filter((s) => statusOf(s) === st).length] as const,
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-medium">
          {data.section.className} {data.section.name}, {formatDate(data.date)}
        </span>
        {data.register ? (
          <Badge tone="good">Taken by {data.register.takenBy}</Badge>
        ) : (
          <Badge tone="warn">Not taken yet</Badge>
        )}
        {!data.canMark ? (
          <span className="text-muted">You can view this register only.</span>
        ) : null}
      </div>
      {data.students.length === 0 ? (
        <p className="text-sm text-muted">No students in this section.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {data.students.map((s) => (
            <li
              key={s.studentId}
              className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm"
            >
              <span>
                <span className="inline-block w-8 text-muted">
                  {s.rollNumber ?? ''}
                </span>
                <span className="font-medium">{s.name}</span>
              </span>
              <span
                className="flex gap-1"
                role="radiogroup"
                aria-label={s.name}
              >
                {ATTENDANCE_STATUSES.map((st) => {
                  const on = statusOf(s) === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      title={ATTENDANCE_STATUS_LABELS[st]}
                      disabled={!data.canMark}
                      onClick={() =>
                        setMarks((m) => ({ ...m, [s.studentId]: st }))
                      }
                      className={`h-9 min-w-9 rounded-md border px-2 text-xs font-semibold ${on ? TONE_CLASS[STATUS_TONE[st]] : 'border-line bg-white text-muted'} disabled:cursor-not-allowed`}
                    >
                      {ATTENDANCE_STATUS_SHORT[st]}
                    </button>
                  );
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted">
        {counts
          .filter(([, n]) => n > 0)
          .map(([st, n]) => `${ATTENDANCE_STATUS_LABELS[st]} ${n}`)
          .join(' · ')}
      </p>
      {data.canMark && data.students.length > 0 ? (
        <div className="flex items-center gap-3">
          <Button onClick={save} disabled={saving}>
            {data.register ? 'Save changes' : 'Save attendance'}
          </Button>
          {message ? (
            <span className="text-sm text-green-700">{message}</span>
          ) : null}
        </div>
      ) : null}
      <ErrorText>{saveError}</ErrorText>
    </div>
  );
}

function Overview({
  date,
  onOpen,
}: {
  date: string;
  onOpen: (sectionId: string) => void;
}) {
  const { data, error } = useSchoolData<AttendanceOverviewDto>(
    `/attendance/overview?date=${date}`,
  );
  if (error) return <ErrorText>{error}</ErrorText>;
  if (!data) return <p className="text-muted">Loading…</p>;
  return (
    <>
      <p className="mb-3 text-sm">
        <span className="font-medium">
          {data.totals.taken} of {data.totals.sections}
        </span>{' '}
        sections have taken attendance. Present {data.totals.present}, absent{' '}
        {data.totals.absent} of {data.totals.enrolled} students.
      </p>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="text-left text-muted">
            <th className="border-b border-line py-2">Section</th>
            <th className="border-b border-line py-2">Class teacher</th>
            <th className="border-b border-line py-2">Status</th>
            <th className="border-b border-line py-2 text-right">Present</th>
            <th className="border-b border-line py-2 text-right">Absent</th>
            <th className="border-b border-line py-2" />
          </tr>
        </thead>
        <tbody>
          {data.sections.map((s) => (
            <tr key={s.sectionId}>
              <td className="border-b border-line py-2 font-medium">
                {s.className} {s.sectionName}
              </td>
              <td className="border-b border-line py-2">
                {s.classTeacher ?? '—'}
              </td>
              <td className="border-b border-line py-2">
                {s.taken ? (
                  <Badge tone="good">Taken</Badge>
                ) : (
                  <Badge tone="warn">Not taken</Badge>
                )}
              </td>
              <td className="border-b border-line py-2 text-right">
                {s.counts ? s.counts.present + s.counts.late : '—'}
              </td>
              <td className="border-b border-line py-2 text-right">
                {s.counts?.absent ?? '—'}
              </td>
              <td className="border-b border-line py-2 text-right">
                <Button variant="ghost" onClick={() => onOpen(s.sectionId)}>
                  Open
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function StaffAttendance() {
  const { schoolWide } = useStaffScope('attendance.read');
  const [date, setDate] = useState(today());
  const [picked, setSectionId] = useState('');
  const { data: mine } = useSchoolData<MyClassesDto>(
    schoolWide ? null : '/academics/my-classes',
  );
  const myIds = mine?.sections.map((s) => s.sectionId);
  // A class teacher lands on their own section.
  const sectionId =
    picked || (mine?.sections.find((s) => s.isClassTeacher)?.sectionId ?? '');

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Attendance</h1>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <Field
            label="Day"
            type="date"
            value={date}
            max={today()}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </div>
        <div className="w-56">
          <SectionPicker
            value={sectionId}
            onChange={setSectionId}
            only={schoolWide ? undefined : myIds}
          />
        </div>
        {schoolWide && sectionId ? (
          <Button variant="outline" onClick={() => setSectionId('')}>
            Back to all sections
          </Button>
        ) : null}
      </div>
      <Card>
        {sectionId ? (
          <Register
            key={`${sectionId}:${date}`}
            sectionId={sectionId}
            date={date}
          />
        ) : schoolWide ? (
          <>
            <SectionTitle>All sections</SectionTitle>
            <Overview date={date} onOpen={setSectionId} />
          </>
        ) : (
          <p className="text-sm text-muted">
            {mine && mine.sections.length === 0
              ? 'You have no classes this year yet.'
              : 'Pick one of your sections.'}
          </p>
        )}
      </Card>
    </div>
  );
}

function FamilyAttendance() {
  const { students, current, setPicked, loaded } = useMyStudents();
  const [month, setMonth] = useState(today().slice(0, 7));
  const { data, error } = useSchoolData<StudentAttendanceDto>(
    current
      ? `/my/students/${current.studentId}/attendance?month=${month}`
      : null,
  );
  if (!current) return <NoStudents loaded={loaded} />;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Attendance, {current.name}</h1>
      <div className="flex flex-wrap items-end gap-3">
        <MyStudentPicker
          students={students}
          current={current}
          onPick={setPicked}
        />
        <div className="w-48">
          <Field
            label="Month"
            type="month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
      {data ? (
        <Card>
          <p className="mb-1 text-sm">
            <span className="text-muted">This month: </span>
            <TallyLine tally={data.monthTally} />
          </p>
          <p className="mb-4 text-sm">
            <span className="text-muted">This year: </span>
            <TallyLine tally={data.yearTally} />
          </p>
          {data.days.length === 0 ? (
            <p className="text-sm text-muted">Nothing recorded this month.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line text-sm">
              {data.days.map((d) => (
                <li
                  key={d.date}
                  className="flex items-center justify-between py-2"
                >
                  <span>{formatDate(d.date)}</span>
                  <span className="flex items-center gap-2">
                    {d.remark ? (
                      <span className="text-muted">{d.remark}</span>
                    ) : null}
                    <StatusBadge status={d.status} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}
    </div>
  );
}

function AttendanceHome() {
  const { can } = useSchool();
  const { staff } = useStaffScope('attendance.read');
  if (staff) return <StaffAttendance />;
  if (can('attendance.read')) return <FamilyAttendance />;
  return <NotAllowed />;
}

export default function AttendancePage() {
  return (
    <SchoolShell>
      <AttendanceHome />
    </SchoolShell>
  );
}
