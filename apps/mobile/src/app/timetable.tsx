import {
  WEEKDAYS,
  WEEKDAY_LABELS,
  weekdayOf,
  type MyStudentDto,
  type TimetableDto,
  type Weekday,
} from '@school/types';
import { colors, radius, spacing } from '@school/ui';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ChildTabs, NoStudent, isStaff } from '@/components/academics';
import { Card, ErrorText, Muted, Screen } from '@/components/ui';
import { useSchoolContext, useSchoolData } from '@/lib/use-school-data';

function todayWeekday(): Weekday {
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  return weekdayOf(today) ?? 1;
}

function Week({ timetable }: { timetable: TimetableDto }) {
  const [day, setDay] = useState<Weekday>(todayWeekday());
  return (
    <>
      <ScrollView horizontal contentContainerStyle={{ gap: spacing.sm }}>
        {WEEKDAYS.map((d) => {
          const on = d === day;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setDay(d)}
              style={{
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
                borderRadius: radius.md,
                backgroundColor: on ? colors.primary : colors.surface,
                borderWidth: 1,
                borderColor: on ? colors.primary : colors.border,
              }}
            >
              <Text style={{ color: on ? colors.primaryText : colors.text }}>
                {WEEKDAY_LABELS[d].slice(0, 3)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <ScrollView contentContainerStyle={{ gap: spacing.sm }}>
        {timetable.periods.map((p) => {
          const slot = timetable.slots.find(
            (s) => s.dayOfWeek === day && s.periodId === p.id,
          );
          return (
            <Card key={p.id}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                }}
              >
                <Text style={{ fontWeight: '600', color: colors.text }}>
                  {p.isBreak ? 'Break' : (slot?.subject.name ?? 'Free')}
                </Text>
                <Muted>
                  {p.startTime}–{p.endTime}
                </Muted>
              </View>
              {slot ? (
                <Muted>
                  {slot.section
                    ? `${slot.section.className} ${slot.section.name}`
                    : (slot.teacher?.name ?? '')}
                </Muted>
              ) : null}
            </Card>
          );
        })}
      </ScrollView>
    </>
  );
}

function TeacherWeek() {
  const { data, error } = useSchoolData<TimetableDto>('/timetable/mine');
  return (
    <Screen>
      <ErrorText>{error}</ErrorText>
      {data ? <Week timetable={data} /> : <Muted>Loading…</Muted>}
    </Screen>
  );
}

function ClassWeek() {
  const { data: students } = useSchoolData<MyStudentDto[]>('/my/students');
  const [picked, setPicked] = useState('');
  const current =
    students?.find((s) => s.studentId === picked) ?? students?.[0] ?? null;
  const { data, error } = useSchoolData<TimetableDto>(
    current ? `/my/students/${current.studentId}/timetable` : null,
  );
  if (students && !current)
    return (
      <Screen>
        <NoStudent />
      </Screen>
    );
  return (
    <Screen>
      <ChildTabs
        students={students ?? []}
        current={current}
        onPick={setPicked}
      />
      <ErrorText>{error}</ErrorText>
      {data ? <Week timetable={data} /> : null}
    </Screen>
  );
}

export default function TimetableScreen() {
  const { data: ctx } = useSchoolContext();
  if (!ctx)
    return (
      <Screen>
        <Muted>Loading…</Muted>
      </Screen>
    );
  return isStaff(ctx.roles, 'timetable.read') ? <TeacherWeek /> : <ClassWeek />;
}
