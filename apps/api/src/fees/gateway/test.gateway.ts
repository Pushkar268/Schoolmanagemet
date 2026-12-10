import { randomUUID } from 'node:crypto';
import type {
  CapturedPayment,
  CreatedOrder,
  PaymentGateway,
} from './payment-gateway.js';

/**
 * A stand-in gateway for development and demos without Razorpay keys. Its
 * orders are only ever paid through the "complete test payment" route,
 * which the API refuses in production. It never verifies a signature.
 */
export class TestGateway implements PaymentGateway {
  readonly provider = 'test' as const;

  createOrder(): Promise<CreatedOrder> {
    return Promise.resolve({ gatewayOrderId: `test_order_${randomUUID()}` });
  }

  findCapturedPayment(): Promise<CapturedPayment | null> {
    return Promise.resolve(null);
  }

  verifyCheckoutSignature(): boolean {
    return false;
  }

  verifyWebhookSignature(): boolean {
    return false;
  }
}
