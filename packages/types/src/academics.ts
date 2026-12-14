/**
 * Academics (ADR-007): subjects, teachers, periods, timetable, attendance,
 * exams, marks and report cards. Values both apps and the API agree on, and
 * the shapes the API returns.
 */

// --- Attendance --------------------------------------------------------------

export const ATTENDANCE_STATUSES = [
  'present',
  'absent',
  'late',
  'half_day',
  'leave',
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  half_day: 'Half day',
  leave: 'On leave',
};

/** One-letter marks for registers and calendars. */
export const ATTENDANCE_STATUS_SHORT: Record<AttendanceStatus, string> = {
  present: 'P',
  absent: 'A',
  late: 'L',
  half_day: 'H',
  leave: 'LV',
};

/**
 * How much of a day each status counts as attended. Late counts as present;
 * a half day as half; leave is excused but not attended.
 */
export const ATTENDANCE_WEIGHT: Record<AttendanceStatus, number> = {
  present: 1,
  late: 1,
  half_day: 0.5,
  absent: 0,
  leave: 0,
};

export interface AttendanceTally {
  /** Days a register was taken for the student. */
  workingDays: number;
  /** Present + late + half of half days. */
  attendedDays: number;
  counts: Record<AttendanceStatus, number>;
  /** attended / working, 0-100 with one decimal, or null with no days. */
  percent: number | null;
}

export function tallyAttendance(
  statuses: readonly AttendanceStatus[],
): AttendanceTally {
  const counts = Object.fromEntries(
    ATTENDANCE_STATUSES.map((s) => [s, 0]),
  ) as Record<AttendanceStatus, number>;
  let attended = 0;
  for (const s of statuses) {
    counts[s] += 1;
    attended += ATTENDANCE_WEIGHT[s];
  }
  return {
    workingDays: statuses.length,
    attendedDays: attended,
    counts,
    percent: statuses.length
      ? Math.round((attended / statuses.length) * 1000) / 10
      : null,
  };
}

// --- Timetable ---------------------------------------------------------------

/** ISO weekday numbers: 1 is Monday. Schools in India work Monday to Saturday. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

export const WEEKDAY_SHORT: Record<Weekday, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

/** The weekday of a YYYY-MM-DD date, or null on Sunday. */
export function weekdayOf(date: string): Weekday | null {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? null : (day as Weekday);
}

// --- Grades ------------------------------------------------------------------

export interface GradeBand {
  grade: string;
  /** Lowest percentage, inclusive, for this grade. */
  min: number;
}

/** CBSE nine-point scale on the percentage. A per-school scale is later. */
export const GRADE_SCALE: readonly GradeBand[] = [
  { grade: 'A1', min: 91 },
  { grade: 'A2', min: 81 },
  { grade: 'B1', min: 71 },
  { grade: 'B2', min: 61 },
  { grade: 'C1', min: 51 },
  { grade: 'C2', min: 41 },
  { grade: 'D', min: 33 },
  { grade: 'E', min: 0 },
];

/** Percentage rounded to two decimals; null when there is no maximum. */
export function percentOf(obtained: number, max: number): number | null {
  if (max <= 0) return null;
  return Math.round((obtained / max) * 10_000) / 100;
}

export function gradeFor(percent: number | null): string | null {
  if (percent === null) return null;
  return GRADE_SCALE.find((b) => percent >= b.min)!.grade;
}

/** One paper's result for one student. */
export interface PaperScore {
  maxMarks: number;
  passMarks: number;
  /** null when not entered yet. */
  marks: number | null;
  absent: boolean;
}

export interface ScoreSummary {
  obtained: number;
  max: number;
  percent: number | null;
  grade: string | null;
  /** Every entered paper at or above its pass marks. */
  passed: boolean;
  /** Papers with no marks yet (not counted in the totals). */
  pending: number;
}

/**
 * Totals over a student's papers. Absent counts as zero out of the maximum;
 * papers with nothing entered yet are left out and counted as pending.
 */
export function summariseScores(scores: readonly PaperScore[]): ScoreSummary {
  let obtained = 0;
  let max = 0;
  let pending = 0;
  let passed = true;
  for (const s of scores) {
    if (!s.absent && s.marks === null) {
      pending += 1;
      continue;
    }
    const got = s.absent ? 0 : s.marks!;
    obtained += got;
    max += s.maxMarks;
    if (got < s.passMarks) passed = false;
  }
  const percent = percentOf(obtained, max);
  return {
    obtained,
    max,
    percent,
    grade: gradeFor(percent),
    passed: max > 0 && passed,
    pending,
  };
}

// --- DTOs: setup ---------------------------------------------------------------

export interface SubjectDto {
  id: string;
  name: string;
  code: string | null;
  sortOrder: number;
  active: boolean;
}

export interface PeriodDto {
  id: string;
  name: string;
  /** HH:MM, 24-hour. */
  startTime: string;
  endTime: string;
  sortOrder: number;
  isBreak: boolean;
}

export interface PersonRef {
  userId: string;
  name: string;
}

export interface TeachingAssignmentDto {
  id: string;
  academicYearId: string;
  sectionId: string;
  subjectId: string;
  teacher: PersonRef;
}

/** A section a teacher works with this year, and why. */
export interface TeacherSectionDto {
  sectionId: string;
  sectionName: string;
  classId: string;
  className: string;
  isClassTeacher: boolean;
  subjects: { id: string; name: string }[];
}

export interface MyClassesDto {
  academicYear: { id: string; name: string } | null;
  sections: TeacherSectionDto[];
}

// --- DTOs: timetable -----------------------------------------------------------

export interface TimetableSlotDto {
  id: string;
  dayOfWeek: Weekday;
  periodId: string;
  subject: { id: string; name: string };
  teacher: PersonRef | null;
  /** Set on a teacher's timetable: where the teacher is. */
  section?: { id: string; name: string; className: string };
}

export interface TimetableDto {
  academicYear: { id: string; name: string } | null;
  periods: PeriodDto[];
  slots: TimetableSlotDto[];
  /** For a section's timetable. */
  section?: { id: string; name: string; className: string };
  /** For a teacher's timetable. */
  teacher?: PersonRef;
}

// --- DTOs: attendance ----------------------------------------------------------

export interface RosterStudentDto {
  studentId: string;
  name: string;
  admissionNumber: string;
  rollNumber: number | null;
  status: AttendanceStatus | null;
  remark: string | null;
}

export interface SectionAttendanceDto {
  date: string;
  section: { id: string; name: string; className: string };
  /** null until attendance has been taken for the day. */
  register: { takenBy: string; takenAt: string; updatedAt: string } | null;
  /** Whether this person may save attendance for this day. */
  canMark: boolean;
  students: RosterStudentDto[];
}

export interface AttendanceOverviewRow {
  sectionId: string;
  sectionName: string;
  className: string;
  classTeacher: string | null;
  enrolled: number;
  taken: boolean;
  counts: Record<AttendanceStatus, number> | null;
}

export interface AttendanceOverviewDto {
  date: string;
  sections: AttendanceOverviewRow[];
  totals: {
    sections: number;
    taken: number;
    enrolled: number;
    present: number;
    absent: number;
  };
}

export interface AttendanceDayDto {
  date: string;
  status: AttendanceStatus;
  remark: string | null;
}

export interface StudentAttendanceDto {
  studentId: string;
  /** YYYY-MM */
  month: string;
  days: AttendanceDayDto[];
  monthTally: AttendanceTally;
  yearTally: AttendanceTally;
}

// --- DTOs: exams ---------------------------------------------------------------

export const EXAM_STATUSES = ['draft', 'published'] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];

export interface ExamPaperDto {
  id: string;
  examId: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  maxMarks: number;
  passMarks: number;
  heldOn: string | null;
  /** Per section of the class: students with marks or absent / enrolled. */
  sections: {
    sectionId: string;
    sectionName: string;
    entered: number;
    enrolled: number;
    teacher: PersonRef | null;
    /** Whether this person may enter marks here. */
    canEnter: boolean;
  }[];
}

export interface ExamDto {
  id: string;
  academicYearId: string;
  academicYearName: string;
  name: string;
  startsOn: string | null;
  endsOn: string | null;
  status: ExamStatus;
  publishedAt: string | null;
  /** Marks entered / marks expected over every paper (teachers: theirs). */
  progress: { entered: number; expected: number };
}

export interface ExamDetailDto extends ExamDto {
  papers: ExamPaperDto[];
}

export interface MarkRowDto {
  studentId: string;
  name: string;
  admissionNumber: string;
  rollNumber: number | null;
  marks: number | null;
  absent: boolean;
}

export interface MarksSheetDto {
  exam: { id: string; name: string; status: ExamStatus };
  paper: {
    id: string;
    subjectName: string;
    className: string;
    maxMarks: number;
    passMarks: number;
  };
  section: { id: string; name: string };
  canEnter: boolean;
  rows: MarkRowDto[];
}

export interface ResultsDto {
  exam: { id: string; name: string; status: ExamStatus };
  section: { id: string; name: string; className: string };
  subjects: {
    paperId: string;
    subjectName: string;
    maxMarks: number;
    passMarks: number;
  }[];
  students: {
    studentId: string;
    name: string;
    admissionNumber: string;
    rollNumber: number | null;
    /** Same order as subjects. */
    marks: { marks: number | null; absent: boolean; grade: string | null }[];
    summary: ScoreSummary;
  }[];
}

export interface ReportCardDto {
  school: { name: string };
  academicYear: { id: string; name: string };
  student: {
    id: string;
    name: string;
    admissionNumber: string;
    dateOfBirth: string;
    className: string | null;
    rollNumber: number | null;
  };
  exams: {
    id: string;
    name: string;
    published: boolean;
    subjects: {
      subjectName: string;
      maxMarks: number;
      passMarks: number;
      marks: number | null;
      absent: boolean;
      grade: string | null;
    }[];
    summary: ScoreSummary;
  }[];
  attendance: AttendanceTally;
}

// --- DTOs: my views ------------------------------------------------------------

export interface MyStudentDto {
  studentId: string;
  name: string;
  admissionNumber: string;
  className: string | null;
  sectionId: string | null;
}
