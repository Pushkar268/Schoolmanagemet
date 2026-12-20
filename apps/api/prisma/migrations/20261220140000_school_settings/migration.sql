-- School policy settings (ADR-008): one row per school.

-- CreateTable
CREATE TABLE "school_settings" (
    "school_id" UUID NOT NULL,
    "front_office" JSONB NOT NULL DEFAULT '{}',
    "administration" JSONB NOT NULL DEFAULT '{}',
    "academics" JSONB NOT NULL DEFAULT '{}',
    "updated_by_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "school_settings_pkey" PRIMARY KEY ("school_id")
);

-- AddForeignKey
ALTER TABLE "school_settings" ADD CONSTRAINT "school_settings_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tenant isolation (rule 1). The primary key is the school_id index.
ALTER TABLE "school_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "school_settings" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "school_settings"
  USING ("school_id" = app_current_school_id() OR app_is_platform_admin())
  WITH CHECK ("school_id" = app_current_school_id() OR app_is_platform_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "school_settings" TO school_app;
