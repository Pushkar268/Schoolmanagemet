/**
 * Admissions and student records: the values both apps and the API agree on,
 * and the shapes the API returns.
 */

export const GENDERS = ['male', 'female', 'other'] as const;
export type Gender = (typeof GENDERS)[number];

export const GUARDIAN_RELATIONS = [
  'father',
  'mother',
  'guardian',
  'grandparent',
  'other',
] as const;
export type GuardianRelation = (typeof GUARDIAN_RELATIONS)[number];

export const ENQUIRY_SOURCES = [
  'walk_in',
  'phone',
  'website',
  'referral',
  'other',
] as const;
export type EnquirySource = (typeof ENQUIRY_SOURCES)[number];

export const ENQUIRY_STATUSES = ['open', 'converted', 'closed'] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const APPLICATION_STATUSES = [
  'submitted',
  'approved',
  'rejected',
  'admitted',
  'withdrawn',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const STUDENT_STATUSES = ['active', 'left'] as const;
export type StudentStatus = (typeof STUDENT_STATUSES)[number];

export const DOCUMENT_TYPES = [
  'birth_certificate',
  'transfer_certificate',
  'report_card',
  'photo',
  'address_proof',
  'id_proof',
  'other',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  birth_certificate: 'Birth certificate',
  transfer_certificate: 'Transfer certificate',
  report_card: 'Previous report card',
  photo: 'Photograph',
  address_proof: 'Address proof',
  id_proof: 'ID proof',
  other: 'Other',
};

/** Files a school can upload: PDF, JPEG or PNG, at most 5 MB. */
export const DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_CONTENT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  submitted: 'Waiting for decision',
  approved: 'Approved, not yet admitted',
  rejected: 'Rejected',
  admitted: 'Admitted',
  withdrawn: 'Withdrawn',
};

// ---------------------------------------------------------------------------
// Response shapes. Dates without a time travel as YYYY-MM-DD strings.
// ---------------------------------------------------------------------------

export interface AcademicYearDto {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface SectionDto {
  id: string;
  classId: string;
  name: string;
  capacity: number | null;
  classTeacher: { userId: string; name: string } | null;
  studentCount: number;
}

export interface ClassDto {
  id: string;
  name: string;
  sortOrder: number;
  sections: SectionDto[];
}

export interface EnquiryDto {
  id: string;
  childName: string;
  classId: string | null;
  className: string | null;
  guardianName: string;
  phoneNumber: string;
  email: string | null;
  source: EnquirySource;
  status: EnquiryStatus;
  notes: string | null;
  followUpOn: string | null;
  applicationId: string | null;
  createdAt: string;
}

export interface GuardianInput {
  name: string;
  relation: GuardianRelation;
  phoneNumber: string;
  email?: string | null;
  occupation?: string | null;
  isPrimary: boolean;
}

export interface ApplicationSummaryDto {
  id: string;
  applicationNumber: string;
  firstName: string;
  lastName: string | null;
  className: string;
  academicYearName: string;
  status: ApplicationStatus;
  primaryGuardianPhone: string | null;
  createdAt: string;
}

export interface DocumentDto {
  id: string;
  type: DocumentType;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  verifiedAt: string | null;
  createdAt: string;
}

export interface ApplicationDto extends ApplicationSummaryDto {
  enquiryId: string | null;
  dateOfBirth: string;
  gender: Gender;
  classId: string;
  academicYearId: string;
  previousSchool: string | null;
  address: string | null;
  guardians: GuardianInput[];
  assessmentOn: string | null;
  assessmentNotes: string | null;
  decisionRemarks: string | null;
  decidedAt: string | null;
  decidedBy: string | null;
  studentId: string | null;
  documents: DocumentDto[];
}

export interface GuardianDto {
  id: string;
  name: string;
  relation: GuardianRelation;
  phoneNumber: string;
  email: string | null;
  occupation: string | null;
  isPrimary: boolean;
}

export interface EnrolmentDto {
  id: string;
  academicYearId: string;
  academicYearName: string;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  rollNumber: number | null;
}

export interface StudentSummaryDto {
  id: string;
  admissionNumber: string;
  firstName: string;
  lastName: string | null;
  status: StudentStatus;
  /** Class and section in the current academic year, e.g. "Class 5 A". */
  currentClass: string | null;
}

export interface StudentDto extends StudentSummaryDto {
  dateOfBirth: string;
  gender: Gender;
  bloodGroup: string | null;
  address: string | null;
  previousSchool: string | null;
  admittedOn: string;
  applicationId: string | null;
  guardians: GuardianDto[];
  enrolments: EnrolmentDto[];
  documents: DocumentDto[];
  siblings: { id: string; name: string; admissionNumber: string }[];
  /** The student's own sign-in, when the front office has given one. */
  signIn: { phoneNumber: string | null } | null;
}

export interface Paged<T> {
  items: T[];
  total: number;
}
