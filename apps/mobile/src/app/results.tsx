import type { MyStudentDto, ReportCardDto } from '@school/types';
import { colors, spacing } from '@school/ui';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ChildTabs, NoStudent, isStaff } from '@/components/academics';
import { Card, ErrorText, Muted, Screen } from '@/components/ui';
import { useSchoolContext, useSchoolData } from '@/lib/use-school-data';

function FamilyResults() {
  const { data: students } = useSchoolData<MyStudentDto[]>('/my/students');
  const [picked, setPicked] = useState('');
  const current =
    students?.find((s) => s.studentId === picked) ?? students?.[0] ?? null;
  const { data, error } = useSchoolData<ReportCardDto>(
    current ? `/my/students/${current.studentId}/report-card` : null,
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
      {data ? (
        <ScrollView contentContainerStyle={{ gap: spacing.md }}>
          {data.exams.length === 0 ? (
            <Muted>No results have been published yet.</Muted>
          ) : null}
          {data.exams.map((exam) => (
            <Card key={exam.id}>
              <Text
                style={{ fontSize: 18, fontWeight: '600', color: colors.text }}
              >
                {exam.name}
              </Text>
              {exam.subjects.map((s) => (
                <View
                  key={s.subjectName}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text style={{ color: colors.text }}>{s.subjectName}</Text>
                  <Text
                    style={{
                      color:
                        !s.absent && s.marks !== null && s.marks < s.passMarks
                          ? colors.danger
                          : colors.text,
                    }}
                  >
                    {s.absent ? 'Absent' : (s.marks ?? '—')}/{s.maxMarks}
                    {s.grade ? `  ${s.grade}` : ''}
                  </Text>
                </View>
              ))}
              <Muted>
                Total {exam.summary.obtained}/{exam.summary.max}
                {exam.summary.percent !== null
                  ? ` (${exam.summary.percent}%)`
                  : ''}
                {exam.summary.grade ? `, grade ${exam.summary.grade}` : ''}
              </Muted>
            </Card>
          ))}
          <Muted>
            Attendance this year: {data.attendance.attendedDays} of{' '}
            {data.attendance.workingDays} days
          </Muted>
        </ScrollView>
      ) : null}
    </Screen>
  );
}

export default function ResultsScreen() {
  const { data: ctx } = useSchoolContext();
  if (!ctx)
    return (
      <Screen>
        <Muted>Loading…</Muted>
      </Screen>
    );
  if (isStaff(ctx.roles, 'marks.read')) {
    return (
      <Screen>
        <Muted>Enter marks and see class results on the web app.</Muted>
      </Screen>
    );
  }
  return <FamilyResults />;
}
