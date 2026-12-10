# fees-and-payments (DBA)

- Migration `20261210143141_fees_and_payments`: 14 tables (fee_heads, fee_structures, fee_structure_items, fee_instalments, fee_instalment_items, invoices, invoice_lines, concessions, payments, payment_allocations, payment_reversals, school_counters, payment_gateway_settings, payment_orders, gateway_events), all with `school_id`, an index starting with `school_id`, ENABLE + FORCE RLS and `tenant_isolation`.
- Money columns are `integer` paise with `CHECK (>= 0)`; invoices check `paid_paise <= total - concession + fine`.
- Unique keys: invoice per (school, student, instalment); invoice and receipt numbers per school; gateway event id per school; order id per school.
- `REVOKE DELETE` on payments, payment_allocations, payment_reversals, gateway_events from `school_app`: money rows are append-only.
- Over-collection is prevented by a conditional `UPDATE invoices SET paid_paise = paid_paise + $d WHERE paid_paise + $d <= payable`.
- Numbering via `school_counters` row lock (`UPDATE ... RETURNING`), one sequence per key (invoice per academic year, receipt per financial year).
- Migration is additive; rollback is dropping the new tables (no existing table altered beyond nothing).
