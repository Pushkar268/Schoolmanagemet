import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { FeesSetupController } from './fees-setup.controller.js';
import { FeesController } from './fees.controller.js';
import { FeesService } from './fees.service.js';
import {
  PAYMENT_GATEWAYS,
  type PaymentGateways,
} from './gateway/payment-gateway.js';
import { RazorpayGateway } from './gateway/razorpay.gateway.js';
import { SecretBox } from './gateway/secrets.js';
import { TestGateway } from './gateway/test.gateway.js';
import { MyFeesController } from './my-fees.controller.js';
import {
  OnlinePaymentsService,
  SECRET_BOX,
} from './online-payments.service.js';
import { PaymentSettingsController } from './payment-settings.controller.js';
import { RazorpayWebhookController } from './razorpay-webhook.controller.js';

/** The HTTP client the Razorpay driver uses; tests replace it. */
export const RAZORPAY_HTTP = Symbol('RAZORPAY_HTTP');

@Module({
  controllers: [
    FeesSetupController,
    FeesController,
    PaymentSettingsController,
    MyFeesController,
    RazorpayWebhookController,
  ],
  providers: [
    FeesService,
    OnlinePaymentsService,
    { provide: RAZORPAY_HTTP, useValue: fetch },
    {
      provide: SECRET_BOX,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => SecretBox.fromConfig(config),
    },
    {
      provide: PAYMENT_GATEWAYS,
      inject: [APP_CONFIG, RAZORPAY_HTTP],
      useFactory: (config: AppConfig, http: typeof fetch): PaymentGateways => ({
        razorpay: new RazorpayGateway(config.RAZORPAY_API_URL, http),
        test: new TestGateway(),
      }),
    },
  ],
  exports: [FeesService],
})
export class FeesModule {}
