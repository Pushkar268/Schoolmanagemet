import type {
  PeriodDto,
  SubjectDto,
  TeachingAssignmentDto,
} from '@school/types';
import { studentName } from '../fees/mappers.js';

export { studentName };

export function toSubjectDto(s: {
  id: string;
  name: string;
  code: string | null;
  sortOrder: number;
  active: boolean;
}): SubjectDto {
  return {
    id: s.id,
    name: s.name,
    code: s.code,
    sortOrder: s.sortOrder,
    active: s.active,
  };
}

export function toPeriodDto(p: {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  sortOrder: number;
  isBreak: boolean;
}): PeriodDto {
  return {
    id: p.id,
    name: p.name,
    startTime: p.startTime,
    endTime: p.endTime,
    sortOrder: p.sortOrder,
    isBreak: p.isBreak,
  };
}

export const PERIOD_ORDER = [
  { sortOrder: 'asc' },
  { startTime: 'asc' },
] as const;

export const SUBJECT_ORDER = [{ sortOrder: 'asc' }, { name: 'asc' }] as const;

export function toAssignmentDto(a: {
  id: string;
  academicYearId: string;
  sectionId: string;
  subjectId: string;
  teacher: { id: string; name: string };
}): TeachingAssignmentDto {
  return {
    id: a.id,
    academicYearId: a.academicYearId,
    sectionId: a.sectionId,
    subjectId: a.subjectId,
    teacher: { userId: a.teacher.id, name: a.teacher.name },
  };
}

/** "Class 1 A" */
export const sectionLabel = (s: {
  name: string;
  schoolClass: { name: string };
}) => `${s.schoolClass.name} ${s.name}`;
