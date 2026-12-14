'use client';

import { useState } from 'react';
import type { MyClassesDto, SubjectDto, TimetableDto } from '@school/types';
import {
  MyStudentPicker,
  NoStudents,
  SectionPicker,
  TimetableGrid,
  useMyStudents,
  useSchoolData,
  useStaffScope,
} from '@/components/academics';
import { NotAllowed, SchoolShell } from '@/components/school-shell';
import { Button, Card, ErrorText, SectionTitle } from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { useSchool } from '@/lib/use-school';

function SectionWeek({ sectionId }: { sectionId: string }) {
  const { can } = useSchool();
  const editable = can('timetable.manage');
  const { data, error, setData } = useSchoolData<TimetableDto>(
    `/timetable/sections/${sectionId}`,
  );
  const { data: subjects } = useSchoolData<SubjectDto[]>(
    editable ? '/academics/subjects' : null,
  );
  const [saveError, setSaveError] = useState<string | null>(null);

  async function set(day: number, periodId: string, subjectId: string) {
    setSaveError(null);
    try {
      setData(
        await schoolFetch<TimetableDto>(
          `/timetable/sections/${sectionId}/slots`,
          'PUT',
          { dayOfWeek: day, periodId, subjectId: subjectId || null },
        ),
      );
    } catch (e) {
      setSaveError(errorMessage(e));
    }
  }

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!data) return <p className="text-muted">Loading…</p>;
  return (
    <>
      <ErrorText>{saveError}</ErrorText>
      <TimetableGrid
        timetable={data}
        renderCell={
          editable
            ? (day, periodId) => {
                const slot = data.slots.find(
                  (s) => s.dayOfWeek === day && s.periodId === periodId,
                );
                return (
                  <div className="flex flex-col gap-1">
                    <select
                      aria-label={`Subject, day ${day}`}
                      className="h-8 w-full rounded-md border border-line bg-white px-1 text-sm"
                      value={slot?.subject.id ?? ''}
                      onChange={(e) => set(day, periodId, e.target.value)}
                    >
                      <option value="">—</option>
                      {(subjects ?? [])
                        .filter((s) => s.active)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                    {slot ? (
                      <span className="text-xs text-muted">
                        {slot.teacher?.name ?? 'No teacher assigned'}
                      </span>
                    ) : null}
                  </div>
                );
              }
            : undefined
        }
      />
    </>
  );
}

function MyWeek() {
  const { data, error } = useSchoolData<TimetableDto>('/timetable/mine');
  if (error) return <ErrorText>{error}</ErrorText>;
  if (!data) return <p className="text-muted">Loading…</p>;
  if (data.slots.length === 0)
    return (
      <p className="text-sm text-muted">No classes timetabled for you yet.</p>
    );
  return <TimetableGrid timetable={data} />;
}

function StaffTimetable() {
  const { roles } = useSchool();
  const isTeacher = roles.includes('teacher');
  const [tab, setTab] = useState<'mine' | 'section'>(
    isTeacher ? 'mine' : 'section',
  );
  const [sectionId, setSectionId] = useState('');
  const { data: mine } = useSchoolData<MyClassesDto>(
    isTeacher ? '/academics/my-classes' : null,
  );
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Timetable</h1>
      {isTeacher ? (
        <div className="flex gap-2">
          <Button
            variant={tab === 'mine' ? 'primary' : 'outline'}
            onClick={() => setTab('mine')}
          >
            My week
          </Button>
          <Button
            variant={tab === 'section' ? 'primary' : 'outline'}
            onClick={() => setTab('section')}
          >
            A class
          </Button>
        </div>
      ) : null}
      <Card>
        {tab === 'mine' ? (
          <>
            <SectionTitle>My week</SectionTitle>
            <MyWeek />
          </>
        ) : (
          <>
            <div className="mb-4 max-w-xs">
              <SectionPicker value={sectionId} onChange={setSectionId} />
            </div>
            {mine && !sectionId && mine.sections.length > 0 ? (
              <p className="mb-2 text-sm text-muted">
                Your classes:{' '}
                {mine.sections
                  .map((s) => `${s.className} ${s.sectionName}`)
                  .join(', ')}
              </p>
            ) : null}
            {sectionId ? (
              <SectionWeek key={sectionId} sectionId={sectionId} />
            ) : null}
          </>
        )}
      </Card>
    </div>
  );
}

function FamilyTimetable() {
  const { students, current, setPicked, loaded } = useMyStudents();
  const { data, error } = useSchoolData<TimetableDto>(
    current ? `/my/students/${current.studentId}/timetable` : null,
  );
  if (!current) return <NoStudents loaded={loaded} />;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">
        Timetable{current.className ? `, ${current.className}` : ''}
      </h1>
      <MyStudentPicker
        students={students}
        current={current}
        onPick={setPicked}
      />
      <Card>
        <ErrorText>{error}</ErrorText>
        {data ? <TimetableGrid timetable={data} /> : null}
      </Card>
    </div>
  );
}

function TimetableHome() {
  const { can } = useSchool();
  const { staff } = useStaffScope('timetable.read');
  if (staff) return <StaffTimetable />;
  if (can('timetable.read')) return <FamilyTimetable />;
  return <NotAllowed />;
}

export default function TimetablePage() {
  return (
    <SchoolShell>
      <TimetableHome />
    </SchoolShell>
  );
}
