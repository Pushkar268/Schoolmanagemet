-- What each support team member may do besides reading (ADR-010): any of
-- 'edit', 'delete', 'users'. Empty means read only.

-- AlterTable
ALTER TABLE "users" ADD COLUMN "support_access" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "users" ADD CONSTRAINT "users_support_access_check"
  CHECK ("support_access" <@ ARRAY['edit', 'delete', 'users']::TEXT[]);
