import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { CheckoutOrderDto, GatewayProvider } from '@school/types';
import { AuditService } from '../audit/audit.service.js';
import { todayInIndia } from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { PrismaService } from '../database/prisma.service.js';
import type { ScopedClient, TenantTransaction } from '../database/tenancy.js';
import { FeesService } from './fees.service.js';
import {
  GatewayError,
  PAYMENT_GATEWAYS,
  type CapturedPayment,
  type GatewayCredentials,
  type PaymentGateways,
} from './gateway/payment-gateway.js';
import { SecretBox } from './gateway/secrets.js';
import { balancePaise } from './pricing.js';
import { studentName } from './mappers.js';

export const SECRET_BOX = Symbol('SECRET_BOX');

export interface SchoolGateway {
  provider: GatewayProvider;
  enabled: boolean;
  creds: GatewayCredentials;
}

/**
 * Online fee payments (ADR-006): orders through the school's own gateway
 * account, and settlement that happens once, whichever of the webhook and
 * the checkout callback arrives first.
 */
@Injectable()
export class OnlinePaymentsService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FeesService) private readonly fees: FeesService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAYS) private readonly gateways: PaymentGateways,
    @Inject(SECRET_BOX) private readonly box: SecretBox,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  get testGatewayAllowed(): boolean {
    return this.config.NODE_ENV !== 'production';
  }

  /** The school's gateway with its secrets opened, or null when not set up. */
  async schoolGateway(db: ScopedClient): Promise<SchoolGateway | null> {
    const row = await db.paymentGatewaySetting.findFirst();
    if (!row) return null;
    if (row.provider === 'test' && !this.testGatewayAllowed) return null;
    return {
      provider: row.provider,
      enabled: row.enabled,
      creds: {
        keyId: row.keyId,
        keySecret: row.keySecretEncrypted
          ? this.box.open(row.keySecretEncrypted)
          : null,
        webhookSecret: row.webhookSecretEncrypted
          ? this.box.open(row.webhookSecretEncrypted)
          : null,
      },
    };
  }

  verifyRazorpayWebhook(
    creds: GatewayCredentials,
    raw: Buffer,
    signature: string,
  ): boolean {
    return this.gateways.razorpay.verifyWebhookSignature(creds, raw, signature);
  }

  seal(secret: string): string {
    return this.box.seal(secret);
  }

  /**
   * Students the signed-in parent may see: those with a guardian whose
   * mobile number is the parent's sign-in number.
   */
  async childrenOf(ctx: SchoolContext): Promise<string[]> {
    const user = await ctx.db.user.findUnique({
      where: { id: ctx.userId },
      select: { phoneNumber: true },
    });
    if (!user?.phoneNumber) return [];
    const links = await ctx.db.studentGuardian.findMany({
      where: { guardian: { phoneNumber: user.phoneNumber } },
      select: { studentId: true },
    });
    return [...new Set(links.map((l) => l.studentId))];
  }

  async createOrder(
    ctx: SchoolContext,
    request: AppRequest,
    input: { studentId: string; invoiceIds: string[] },
  ): Promise<CheckoutOrderDto> {
    const children = await this.childrenOf(ctx);
    if (!children.includes(input.studentId)) {
      throw new ForbiddenException('You can only pay for your own children');
    }
    const gateway = await this.schoolGateway(ctx.db);
    if (!gateway?.enabled) {
      throw new ServiceUnavailableException(
        'Online payment is not switched on at this school; please pay at the school office',
      );
    }
    const unique = [...new Set(input.invoiceIds)];
    const invoices = await ctx.db.invoice.findMany({
      where: {
        id: { in: unique },
        studentId: input.studentId,
        status: { in: ['issued', 'partially_paid'] },
      },
      include: { instalment: { select: { name: true } } },
      orderBy: [{ dueDate: 'asc' }, { invoiceNumber: 'asc' }],
    });
    if (invoices.length !== unique.length) {
      throw new BadRequestException(
        'Some of these invoices are already paid; reload',
      );
    }
    const amounts = invoices.map((i) => ({
      id: i.id,
      balance: balancePaise(i),
    }));
    const amountPaise = amounts.reduce((s, a) => s + a.balance, 0);
    if (amountPaise <= 0)
      throw new BadRequestException('Nothing is due on these invoices');
    const student = await ctx.db.student.findFirstOrThrow({
      where: { id: input.studentId },
      select: { firstName: true, lastName: true, admissionNumber: true },
    });

    const orderId = randomUUID();
    let gatewayOrderId: string;
    try {
      ({ gatewayOrderId } = await this.gateways[gateway.provider].createOrder(
        gateway.creds,
        {
          amountPaise,
          receipt: orderId,
          notes: {
            school: ctx.school.slug,
            admission_number: student.admissionNumber,
            order: orderId,
          },
        },
      ));
    } catch (e) {
      if (e instanceof GatewayError)
        throw new ServiceUnavailableException(e.message);
      throw e;
    }
    await ctx.transaction(async (tx) => {
      const schoolId = ctx.school.id;
      await tx.paymentOrder.create({
        data: {
          id: orderId,
          schoolId,
          studentId: input.studentId,
          provider: gateway.provider,
          gatewayOrderId,
          amountPaise,
          createdById: ctx.userId,
        },
      });
      await tx.paymentOrderInvoice.createMany({
        data: amounts.map((a, n) => ({
          schoolId,
          orderId,
          invoiceId: a.id,
          amountPaise: a.balance,
          sortOrder: n,
        })),
      });
      await this.audit.recordInTransaction(
        tx,
        request,
        {
          action: 'fees.order.created',
          entityType: 'payment_order',
          entityId: orderId,
          after: {
            studentId: input.studentId,
            amountPaise,
            invoiceIds: unique,
            gatewayOrderId,
          },
        },
        schoolId,
      );
    });
    return {
      orderId,
      provider: gateway.provider,
      gatewayOrderId,
      amountPaise,
      currency: 'INR',
      keyId: gateway.provider === 'razorpay' ? gateway.creds.keyId : null,
      schoolName: ctx.school.name,
      description: `Fees for ${studentName(student)} (${invoices.map((i) => i.instalment.name).join(', ')})`,
    };
  }

  /** An order the signed-in parent created, for one of their children. */
  async parentOrder(ctx: SchoolContext, orderId: string) {
    const order = await ctx.db.paymentOrder.findFirst({
      where: { id: orderId },
    });
    if (!order) throw new NotFoundException('No such payment');
    const children = await this.childrenOf(ctx);
    if (!children.includes(order.studentId))
      throw new NotFoundException('No such payment');
    return order;
  }

  /**
   * After Checkout: the signature proves Razorpay sent the browser these
   * ids, and we still ask Razorpay ourselves before counting the money.
   */
  async confirmCheckout(
    ctx: SchoolContext,
    request: AppRequest,
    orderId: string,
    callback: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    },
  ): Promise<{ status: 'paid' | 'pending'; paymentId: string | null }> {
    const order = await this.parentOrder(ctx, orderId);
    if (order.status === 'paid')
      return { status: 'paid', paymentId: order.paymentId };
    if (
      order.provider !== 'razorpay' ||
      order.gatewayOrderId !== callback.razorpay_order_id
    ) {
      throw new BadRequestException('This payment does not match the order');
    }
    const gateway = await this.schoolGateway(ctx.db);
    if (!gateway || gateway.provider !== 'razorpay') {
      throw new ServiceUnavailableException(
        'Online payment is not set up at this school',
      );
    }
    const razorpay = this.gateways.razorpay;
    if (
      !razorpay.verifyCheckoutSignature(
        gateway.creds,
        callback.razorpay_order_id,
        callback.razorpay_payment_id,
        callback.razorpay_signature,
      )
    ) {
      throw new BadRequestException('The payment signature does not match');
    }
    let captured: CapturedPayment | null;
    try {
      captured = await razorpay.findCapturedPayment(
        gateway.creds,
        order.gatewayOrderId,
      );
    } catch (e) {
      if (e instanceof GatewayError)
        return { status: 'pending', paymentId: null };
      throw e;
    }
    if (!captured) return { status: 'pending', paymentId: null };
    const paymentId = await this.settleOrder(
      ctx.school.id,
      order.id,
      captured,
      request,
    );
    return { status: 'paid', paymentId };
  }

  /** The built-in test gateway: "pays" an order. Refused in production. */
  async completeTestOrder(
    ctx: SchoolContext,
    request: AppRequest,
    orderId: string,
  ): Promise<{ status: 'paid'; paymentId: string | null }> {
    if (!this.testGatewayAllowed) throw new NotFoundException();
    const order = await this.parentOrder(ctx, orderId);
    if (order.provider !== 'test')
      throw new BadRequestException('Not a test payment');
    const paymentId = await this.settleOrder(
      ctx.school.id,
      order.id,
      {
        gatewayPaymentId: `test_pay_${randomUUID()}`,
        amountPaise: order.amountPaise,
        method: 'test',
      },
      request,
    );
    return { status: 'paid', paymentId };
  }

  /**
   * Turns a paid order into a payment with a receipt, exactly once. The
   * order row is claimed (created -> paid) inside the transaction, so a
   * webhook and a callback arriving together settle it only once. With an
   * event id, the event is recorded in the same transaction.
   */
  async settleOrder(
    schoolId: string,
    orderId: string,
    captured: CapturedPayment,
    request: AppRequest | null,
    event?: { provider: GatewayProvider; eventId: string; eventType: string },
  ): Promise<string | null> {
    return this.prisma.inTenantTransaction({ schoolId }, async (tx) => {
      if (event) {
        const fresh = await this.recordEvent(tx, schoolId, event);
        if (!fresh) {
          const done = await tx.paymentOrder.findFirst({
            where: { id: orderId, schoolId },
          });
          return done?.paymentId ?? null;
        }
      }
      const claimed = await tx.paymentOrder.updateMany({
        where: { id: orderId, schoolId, status: { in: ['created', 'failed'] } },
        data: { status: 'paid' },
      });
      const order = await tx.paymentOrder.findFirstOrThrow({
        where: { id: orderId, schoolId },
        include: { invoices: { orderBy: { sortOrder: 'asc' } } },
      });
      if (claimed.count === 0) return order.paymentId;

      const paymentId = await this.fees.recordPayment(tx, schoolId, request, {
        studentId: order.studentId,
        amountPaise: captured.amountPaise,
        method: 'online',
        reference: captured.gatewayPaymentId,
        gatewayPaymentId: captured.gatewayPaymentId,
        receivedOn: todayInIndia(),
        remarks: [
          `${order.provider === 'test' ? 'Test gateway' : 'Razorpay'} order ${order.gatewayOrderId}`,
          captured.method ? `paid by ${captured.method}` : null,
        ]
          .filter(Boolean)
          .join(', '),
        collectedById: null,
        invoiceIds: order.invoices.map((i) => i.invoiceId),
        allowUnallocated: true,
      });
      await tx.paymentOrder.update({
        where: { id: orderId },
        data: { paymentId },
      });
      return paymentId;
    });
  }

  /** False when this event was processed before. */
  async recordEvent(
    tx: TenantTransaction,
    schoolId: string,
    event: { provider: GatewayProvider; eventId: string; eventType: string },
  ): Promise<boolean> {
    const inserted = await tx.gatewayEvent.createMany({
      data: [
        {
          schoolId,
          provider: event.provider,
          eventId: event.eventId,
          eventType: event.eventType,
        },
      ],
      skipDuplicates: true,
    });
    return inserted.count === 1;
  }
}
