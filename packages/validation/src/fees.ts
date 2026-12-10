import { z } from 'zod';
import {
  CONCESSION_CATEGORIES,
  CONCESSION_KINDS,
  COUNTER_METHODS,
  REVERSAL_KINDS,
} from '@school/types';
import { dateSchema } from './admissions.js';

const id = z.uuid();
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullish();

/** Integer paise; at most ₹1 crore in one amount. */
export const paiseSchema = z
  .number()
  .int('Amounts are whole paise')
  .min(0)
  .max(1_000_000_000);
const positivePaise = paiseSchema.min(1, 'Enter an amount above zero');

// --- Setup ------------------------------------------------------------------

export const feeHeadSchema = z.object({
  name: z.string().trim().min(1, 'Required').max(60),
  description: optionalText(200),
});
export type FeeHeadInput = z.infer<typeof feeHeadSchema>;

export const updateFeeHeadSchema = feeHeadSchema
  .partial()
  .extend({ active: z.boolean().optional() });

export const feeStructureSchema = z.object({
  name: z.string().trim().min(1, 'Required').max(80),
  academicYearId: id,
  classId: id,
  lateFinePaise: paiseSchema.default(0),
  lateFineGraceDays: z.number().int().min(0).max(365).default(0),
});
export type FeeStructureInput = z.infer<typeof feeStructureSchema>;

export const updateFeeStructureSchema = feeStructureSchema
  .pick({ name: true, lateFinePaise: true, lateFineGraceDays: true })
  .partial();

export const feeInstalmentSchema = z.object({
  name: z.string().trim().min(1, 'Required').max(40),
  dueDate: dateSchema,
});
export type FeeInstalmentInput = z.infer<typeof feeInstalmentSchema>;

export const feeStructureItemSchema = z.object({
  instalmentId: id,
  feeHeadId: id,
  amountPaise: positivePaise,
  newAdmissionsOnly: z.boolean().default(false),
});
export type FeeStructureItemInput = z.infer<typeof feeStructureItemSchema>;

export const updateFeeStructureItemSchema = feeStructureItemSchema
  .pick({ amountPaise: true, newAdmissionsOnly: true })
  .partial();

export const cancelInvoiceSchema = z.object({
  reason: z.string().trim().min(3, 'Say why').max(300),
});

export const applyLateFinesSchema = z.object({
  /** Fine invoices overdue as of this date (defaults to today in India). */
  asOf: dateSchema.optional(),
});

// --- Concessions ------------------------------------------------------------

export const concessionSchema = z
  .object({
    studentId: id,
    academicYearId: id,
    feeHeadId: id.nullish(),
    category: z.enum(CONCESSION_CATEGORIES),
    kind: z.enum(CONCESSION_KINDS),
    value: z.number().int().min(1),
    reason: z.string().trim().min(3, 'Say why').max(300),
  })
  .refine((v) => v.kind !== 'percent' || v.value <= 100, {
    message: 'A percentage is at most 100',
    path: ['value'],
  })
  .refine((v) => v.kind !== 'fixed' || v.value <= 1_000_000_000, {
    message: 'Amount is too large',
    path: ['value'],
  });
export type ConcessionInput = z.infer<typeof concessionSchema>;

export const concessionDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  remarks: optionalText(300),
});

// --- Payments ---------------------------------------------------------------

const instrumentMethods = new Set(['cheque', 'demand_draft']);
const referencedMethods = new Set([
  'cheque',
  'demand_draft',
  'bank_transfer',
  'upi',
  'card',
]);

export const counterPaymentSchema = z
  .object({
    studentId: id,
    amountPaise: positivePaise,
    method: z.enum(COUNTER_METHODS),
    /** Cheque or DD number, UTR, UPI or card reference. */
    reference: optionalText(60),
    bankName: optionalText(80),
    instrumentDate: dateSchema.nullish(),
    receivedOn: dateSchema.optional(),
    remarks: optionalText(300),
    /** Pay these invoices in this order; by default the oldest due first. */
    invoiceIds: z.array(id).max(24).optional(),
  })
  .refine((v) => !referencedMethods.has(v.method) || !!v.reference, {
    message: 'Enter the cheque, DD or transaction number',
    path: ['reference'],
  })
  .refine((v) => !instrumentMethods.has(v.method) || !!v.bankName, {
    message: 'Enter the bank name',
    path: ['bankName'],
  });
export type CounterPaymentInput = z.infer<typeof counterPaymentSchema>;

export const reversalSchema = z
  .object({
    kind: z.enum(REVERSAL_KINDS),
    /** Refunds can be partial; a bounced cheque always reverses the rest. */
    amountPaise: positivePaise.optional(),
    reason: z.string().trim().min(3, 'Say why').max(300),
  })
  .refine((v) => v.kind === 'cheque_bounced' || v.amountPaise !== undefined, {
    message: 'Enter the amount to refund',
    path: ['amountPaise'],
  });
export type ReversalInput = z.infer<typeof reversalSchema>;

// --- Reports and lists ------------------------------------------------------

export const invoiceListQuerySchema = z.object({
  studentId: id.optional(),
  status: z
    .enum(['issued', 'partially_paid', 'paid', 'cancelled', 'open'])
    .optional(),
  classId: id.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

export const duesQuerySchema = z.object({
  classId: id.optional(),
  sectionId: id.optional(),
  overdueOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  asOf: dateSchema.optional(),
});

export const collectionsQuerySchema = z
  .object({ from: dateSchema, to: dateSchema })
  .refine((v) => v.from <= v.to, {
    message: 'The range must end after it starts',
    path: ['to'],
  })
  .refine((v) => (Date.parse(v.to) - Date.parse(v.from)) / 86_400_000 <= 366, {
    message: 'Pick at most a year',
    path: ['to'],
  });

// --- Online payments --------------------------------------------------------

export const gatewaySettingsSchema = z.discriminatedUnion('provider', [
  z.object({
    provider: z.literal('razorpay'),
    enabled: z.boolean(),
    keyId: z
      .string()
      .trim()
      .regex(
        /^rzp_(test|live)_[A-Za-z0-9]{6,32}$/,
        'Paste the Razorpay key id',
      ),
    /** Leave out to keep the saved secrets. */
    keySecret: z.string().trim().min(8).max(200).optional(),
    webhookSecret: z.string().trim().min(8).max(200).optional(),
  }),
  z.object({ provider: z.literal('test'), enabled: z.boolean() }),
]);
export type GatewaySettingsInput = z.infer<typeof gatewaySettingsSchema>;

export const createOrderSchema = z.object({
  studentId: id,
  invoiceIds: z.array(id).min(1).max(24),
});

export const checkoutCallbackSchema = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/),
});
