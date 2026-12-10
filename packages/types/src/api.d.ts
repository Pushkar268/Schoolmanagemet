import type { Permission } from './permissions.js';
import type { SchoolRole } from './roles.js';
/** Header the apps send to say which school a request is for. */
export declare const SCHOOL_HEADER = "x-school-slug";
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
        isPlatformAdmin: boolean;
    };
    memberships: MembershipSummary[];
}
/** GET /api/school/context: the signed-in person's view of one school. */
export interface SchoolContextResponse {
    school: SchoolSummary;
    roles: SchoolRole[];
    permissions: Permission[];
    enabledModules: string[];
}
//# sourceMappingURL=api.d.ts.map