import type { Permission } from './permissions.js';
import type { AccessRole, SchoolRole, SupportCapability } from './roles.js';

/** Header the apps send to say which school a request is for. */
export const SCHOOL_HEADER = 'x-school-slug';

export interface SchoolSummary {
  id: string;
  slug: string;
  name: string;
}

export interface MembershipSummary {
  school: SchoolSummary;
  roles: SchoolRole[];
}

/** GET /api/me */
export interface MeResponse {
  user: {
    id: string;
    name: string;
    email: string | null;
    phoneNumber: string | null;
    /** Profile photo as a data URL, or null for initials. */
    image: string | null;
    isPlatformAdmin: boolean;
    /** On the operator's support team (ADR-009): reads any active school. */
    isSupportStaff: boolean;
    /** What a support team member may do besides reading (ADR-010). */
    supportCapabilities: SupportCapability[];
    /** Signs in with a password (staff); false for one-time-code sign-in. */
    hasPassword: boolean;
  };
  memberships: MembershipSummary[];
}

/** GET /api/school/context: the signed-in person's view of one school. */
export interface SchoolContextResponse {
  school: SchoolSummary;
  roles: AccessRole[];
  permissions: Permission[];
  enabledModules: string[];
}

/** GET /api/platform/support-staff: one member of the support team. */
export interface SupportStaffDto {
  userId: string;
  name: string;
  email: string;
  /** What they can do inside schools besides reading (ADR-010). */
  capabilities: SupportCapability[];
}

/** POST /api/platform/support-staff */
export interface AddSupportStaffResponse extends SupportStaffDto {
  /** Set only when a new sign-in was created. Shown once. */
  temporaryPassword: string | null;
}
