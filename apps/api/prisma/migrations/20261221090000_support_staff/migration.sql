-- The operator's support team (ADR-009): reads any active school, changes
-- nothing. A flag on the user, like is_platform_admin. users is not a
-- school's table, so it has no school_id and no Row-Level Security.

-- AlterTable
ALTER TABLE "users" ADD COLUMN "is_support_staff" BOOLEAN NOT NULL DEFAULT false;
