import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { CheckoutOrderDto, MyFeesDto } from '@school/types';
import { checkoutCallbackSchema, createOrderSchema } from '@school/validation';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { parseId, parseInput, todayInIndia } from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import {
  CURRENT_ENROLMENT,
  INVOICE_INCLUDE,
  PAYMENT_INCLUDE,
  currentClass,
  studentName,
  toInvoiceDto,
  toPaymentDto,
} from './mappers.js';
import { OnlinePaymentsService } from './online-payments.service.js';

/**
 * A parent's view of their children's fees, and paying online. A child is
 * theirs when one of the child's guardians has the parent's mobile number.
 */
@Controller('school/my-fees')
export class MyFeesController {
  constructor(
    @Inject(OnlinePaymentsService)
    private readonly online: OnlinePaymentsService,
  ) {}

  @Get()
  @SchoolRoute('fees.pay', 'fees')
  async mine(@CurrentSchool() ctx: SchoolContext): Promise<MyFeesDto> {
    const ids = await this.online.childrenOf(ctx);
    const [students, gateway] = await Promise.all([
      ctx.db.student.findMany({
        where: { id: { in: ids }, status: 'active' },
        include: {
          enrolments: CURRENT_ENROLMENT,
          invoices: {
            where: { status: { not: 'cancelled' } },
            include: INVOICE_INCLUDE,
            orderBy: [{ dueDate: 'asc' }, { invoiceNumber: 'asc' }],
          },
          payments: {
            include: PAYMENT_INCLUDE,
            orderBy: { createdAt: 'desc' },
            take: 50,
          },
        },
        orderBy: { firstName: 'asc' },
      }),
      this.online.schoolGateway(ctx.db),
    ]);
    const today = todayInIndia();
    // Parents see receipts, not which staff member took the money.
    const noNames = new Map<string, string>();
    return {
      children: students.map((s) => {
        const invoices = s.invoices.map((i) => toInvoiceDto(i, today));
        return {
          studentId: s.id,
          name: studentName(s),
          admissionNumber: s.admissionNumber,
          currentClass: currentClass(s.enrolments),
          invoices,
          payments: s.payments.map((p) => toPaymentDto(p, noNames)),
          balancePaise: invoices.reduce((sum, i) => sum + i.balancePaise, 0),
        };
      }),
      onlinePayments: {
        enabled: !!gateway?.enabled,
        provider: gateway?.enabled ? gateway.provider : null,
      },
    };
  }

  @Post('orders')
  @SchoolRoute('fees.pay', 'fees')
  async createOrder(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<CheckoutOrderDto> {
    const input = parseInput(createOrderSchema, body);
    return this.online.createOrder(ctx, request, input);
  }

  /** After Razorpay Checkout succeeds in the browser. */
  @Post('orders/:id/confirm')
  @SchoolRoute('fees.pay', 'fees')
  async confirm(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ) {
    const input = parseInput(checkoutCallbackSchema, body);
    return this.online.confirmCheckout(ctx, request, parseId(rawId), input);
  }

  /** The test gateway's "Pay" button. Not available in production. */
  @Post('orders/:id/test-complete')
  @SchoolRoute('fees.pay', 'fees')
  async testComplete(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
  ) {
    return this.online.completeTestOrder(ctx, request, parseId(rawId));
  }
}
