import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Controller,
  HttpCode,
  Inject,
  Logger,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { Public } from '../common/decorators.js';
import type { AppRequest } from '../common/request-context.js';
import { PrismaService } from '../database/prisma.service.js';
import { schoolSlugSchema } from '@school/validation';
import { OnlinePaymentsService } from './online-payments.service.js';

interface RazorpayEvent {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        status?: string;
        method?: string;
      };
    };
    order?: { entity?: { id?: string } };
  };
}

/**
 * Razorpay calls this for each school's own account (ADR-006). Nothing is
 * trusted before the signature over the raw body checks out with that
 * school's webhook secret. Repeats of an event are answered 200 and ignored.
 */
@Controller('webhooks/razorpay')
export class RazorpayWebhookController {
  private readonly log = new Logger('RazorpayWebhook');

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(OnlinePaymentsService)
    private readonly online: OnlinePaymentsService,
  ) {}

  @Post(':slug')
  @Public()
  @HttpCode(200)
  async receive(
    @Param('slug') rawSlug: string,
    @Req() request: AppRequest,
  ): Promise<{ ok: true; settled?: boolean }> {
    const raw: unknown = request.body;
    const signature = request.headers['x-razorpay-signature'];
    const slug = schoolSlugSchema.safeParse(rawSlug);
    if (
      !Buffer.isBuffer(raw) ||
      typeof signature !== 'string' ||
      !slug.success
    ) {
      throw new BadRequestException('Bad webhook');
    }
    // schools is a platform table; everything after this is tenant-scoped.
    const school = await this.prisma.school.findUnique({
      where: { slug: slug.data },
      select: { id: true, status: true },
    });
    // The same answer for an unknown school and a bad signature.
    if (!school) throw new BadRequestException('Bad webhook');
    const db = this.prisma.forTenant({ schoolId: school.id });
    const gateway = await this.online.schoolGateway(db);
    if (
      gateway?.provider !== 'razorpay' ||
      !this.online.verifyRazorpayWebhook(gateway.creds, raw, signature)
    ) {
      this.log.warn(`Refused a webhook with a bad signature for ${slug.data}`);
      throw new BadRequestException('Bad webhook');
    }

    let event: RazorpayEvent;
    try {
      event = JSON.parse(raw.toString('utf8')) as RazorpayEvent;
    } catch {
      throw new BadRequestException('Bad webhook');
    }
    const headerId = request.headers['x-razorpay-event-id'];
    const eventId =
      typeof headerId === 'string' && headerId
        ? headerId
        : createHash('sha256').update(raw).digest('hex');
    const type = event.event ?? 'unknown';
    const payment = event.payload?.payment?.entity;
    const gatewayOrderId =
      event.payload?.order?.entity?.id ?? payment?.order_id;

    if (
      (type === 'order.paid' || type === 'payment.captured') &&
      payment?.id &&
      payment.status === 'captured' &&
      typeof payment.amount === 'number' &&
      gatewayOrderId
    ) {
      const order = await db.paymentOrder.findFirst({
        where: { provider: 'razorpay', gatewayOrderId },
        select: { id: true },
      });
      if (!order) {
        this.log.warn(`Webhook for an order we do not know (${slug.data})`);
        return { ok: true, settled: false };
      }
      await this.online.settleOrder(
        school.id,
        order.id,
        {
          gatewayPaymentId: payment.id,
          amountPaise: payment.amount,
          method: payment.method ?? null,
        },
        null,
        { provider: 'razorpay', eventId, eventType: type },
      );
      return { ok: true, settled: true };
    }
    // Other events (payment.failed and so on) are noted so repeats are cheap.
    await this.prisma.inTenantTransaction({ schoolId: school.id }, (tx) =>
      this.online.recordEvent(tx, school.id, {
        provider: 'razorpay',
        eventId,
        eventType: type,
      }),
    );
    return { ok: true };
  }
}
