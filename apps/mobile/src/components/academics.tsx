import {
  ATTENDANCE_STATUS_LABELS,
  scopeFor,
  type AttendanceStatus,
  type MyStudentDto,
  type Permission,
  type SchoolRole,
} from '@school/types';
import { colors, radius, spacing } from '@school/ui';
import { Pressable, Text, View } from 'react-native';
import { Muted } from './ui';

export const STATUS_COLOR: Record<AttendanceStatus, string> = {
  present: colors.success,
  late: '#B45309',
  half_day: colors.primary,
  absent: colors.danger,
  leave: colors.mutedText,
};

export function StatusPill({ status }: { status: AttendanceStatus }) {
  return (
    <Text style={{ color: STATUS_COLOR[status], fontWeight: '600' }}>
      {ATTENDANCE_STATUS_LABELS[status]}
    </Text>
  );
}

/** Staff work school-wide or with their own classes; others are families. */
export function isStaff(roles: SchoolRole[], permission: Permission): boolean {
  const scope = scopeFor(roles, permission);
  return scope === 'school' || scope === 'own_classes';
}

/** Tabs to switch between a parent's children. */
export function ChildTabs({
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
    <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
      {students.map((s) => {
        const on = s.studentId === current?.studentId;
        return (
          <Pressable
            key={s.studentId}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onPick(s.studentId)}
            style={{
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: on ? colors.primary : colors.border,
              backgroundColor: on ? colors.primary : colors.surface,
            }}
          >
            <Text style={{ color: on ? colors.primaryText : colors.text }}>
              {s.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function NoStudent() {
  return (
    <Muted>
      No student is linked to your sign-in at this school. Please ask the school
      office.
    </Muted>
  );
}
