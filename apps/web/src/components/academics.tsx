'use client';

import { useEffect, useState, type ReactNode } from 'react';
import {
  ATTENDANCE_STATUS_LABELS,
  WEEKDAYS,
  WEEKDAY_SHORT,
  scopeFor,
  type AttendanceStatus,
  type AttendanceTally,
  type ClassDto,
  type MyStudentDto,
  type Permission,
  type ReportCardDto,
  type TimetableDto,
} from '@school/types';
import { Badge, Card, SelectField } from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useSchool } from '@/lib/use-school';

/** Loads JSON from the school API, with loading and error state. */
export function useSchoolData<T>(path: string | null, version = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!path) return;
    let live = true;
    schoolFetch<T>(path)
      .then((d) => {
        if (live) {
          setData(d);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (live) setError(errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [path, version]);
  return { data: path ? data : null, error, setData };
}

/**
 * Whether the person works with a permission as staff (the whole school or
 * their own classes) rather than as a student or parent.
 */
export function useStaffScope(permission: Permission) {
  const { roles } = useSchool();
  const scope = scopeFor(roles, permission);
  return {
    staff: scope === 'school' || scope === 'own_classes',
    schoolWide: scope === 'school',
  };
}

export const STATUS_TONE: Record<
  AttendanceStatus,
  'good' | 'bad' | 'warn' | 'info' | 'neutral'
> = {
  present: 'good',
  absent: 'bad',
  late: 'warn',
  half_day: 'info',
  leave: 'neutral',
};

export function StatusBadge({ status }: { status: AttendanceStatus }) {
  return (
    <Badge tone={STATUS_TONE[status]}>{ATTENDANCE_STATUS_LABELS[status]}</Badge>
  );
}

/** Sections as "Class 1 A", in class order. */
export function useSections() {
  const { data, error } = useSchoolData<ClassDto[]>('/setup/classes');
  const sections = (data ?? []).flatMap((c) =>
    c.sections.map((s) => ({
      id: s.id,
      classId: c.id,
      label: `${c.name} ${s.name}`,
      studentCount: s.studentCount,
    })),
  );
  return { classes: data ?? [], sections, error };
}

export function SectionPicker({
  value,
  onChange,
  only,
  label = 'Section',
}: {
  value: string;
  onChange: (id: string) => void;
  only?: string[];
  label?: string;
}) {
  const { sections } = useSections();
  const shown = only ? sections.filter((s) => only.includes(s.id)) : sections;
  return (
    <SelectField
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">Pick a section</option>
      {shown.map((s) => (
        <option key={s.id} value={s.id}>
          {s.label}
        </option>
      ))}
    </SelectField>
  );
}

/** A parent's children or a student's own record, with a picker. */
export function useMyStudents() {
  const { data, error } = useSchoolData<MyStudentDto[]>('/my/students');
  const [picked, setPicked] = useState<string>('');
  const students = data ?? [];
  const current =
    students.find((s) => s.studentId === picked) ?? students[0] ?? null;
  return { students, current, setPicked, loaded: data !== null, error };
}

export function MyStudentPicker({
  students,
  current,
  onPick,
}: {
  students: MyStudentDto[];
  current: MyStudentDto | null;
  onPick: (id: string) => void;
}) {
  if (students.length < 2) return null;
  return (
    <div className="max-w-xs">
      <SelectField
        label="Child"
        value={current?.studentId ?? ''}
        onChange={(e) => onPick(e.target.value)}
      >
        {students.map((s) => (
          <option key={s.studentId} value={s.studentId}>
            {s.name} {s.className ? `(${s.className})` : ''}
          </option>
        ))}
      </SelectField>
    </div>
  );
}

export function NoStudents({ loaded }: { loaded: boolean }) {
  if (!loaded) return <p className="text-muted">Loading…</p>;
  return (
    <p className="text-muted">
      No student is linked to your sign-in at this school. Please ask the school
      office.
    </p>
  );
}

/** A week: periods down the side, Monday to Saturday across. */
export function TimetableGrid({
  timetable,
  renderCell,
}: {
  timetable: TimetableDto;
  renderCell?: (day: number, periodId: string) => ReactNode;
}) {
  if (timetable.periods.length === 0) {
    return (
      <p className="text-sm text-muted">
        The school has not set its periods yet.
      </p>
    );
  }
  const slotAt = (day: number, periodId: string) =>
    timetable.slots.find((s) => s.dayOfWeek === day && s.periodId === periodId);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] border-collapse text-sm">
        <thead>
          <tr>
            <th className="w-28 border-b border-line p-2 text-left text-muted">
              Period
            </th>
            {WEEKDAYS.map((d) => (
              <th
                key={d}
                className="border-b border-line p-2 text-left font-medium"
              >
                {WEEKDAY_SHORT[d]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {timetable.periods.map((p) => (
            <tr key={p.id} className={p.isBreak ? 'bg-canvas' : ''}>
              <td className="border-b border-line p-2 align-top">
                <span className="block font-medium">{p.name}</span>
                <span className="text-xs text-muted">
                  {p.startTime}–{p.endTime}
                </span>
              </td>
              {WEEKDAYS.map((d) => {
                if (p.isBreak) {
                  return (
                    <td
                      key={d}
                      className="border-b border-line p-2 text-xs text-muted"
                    >
                      Break
                    </td>
                  );
                }
                const slot = slotAt(d, p.id);
                return (
                  <td key={d} className="border-b border-line p-2 align-top">
                    {renderCell ? (
                      renderCell(d, p.id)
                    ) : slot ? (
                      <>
                        <span className="block font-medium">
                          {slot.subject.name}
                        </span>
                        <span className="text-xs text-muted">
                          {slot.section
                            ? `${slot.section.className} ${slot.section.name}`
                            : (slot.teacher?.name ?? 'No teacher yet')}
                        </span>
                      </>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TallyLine({ tally }: { tally: AttendanceTally }) {
  if (tally.workingDays === 0) {
    return <span className="text-muted">No attendance recorded yet</span>;
  }
  return (
    <span>
      {tally.attendedDays} of {tally.workingDays} days
      {tally.percent !== null ? ` (${tally.percent}%)` : ''}
    </span>
  );
}

const marksText = (marks: number | null, absent: boolean) =>
  absent ? 'Absent' : marks === null ? '—' : String(marks);

/** A printable report card for one student and one academic year. */
export function ReportCard({ card }: { card: ReportCardDto }) {
  return (
    <article className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-8 shadow-sm print:border-0 print:p-0 print:shadow-none">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="text-lg font-semibold">{card.school.name}</p>
          <p className="text-sm text-muted">
            Report card, {card.academicYear.name}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">Student</dt>
          <dd className="font-medium">{card.student.name}</dd>
          <dt className="text-muted">Admission no.</dt>
          <dd>{card.student.admissionNumber}</dd>
          <dt className="text-muted">Class</dt>
          <dd>
            {card.student.className ?? '—'}
            {card.student.rollNumber ? `, roll ${card.student.rollNumber}` : ''}
          </dd>
          <dt className="text-muted">Date of birth</dt>
          <dd>{formatDate(card.student.dateOfBirth)}</dd>
        </dl>
      </header>
      {card.exams.length === 0 ? (
        <p className="text-sm text-muted">
          No results have been published yet.
        </p>
      ) : (
        card.exams.map((exam) => (
          <section key={exam.id}>
            <h3 className="mb-2 flex items-center gap-2 font-semibold">
              {exam.name}
              {!exam.published ? <Badge tone="warn">Draft</Badge> : null}
            </h3>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="text-left text-muted">
                  <th className="border-b border-line py-1.5">Subject</th>
                  <th className="border-b border-line py-1.5 text-right">
                    Marks
                  </th>
                  <th className="border-b border-line py-1.5 text-right">
                    Out of
                  </th>
                  <th className="border-b border-line py-1.5 text-right">
                    Grade
                  </th>
                </tr>
              </thead>
              <tbody>
                {exam.subjects.map((s) => (
                  <tr key={s.subjectName}>
                    <td className="border-b border-line py-1.5">
                      {s.subjectName}
                    </td>
                    <td
                      className={`border-b border-line py-1.5 text-right ${!s.absent && s.marks !== null && s.marks < s.passMarks ? 'text-danger' : ''}`}
                    >
                      {marksText(s.marks, s.absent)}
                    </td>
                    <td className="border-b border-line py-1.5 text-right text-muted">
                      {s.maxMarks}
                    </td>
                    <td className="border-b border-line py-1.5 text-right font-medium">
                      {s.grade ?? '—'}
                    </td>
                  </tr>
                ))}
                <tr className="font-medium">
                  <td className="py-1.5">Total</td>
                  <td className="py-1.5 text-right">{exam.summary.obtained}</td>
                  <td className="py-1.5 text-right text-muted">
                    {exam.summary.max}
                  </td>
                  <td className="py-1.5 text-right">
                    {exam.summary.grade ?? '—'}
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="mt-1 text-sm text-muted">
              {exam.summary.percent !== null
                ? `${exam.summary.percent}%`
                : 'No marks yet'}
              {exam.summary.pending > 0
                ? `, ${exam.summary.pending} subject(s) not marked yet`
                : ''}
            </p>
          </section>
        ))
      )}
      <footer className="border-t border-line pt-3 text-sm">
        <span className="text-muted">Attendance this year: </span>
        <TallyLine tally={card.attendance} />
      </footer>
    </article>
  );
}

export function EmptyCard({ children }: { children: ReactNode }) {
  return (
    <Card>
      <p className="text-sm text-muted">{children}</p>
    </Card>
  );
}
