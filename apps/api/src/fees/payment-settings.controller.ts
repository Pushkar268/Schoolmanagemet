import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Put,
  Req,
} from '@nestjs/common';
import type { GatewaySettingsDto } from '@school/types';
import { gatewaySettingsSchema } from '@school/validation';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { parseInput } from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { OnlinePaymentsService } from './online-payments.service.js';

/**
 * The school connects its own Razorpay account (ADR-006). Secrets go in and
 * are never sent back out.
 */
@Controller('school/fees/settings')
export class PaymentSettingsController {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(OnlinePaymentsService)
    private readonly online: OnlinePaymentsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get('gateway')
  @SchoolRoute('school.settings.manage', 'fees', 'school')
  async get(@CurrentSchool() ctx: SchoolContext): Promise<GatewaySettingsDto> {
    const row = await ctx.db.paymentGatewaySetting.findFirst();
    return {
      provider: row?.provider ?? null,
      enabled: row?.enabled ?? false,
      keyId: row?.keyId ?? null,
      testMode:
        row?.provider === 'test' || !!row?.keyId?.startsWith('rzp_test_'),
      hasSecrets: !!row?.keySecretEncrypted && !!row?.webhookSecretEncrypted,
      webhookUrl: `${this.config.BETTER_AUTH_URL.replace(/\/$/, '')}/api/webhooks/razorpay/${ctx.school.slug}`,
      testGatewayAllowed: this.online.testGatewayAllowed,
    };
  }

  @Put('gateway')
  @SchoolRoute('school.settings.manage', 'fees', 'school')
  async put(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<GatewaySettingsDto> {
    const input = parseInput(gatewaySettingsSchema, body);
    const before = await ctx.db.paymentGatewaySetting.findFirst();
    let data;
    if (input.provider === 'test') {
      if (!this.online.testGatewayAllowed) {
        throw new BadRequestException('The test gateway is not available here');
      }
      data = {
        provider: 'test' as const,
        enabled: input.enabled,
        keyId: null,
        keySecretEncrypted: null,
        webhookSecretEncrypted: null,
      };
    } else {
      const sameAccount =
        before?.provider === 'razorpay' && before.keyId === input.keyId;
      const keySecret = input.keySecret
        ? this.online.seal(input.keySecret)
        : sameAccount
          ? before.keySecretEncrypted
          : null;
      const webhookSecret = input.webhookSecret
        ? this.online.seal(input.webhookSecret)
        : sameAccount
          ? before.webhookSecretEncrypted
          : null;
      if (input.enabled && (!keySecret || !webhookSecret)) {
        throw new BadRequestException(
          'Enter the key secret and the webhook secret to switch online payment on',
        );
      }
      data = {
        provider: 'razorpay' as const,
        enabled: input.enabled,
        keyId: input.keyId,
        keySecretEncrypted: keySecret,
        webhookSecretEncrypted: webhookSecret,
      };
    }
    await ctx.db.paymentGatewaySetting.upsert({
      where: { schoolId: ctx.school.id },
      create: { schoolId: ctx.school.id, updatedById: ctx.userId, ...data },
      update: { updatedById: ctx.userId, ...data },
    });
    await this.audit.record(ctx.db, request, {
      action: 'fees.gateway.updated',
      entityType: 'payment_gateway_settings',
      entityId: ctx.school.id,
      before: before
        ? {
            provider: before.provider,
            enabled: before.enabled,
            keyId: before.keyId,
          }
        : undefined,
      // Never the secrets: only whether they changed.
      after: {
        provider: data.provider,
        enabled: data.enabled,
        keyId: data.keyId,
        keySecretChanged: input.provider === 'razorpay' && !!input.keySecret,
        webhookSecretChanged:
          input.provider === 'razorpay' && !!input.webhookSecret,
      },
    });
    return this.get(ctx);
  }
}
