/**
 * Fees and payments (ADR-006): the values both apps and the API agree on,
 * and the shapes the API returns. Every amount is in integer paise.
 */

export const INVOICE_STATUSES = [
  'issued',
  'partially_paid',
  'paid',
  'cancelled',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  issued: 'Due',
  partially_paid: 'Part paid',
  paid: 'Paid',
  cancelled: 'Cancelled',
};

export const CONCESSION_CATEGORIES = [
  'sibling',
  'staff_ward',
  'merit',
  'need_based',
  'other',
] as const;
export type ConcessionCategory = (typeof CONCESSION_CATEGORIES)[number];

export const CONCESSION_CATEGORY_LABELS: Record<ConcessionCategory, string> = {
  sibling: 'Sibling',
  staff_ward: 'Staff ward',
  merit: 'Merit scholarship',
  need_based: 'Need-based',
  other: 'Other',
};

export const CONCESSION_KINDS = ['percent', 'fixed'] as const;
export type ConcessionKind = (typeof CONCESSION_KINDS)[number];

export const CONCESSION_STATUSES = [
  'requested',
  'approved',
  'rejected',
] as const;
export type ConcessionStatus = (typeof CONCESSION_STATUSES)[number];

/** How money arrived. `online` is only set by the payment gateway. */
export const PAYMENT_METHODS = [
  'cash',
  'cheque',
  'demand_draft',
  'bank_transfer',
  'upi',
  'card',
  'online',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Methods a person can record at the counter. */
export const COUNTER_METHODS = [
  'cash',
  'cheque',
  'demand_draft',
  'bank_transfer',
  'upi',
  'card',
] as const satisfies readonly PaymentMethod[];
export type CounterMethod = (typeof COUNTER_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  cheque: 'Cheque',
  demand_draft: 'Demand draft',
  bank_transfer: 'Bank transfer (NEFT/IMPS)',
  upi: 'UPI at the counter',
  card: 'Card at the counter',
  online: 'Online (Razorpay)',
};

export const REVERSAL_KINDS = ['refund', 'cheque_bounced'] as const;
export type ReversalKind = (typeof REVERSAL_KINDS)[number];

export const GATEWAY_PROVIDERS = ['razorpay', 'test'] as const;
export type GatewayProvider = (typeof GATEWAY_PROVIDERS)[number];

export const ORDER_STATUSES = ['created', 'paid', 'failed'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

// --- Money ------------------------------------------------------------------

/** 123456 paise -> "₹1,234.56" in the Indian grouping (₹12,34,567.00). */
export function formatPaise(paise: number): string {
  const negative = paise < 0;
  const abs = Math.abs(Math.trunc(paise));
  const rupees = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, '0');
  const digits = String(rupees);
  const last3 = digits.slice(-3);
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const grouped = head ? `${head},${last3}` : last3;
  return `${negative ? '-' : ''}₹${grouped}.${rest}`;
}

/** "1234.5" -> 123450. Null when the text is not an amount with at most 2 decimals. */
export function rupeesToPaise(text: string): number | null {
  const t = text.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [whole, frac = ''] = t.split('.');
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(paise) ? paise : null;
}

// --- Responses --------------------------------------------------------------

export interface FeeHeadDto {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
}

export interface FeeStructureItemDto {
  id: string;
  instalmentId: string;
  feeHeadId: string;
  feeHeadName: string;
  amountPaise: number;
  newAdmissionsOnly: boolean;
}

export interface FeeInstalmentDto {
  id: string;
  name: string;
  dueDate: string;
}

export interface FeeStructureDto {
  id: string;
  name: string;
  academicYearId: string;
  academicYearName: string;
  classId: string;
  className: string;
  lateFinePaise: number;
  lateFineGraceDays: number;
  instalments: FeeInstalmentDto[];
  items: FeeStructureItemDto[];
  /** Total per student for the year, without new-admission-only items. */
  annualPaise: number;
  invoiceCount: number;
}

export interface InvoiceLineDto {
  id: string;
  description: string;
  kind: 'fee' | 'fine';
  amountPaise: number;
  concessionPaise: number;
}

export interface InvoiceDto {
  id: string;
  invoiceNumber: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  instalmentName: string;
  dueDate: string;
  status: InvoiceStatus;
  totalPaise: number;
  concessionPaise: number;
  finePaise: number;
  paidPaise: number;
  balancePaise: number;
  overdue: boolean;
  lines: InvoiceLineDto[];
}

export interface ConcessionDto {
  id: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  academicYearName: string;
  feeHeadId: string | null;
  feeHeadName: string | null;
  category: ConcessionCategory;
  kind: ConcessionKind;
  /** Percent (1-100) for `percent`, paise per instalment for `fixed`. */
  value: number;
  reason: string;
  status: ConcessionStatus;
  requestedByName: string | null;
  decidedByName: string | null;
  decisionRemarks: string | null;
  createdAt: string;
}

export interface PaymentAllocationDto {
  invoiceId: string;
  invoiceNumber: string;
  instalmentName: string;
  amountPaise: number;
}

export interface ReversalDto {
  id: string;
  kind: ReversalKind;
  amountPaise: number;
  reason: string;
  createdAt: string;
  byName: string | null;
}

export interface PaymentDto {
  id: string;
  receiptNumber: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  currentClass: string | null;
  amountPaise: number;
  reversedPaise: number;
  /** Received online beyond what the invoices asked: refund it or keep it. */
  unallocatedPaise: number;
  method: PaymentMethod;
  reference: string | null;
  bankName: string | null;
  instrumentDate: string | null;
  receivedOn: string;
  remarks: string | null;
  collectedByName: string | null;
  allocations: PaymentAllocationDto[];
  reversals: ReversalDto[];
  createdAt: string;
}

/** A student's fee account: what is owed, what was paid. */
export interface StudentLedgerDto {
  student: {
    id: string;
    name: string;
    admissionNumber: string;
    currentClass: string | null;
    guardians: { name: string; phoneNumber: string }[];
  };
  invoices: InvoiceDto[];
  payments: PaymentDto[];
  concessions: ConcessionDto[];
  totals: {
    payablePaise: number;
    paidPaise: number;
    balancePaise: number;
    overduePaise: number;
  };
}

export interface FeesSummaryDto {
  collectedTodayPaise: number;
  collectedThisMonthPaise: number;
  outstandingPaise: number;
  overduePaise: number;
  overdueStudents: number;
  concessionsWaiting: number;
}

export interface DuesRowDto {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  currentClass: string | null;
  guardianPhone: string | null;
  payablePaise: number;
  paidPaise: number;
  balancePaise: number;
  overduePaise: number;
  oldestDueDate: string | null;
}

export interface DuesByClassDto {
  className: string;
  sectionName: string;
  students: number;
  payablePaise: number;
  paidPaise: number;
  balancePaise: number;
  overduePaise: number;
}

export interface DuesReportDto {
  byClass: DuesByClassDto[];
  students: DuesRowDto[];
  totals: {
    payablePaise: number;
    paidPaise: number;
    balancePaise: number;
    overduePaise: number;
  };
}

export interface CollectionsReportDto {
  from: string;
  to: string;
  payments: PaymentDto[];
  byMethod: { method: PaymentMethod; count: number; amountPaise: number }[];
  byCollector: { name: string; count: number; amountPaise: number }[];
  reversals: (ReversalDto & { receiptNumber: string; studentName: string })[];
  totals: { receivedPaise: number; reversedPaise: number; netPaise: number };
}

export interface GatewaySettingsDto {
  provider: GatewayProvider | null;
  enabled: boolean;
  /** Razorpay key id (it is public; the secrets are never returned). */
  keyId: string | null;
  testMode: boolean;
  hasSecrets: boolean;
  webhookUrl: string;
  /** The built-in test gateway is available here (never in production). */
  testGatewayAllowed: boolean;
}

/** GET /api/school/my-fees: a parent's children and what each owes. */
export interface MyFeesDto {
  children: {
    studentId: string;
    name: string;
    admissionNumber: string;
    currentClass: string | null;
    invoices: InvoiceDto[];
    payments: PaymentDto[];
    balancePaise: number;
  }[];
  onlinePayments: { enabled: boolean; provider: GatewayProvider | null };
}

/** POST /api/school/my-fees/orders: what the browser needs to open checkout. */
export interface CheckoutOrderDto {
  orderId: string;
  provider: GatewayProvider;
  gatewayOrderId: string;
  amountPaise: number;
  currency: 'INR';
  /** Razorpay public key id, for Checkout. */
  keyId: string | null;
  schoolName: string;
  description: string;
}
