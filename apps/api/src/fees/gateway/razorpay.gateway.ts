import { createHmac, timingSafeEqual } from 'node:crypto';
import type {
  CapturedPayment,
  CreatedOrder,
  GatewayCredentials,
  PaymentGateway,
} from './payment-gateway.js';
import { GatewayError } from './payment-gateway.js';

export function hmacSha256Hex(secret: string, data: string | Buffer): string {
  return createHmac('sha256', secret).update(data).digest('hex');
}

/** Compares two hex signatures in constant time. */
export function sameSignature(expected: string, given: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(given, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

type Fetch = typeof fetch;

/**
 * Razorpay Orders API with the school's own keys. The browser opens
 * Checkout for the order; the payment counts once the signed webhook
 * arrives or the signed callback is confirmed by fetching the order here.
 */
export class RazorpayGateway implements PaymentGateway {
  readonly provider = 'razorpay' as const;

  constructor(
    private readonly baseUrl: string,
    private readonly http: Fetch = fetch,
  ) {}

  async createOrder(
    creds: GatewayCredentials,
    order: {
      amountPaise: number;
      receipt: string;
      notes: Record<string, string>;
    },
  ): Promise<CreatedOrder> {
    const body = await this.call<{ id: string }>(creds, 'POST', '/orders', {
      amount: order.amountPaise,
      currency: 'INR',
      receipt: order.receipt.slice(0, 40),
      notes: order.notes,
    });
    if (!body.id) throw new GatewayError('Razorpay did not return an order id');
    return { gatewayOrderId: body.id };
  }

  async findCapturedPayment(
    creds: GatewayCredentials,
    gatewayOrderId: string,
  ): Promise<CapturedPayment | null> {
    const body = await this.call<{
      items?: { id: string; status: string; amount: number; method?: string }[];
    }>(creds, 'GET', `/orders/${encodeURIComponent(gatewayOrderId)}/payments`);
    const captured = body.items?.find((p) => p.status === 'captured');
    return captured
      ? {
          gatewayPaymentId: captured.id,
          amountPaise: captured.amount,
          method: captured.method ?? null,
        }
      : null;
  }

  verifyCheckoutSignature(
    creds: GatewayCredentials,
    gatewayOrderId: string,
    gatewayPaymentId: string,
    signature: string,
  ): boolean {
    if (!creds.keySecret) return false;
    return sameSignature(
      hmacSha256Hex(creds.keySecret, `${gatewayOrderId}|${gatewayPaymentId}`),
      signature,
    );
  }

  verifyWebhookSignature(
    creds: GatewayCredentials,
    rawBody: Buffer,
    signature: string,
  ): boolean {
    if (!creds.webhookSecret) return false;
    return sameSignature(
      hmacSha256Hex(creds.webhookSecret, rawBody),
      signature,
    );
  }

  private async call<T>(
    creds: GatewayCredentials,
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
  ): Promise<T> {
    if (!creds.keyId || !creds.keySecret) {
      throw new GatewayError('Razorpay keys are not set up for this school');
    }
    const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString(
      'base64',
    );
    let res: Response;
    try {
      res = await this.http(`${this.baseUrl}${path}`, {
        method,
        headers: {
          authorization: `Basic ${auth}`,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new GatewayError('Could not reach Razorpay; try again');
    }
    if (!res.ok) {
      // Razorpay's error text can echo request details; keep it out of responses.
      throw new GatewayError(`Razorpay refused the request (${res.status})`);
    }
    return (await res.json()) as T;
  }
}
