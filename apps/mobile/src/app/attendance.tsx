import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_SHORT,
  type AttendanceStatus,
  type MyClassesDto,
  type MyStudentDto,
  type SectionAttendanceDto,
  type StudentAttendanceDto,
} from '@school/types';
import { colors, radius, spacing } from '@school/ui';
import { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import {
  ChildTabs,
  NoStudent,
  STATUS_COLOR,
  StatusPill,
  isStaff,
} from '@/components/academics';
import { Button, Card, ErrorText, Muted, Screen, Title } from '@/components/ui';
import { errorMessage, schoolApi } from '@/lib/api';
import { useSchoolContext, useSchoolData } from '@/lib/use-school-data';

/** Next status when a teacher taps a student: P → A → L → H → LV → P. */
function next(status: AttendanceStatus): AttendanceStatus {
  const i = ATTENDANCE_STATUSES.indexOf(status);
  return ATTENDANCE_STATUSES[(i + 1) % ATTENDANCE_STATUSES.length]!;
}

function TakeAttendance() {
  const { data: mine } = useSchoolData<MyClassesDto>('/academics/my-classes');
  const section = mine?.sections.find((s) => s.isClassTeacher) ?? null;
  const { data, error, reload } = useSchoolData<SectionAttendanceDto>(
    section ? `/attendance/sections/${section.sectionId}` : null,
  );
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  if (mine && !section) {
    return (
      <Screen>
        <Muted>Daily attendance is taken by class teachers.</Muted>
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen>
        <ErrorText>{error}</ErrorText>
        <Muted>Loading…</Muted>
      </Screen>
    );
  }
  const statusOf = (id: string, saved: AttendanceStatus | null) =>
    marks[id] ?? saved ?? 'present';

  async function save() {
    if (!data || !section) return;
    setBusy(true);
    setSaveError(null);
    try {
      await schoolApi(`/attendance/sections/${section.sectionId}`, 'PUT', {
        date: data.date,
        entries: data.students.map((s) => ({
          studentId: s.studentId,
          status: statusOf(s.studentId, s.status),
        })),
      });
      setMarks({});
      setMessage('Attendance saved.');
      reload();
    } catch (e) {
      setSaveError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>
        {data.section.className} {data.section.name}
      </Title>
      <Muted>
        {data.register
          ? `Taken by ${data.register.takenBy}. Tap a student to change.`
          : 'Everyone starts present. Tap a student to mark them absent, late, half day or on leave.'}
      </Muted>
      <FlatList
        data={data.students}
        keyExtractor={(s) => s.studentId}
        contentContainerStyle={{ gap: spacing.xs }}
        renderItem={({ item }) => {
          const status = statusOf(item.studentId, item.status);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${status}`}
              disabled={!data.canMark}
              onPress={() =>
                setMarks((m) => ({ ...m, [item.studentId]: next(status) }))
              }
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: spacing.md,
                borderRadius: radius.md,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <Text style={{ fontSize: 16, color: colors.text }}>
                {item.rollNumber ? `${item.rollNumber}. ` : ''}
                {item.name}
              </Text>
              <Text
                style={{
                  fontWeight: '700',
                  color: STATUS_COLOR[status],
                  minWidth: 32,
                  textAlign: 'right',
                }}
              >
                {ATTENDANCE_STATUS_SHORT[status]}
              </Text>
            </Pressable>
          );
        }}
      />
      {message ? (
        <Text style={{ color: colors.success }}>{message}</Text>
      ) : null}
      <ErrorText>{saveError}</ErrorText>
      {data.canMark ? (
        <Button
          title={data.register ? 'Save changes' : 'Save attendance'}
          busy={busy}
          onPress={save}
        />
      ) : null}
    </Screen>
  );
}

function MyAttendance() {
  const { data: students } = useSchoolData<MyStudentDto[]>('/my/students');
  const [picked, setPicked] = useState('');
  const current =
    students?.find((s) => s.studentId === picked) ?? students?.[0] ?? null;
  const { data, error } = useSchoolData<StudentAttendanceDto>(
    current ? `/my/students/${current.studentId}/attendance` : null,
  );
  if (students && !current) {
    return (
      <Screen>
        <NoStudent />
      </Screen>
    );
  }
  return (
    <Screen>
      <ChildTabs
        students={students ?? []}
        current={current}
        onPick={setPicked}
      />
      <ErrorText>{error}</ErrorText>
      {data ? (
        <>
          <Card>
            <Muted>This month</Muted>
            <Text
              style={{ fontSize: 18, fontWeight: '600', color: colors.text }}
            >
              {data.monthTally.workingDays
                ? `${data.monthTally.attendedDays} of ${data.monthTally.workingDays} days (${data.monthTally.percent}%)`
                : 'Nothing recorded yet'}
            </Text>
            <Muted>
              This year: {data.yearTally.attendedDays} of{' '}
              {data.yearTally.workingDays} days
            </Muted>
          </Card>
          <FlatList
            data={[...data.days].reverse()}
            keyExtractor={(d) => d.date}
            renderItem={({ item }) => (
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingVertical: spacing.sm,
                  borderBottomWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Text style={{ color: colors.text }}>
                  {new Date(`${item.date}T00:00:00Z`).toLocaleDateString(
                    'en-IN',
                    {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                      timeZone: 'UTC',
                    },
                  )}
                </Text>
                <StatusPill status={item.status} />
              </View>
            )}
          />
        </>
      ) : null}
    </Screen>
  );
}

export default function AttendanceScreen() {
  const { data: ctx } = useSchoolContext();
  if (!ctx)
    return (
      <Screen>
        <Muted>Loading…</Muted>
      </Screen>
    );
  return isStaff(ctx.roles, 'attendance.mark') ? (
    <TakeAttendance />
  ) : (
    <MyAttendance />
  );
}
