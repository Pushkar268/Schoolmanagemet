import type {
  ApplicationDto,
  ApplicationSummaryDto,
  EnquiryDto,
  GuardianInput,
} from '@school/types';
import { fromDate } from '../common/http.js';
import {
  DOCUMENT_SELECT,
  toDocumentDto,
  type DocumentRow,
} from '../documents/document-dto.js';
import type { Application, Enquiry } from '../generated/prisma/client.js';

export const ENQUIRY_INCLUDE = {
  schoolClass: { select: { name: true } },
  application: { select: { id: true } },
} as const;

export function toEnquiryDto(
  e: Enquiry & {
    schoolClass: { name: string } | null;
    application: { id: string } | null;
  },
): EnquiryDto {
  return {
    id: e.id,
    childName: e.childName,
    classId: e.classId,
    className: e.schoolClass?.name ?? null,
    guardianName: e.guardianName,
    phoneNumber: e.phoneNumber,
    email: e.email,
    source: e.source,
    status: e.status,
    notes: e.notes,
    followUpOn: fromDate(e.followUpOn),
    applicationId: e.application?.id ?? null,
    createdAt: e.createdAt.toISOString(),
  };
}

export const APPLICATION_SUMMARY_INCLUDE = {
  schoolClass: { select: { name: true } },
  academicYear: { select: { name: true } },
} as const;

export const APPLICATION_INCLUDE = {
  ...APPLICATION_SUMMARY_INCLUDE,
  documents: { select: DOCUMENT_SELECT, orderBy: { createdAt: 'asc' } },
} as const;

type SummaryRow = Application & {
  schoolClass: { name: string };
  academicYear: { name: string };
};

export function guardiansOf(
  a: Pick<Application, 'guardians'>,
): GuardianInput[] {
  return Array.isArray(a.guardians)
    ? (a.guardians as unknown as GuardianInput[])
    : [];
}

export function toApplicationSummaryDto(a: SummaryRow): ApplicationSummaryDto {
  const primary = guardiansOf(a).find((g) => g.isPrimary);
  return {
    id: a.id,
    applicationNumber: a.applicationNumber,
    firstName: a.firstName,
    lastName: a.lastName,
    className: a.schoolClass.name,
    academicYearName: a.academicYear.name,
    status: a.status,
    primaryGuardianPhone: primary?.phoneNumber ?? null,
    createdAt: a.createdAt.toISOString(),
  };
}

export function toApplicationDto(
  a: SummaryRow & { documents: DocumentRow[] },
  decidedByName: string | null,
): ApplicationDto {
  return {
    ...toApplicationSummaryDto(a),
    enquiryId: a.enquiryId,
    dateOfBirth: fromDate(a.dateOfBirth),
    gender: a.gender,
    classId: a.classId,
    academicYearId: a.academicYearId,
    previousSchool: a.previousSchool,
    address: a.address,
    guardians: guardiansOf(a),
    assessmentOn: fromDate(a.assessmentOn),
    assessmentNotes: a.assessmentNotes,
    decisionRemarks: a.decisionRemarks,
    decidedAt: a.decidedAt?.toISOString() ?? null,
    decidedBy: decidedByName,
    studentId: a.studentId,
    documents: a.documents.map(toDocumentDto),
  };
}
