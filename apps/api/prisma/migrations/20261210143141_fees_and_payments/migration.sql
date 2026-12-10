-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('issued', 'partially_paid', 'paid', 'cancelled');

-- CreateEnum
CREATE TYPE "InvoiceLineKind" AS ENUM ('fee', 'fine');

-- CreateEnum
CREATE TYPE "ConcessionCategory" AS ENUM ('sibling', 'staff_ward', 'merit', 'need_based', 'other');

-- CreateEnum
CREATE TYPE "ConcessionKind" AS ENUM ('percent', 'fixed');

-- CreateEnum
CREATE TYPE "ConcessionStatus" AS ENUM ('requested', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('cash', 'cheque', 'demand_draft', 'bank_transfer', 'upi', 'card', 'online');

-- CreateEnum
CREATE TYPE "ReversalKind" AS ENUM ('refund', 'cheque_bounced');

-- CreateEnum
CREATE TYPE "GatewayProvider" AS ENUM ('razorpay', 'test');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('created', 'paid', 'failed');

-- CreateTable
CREATE TABLE "fee_heads" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fee_heads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_structures" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "late_fine_paise" INTEGER NOT NULL DEFAULT 0,
    "late_fine_grace_days" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fee_structures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_instalments" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "structure_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "due_date" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fee_instalments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_structure_items" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "structure_id" UUID NOT NULL,
    "instalment_id" UUID NOT NULL,
    "fee_head_id" UUID NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "new_admissions_only" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fee_structure_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_concessions" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "fee_head_id" UUID,
    "category" "ConcessionCategory" NOT NULL,
    "kind" "ConcessionKind" NOT NULL,
    "value" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "ConcessionStatus" NOT NULL DEFAULT 'requested',
    "requested_by_id" TEXT NOT NULL,
    "decided_by_id" TEXT,
    "decided_at" TIMESTAMP(3),
    "decision_remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fee_concessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "student_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "instalment_id" UUID NOT NULL,
    "due_date" DATE NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'issued',
    "total_paise" INTEGER NOT NULL,
    "concession_paise" INTEGER NOT NULL DEFAULT 0,
    "fine_paise" INTEGER NOT NULL DEFAULT 0,
    "paid_paise" INTEGER NOT NULL DEFAULT 0,
    "cancel_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_lines" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "fee_head_id" UUID,
    "kind" "InvoiceLineKind" NOT NULL DEFAULT 'fee',
    "description" TEXT NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "concession_paise" INTEGER NOT NULL DEFAULT 0,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "invoice_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "receipt_number" TEXT NOT NULL,
    "student_id" UUID NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "reversed_paise" INTEGER NOT NULL DEFAULT 0,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT,
    "bank_name" TEXT,
    "instrument_date" DATE,
    "received_on" DATE NOT NULL,
    "remarks" TEXT,
    "gateway_payment_id" TEXT,
    "collected_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_allocations" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "reversed_paise" INTEGER NOT NULL DEFAULT 0,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "payment_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_reversals" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "kind" "ReversalKind" NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_reversals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_orders" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "provider" "GatewayProvider" NOT NULL,
    "gateway_order_id" TEXT NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'created',
    "payment_id" UUID,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_order_invoices" (
    "school_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "payment_order_invoices_pkey" PRIMARY KEY ("order_id","invoice_id")
);

-- CreateTable
CREATE TABLE "gateway_events" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "provider" "GatewayProvider" NOT NULL,
    "event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gateway_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_gateway_settings" (
    "school_id" UUID NOT NULL,
    "provider" "GatewayProvider" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "key_id" TEXT,
    "key_secret_encrypted" TEXT,
    "webhook_secret_encrypted" TEXT,
    "updated_by_id" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_gateway_settings_pkey" PRIMARY KEY ("school_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fee_heads_school_id_id_key" ON "fee_heads"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "fee_heads_school_id_name_key" ON "fee_heads"("school_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "fee_structures_school_id_id_key" ON "fee_structures"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "fee_structures_school_id_academic_year_id_class_id_key" ON "fee_structures"("school_id", "academic_year_id", "class_id");

-- CreateIndex
CREATE INDEX "fee_instalments_school_id_structure_id_idx" ON "fee_instalments"("school_id", "structure_id");

-- CreateIndex
CREATE UNIQUE INDEX "fee_instalments_school_id_id_key" ON "fee_instalments"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "fee_instalments_structure_id_name_key" ON "fee_instalments"("structure_id", "name");

-- CreateIndex
CREATE INDEX "fee_structure_items_school_id_structure_id_idx" ON "fee_structure_items"("school_id", "structure_id");

-- CreateIndex
CREATE UNIQUE INDEX "fee_structure_items_instalment_id_fee_head_id_key" ON "fee_structure_items"("instalment_id", "fee_head_id");

-- CreateIndex
CREATE INDEX "fee_concessions_school_id_student_id_academic_year_id_idx" ON "fee_concessions"("school_id", "student_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "fee_concessions_school_id_status_idx" ON "fee_concessions"("school_id", "status");

-- CreateIndex
CREATE INDEX "invoices_school_id_student_id_due_date_idx" ON "invoices"("school_id", "student_id", "due_date");

-- CreateIndex
CREATE INDEX "invoices_school_id_status_due_date_idx" ON "invoices"("school_id", "status", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_school_id_id_key" ON "invoices"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_school_id_invoice_number_key" ON "invoices"("school_id", "invoice_number");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_student_id_instalment_id_key" ON "invoices"("student_id", "instalment_id");

-- CreateIndex
CREATE INDEX "invoice_lines_school_id_invoice_id_idx" ON "invoice_lines"("school_id", "invoice_id");

-- CreateIndex
CREATE INDEX "payments_school_id_received_on_idx" ON "payments"("school_id", "received_on");

-- CreateIndex
CREATE INDEX "payments_school_id_student_id_idx" ON "payments"("school_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_school_id_id_key" ON "payments"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_school_id_receipt_number_key" ON "payments"("school_id", "receipt_number");

-- CreateIndex
CREATE UNIQUE INDEX "payments_school_id_gateway_payment_id_key" ON "payments"("school_id", "gateway_payment_id");

-- CreateIndex
CREATE INDEX "payment_allocations_school_id_invoice_id_idx" ON "payment_allocations"("school_id", "invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_allocations_payment_id_invoice_id_key" ON "payment_allocations"("payment_id", "invoice_id");

-- CreateIndex
CREATE INDEX "payment_reversals_school_id_created_at_idx" ON "payment_reversals"("school_id", "created_at");

-- CreateIndex
CREATE INDEX "payment_reversals_school_id_payment_id_idx" ON "payment_reversals"("school_id", "payment_id");

-- CreateIndex
CREATE INDEX "payment_orders_school_id_student_id_idx" ON "payment_orders"("school_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_orders_school_id_id_key" ON "payment_orders"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_orders_school_id_payment_id_key" ON "payment_orders"("school_id", "payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_orders_provider_gateway_order_id_key" ON "payment_orders"("provider", "gateway_order_id");

-- CreateIndex
CREATE INDEX "payment_order_invoices_school_id_invoice_id_idx" ON "payment_order_invoices"("school_id", "invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "gateway_events_school_id_provider_event_id_key" ON "gateway_events"("school_id", "provider", "event_id");

-- AddForeignKey
ALTER TABLE "fee_heads" ADD CONSTRAINT "fee_heads_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_school_id_academic_year_id_fkey" FOREIGN KEY ("school_id", "academic_year_id") REFERENCES "academic_years"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "classes"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_instalments" ADD CONSTRAINT "fee_instalments_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_instalments" ADD CONSTRAINT "fee_instalments_school_id_structure_id_fkey" FOREIGN KEY ("school_id", "structure_id") REFERENCES "fee_structures"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_structure_items" ADD CONSTRAINT "fee_structure_items_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_structure_items" ADD CONSTRAINT "fee_structure_items_school_id_structure_id_fkey" FOREIGN KEY ("school_id", "structure_id") REFERENCES "fee_structures"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_structure_items" ADD CONSTRAINT "fee_structure_items_school_id_instalment_id_fkey" FOREIGN KEY ("school_id", "instalment_id") REFERENCES "fee_instalments"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_structure_items" ADD CONSTRAINT "fee_structure_items_school_id_fee_head_id_fkey" FOREIGN KEY ("school_id", "fee_head_id") REFERENCES "fee_heads"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_school_id_academic_year_id_fkey" FOREIGN KEY ("school_id", "academic_year_id") REFERENCES "academic_years"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_school_id_fee_head_id_fkey" FOREIGN KEY ("school_id", "fee_head_id") REFERENCES "fee_heads"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_school_id_academic_year_id_fkey" FOREIGN KEY ("school_id", "academic_year_id") REFERENCES "academic_years"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_school_id_instalment_id_fkey" FOREIGN KEY ("school_id", "instalment_id") REFERENCES "fee_instalments"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_school_id_invoice_id_fkey" FOREIGN KEY ("school_id", "invoice_id") REFERENCES "invoices"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_school_id_fee_head_id_fkey" FOREIGN KEY ("school_id", "fee_head_id") REFERENCES "fee_heads"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_school_id_payment_id_fkey" FOREIGN KEY ("school_id", "payment_id") REFERENCES "payments"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_school_id_invoice_id_fkey" FOREIGN KEY ("school_id", "invoice_id") REFERENCES "invoices"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reversals" ADD CONSTRAINT "payment_reversals_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reversals" ADD CONSTRAINT "payment_reversals_school_id_payment_id_fkey" FOREIGN KEY ("school_id", "payment_id") REFERENCES "payments"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_school_id_payment_id_fkey" FOREIGN KEY ("school_id", "payment_id") REFERENCES "payments"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_order_invoices" ADD CONSTRAINT "payment_order_invoices_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_order_invoices" ADD CONSTRAINT "payment_order_invoices_school_id_order_id_fkey" FOREIGN KEY ("school_id", "order_id") REFERENCES "payment_orders"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_order_invoices" ADD CONSTRAINT "payment_order_invoices_school_id_invoice_id_fkey" FOREIGN KEY ("school_id", "invoice_id") REFERENCES "invoices"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gateway_events" ADD CONSTRAINT "gateway_events_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_gateway_settings" ADD CONSTRAINT "payment_gateway_settings_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ===========================================================================
-- Rules Prisma cannot express (ADR-006)
-- ===========================================================================

-- Money is never negative, and an invoice is never paid beyond what it asks.
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_fine_check"
  CHECK ("late_fine_paise" >= 0 AND "late_fine_grace_days" >= 0);
ALTER TABLE "fee_structure_items" ADD CONSTRAINT "fee_structure_items_amount_check"
  CHECK ("amount_paise" > 0);
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_value_check"
  CHECK ("value" > 0 AND ("kind" <> 'percent' OR "value" <= 100));
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_amounts_check"
  CHECK (
    "total_paise" >= 0 AND "concession_paise" >= 0 AND "fine_paise" >= 0
    AND "concession_paise" <= "total_paise"
    AND "paid_paise" >= 0
    AND "paid_paise" <= "total_paise" - "concession_paise" + "fine_paise"
  );
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_amounts_check"
  CHECK ("amount_paise" >= 0 AND "concession_paise" >= 0 AND "concession_paise" <= "amount_paise");
ALTER TABLE "payments" ADD CONSTRAINT "payments_amounts_check"
  CHECK ("amount_paise" > 0 AND "reversed_paise" >= 0 AND "reversed_paise" <= "amount_paise");
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_amounts_check"
  CHECK ("amount_paise" > 0 AND "reversed_paise" >= 0 AND "reversed_paise" <= "amount_paise");
ALTER TABLE "payment_reversals" ADD CONSTRAINT "payment_reversals_amount_check"
  CHECK ("amount_paise" > 0);
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_amount_check"
  CHECK ("amount_paise" > 0);

-- ===========================================================================
-- Tenant isolation (ADR-002): Row-Level Security on every new table.
-- ===========================================================================
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'fee_heads', 'fee_structures', 'fee_instalments', 'fee_structure_items',
    'fee_concessions', 'invoices', 'invoice_lines', 'payments',
    'payment_allocations', 'payment_reversals', 'payment_orders',
    'payment_order_invoices', 'gateway_events', 'payment_gateway_settings'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING ("school_id" = app_current_school_id() OR app_is_platform_admin())
         WITH CHECK ("school_id" = app_current_school_id() OR app_is_platform_admin())',
      t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO school_app', t);
  END LOOP;
END
$$;

-- Money records are never deleted by the API: reversals undo them instead.
REVOKE DELETE ON "payments", "payment_allocations", "payment_reversals", "gateway_events" FROM school_app;
