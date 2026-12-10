import type { GatewayProvider } from '@school/types';

export interface GatewayCredentials {
  keyId: string | null;
  keySecret: string | null;
  webhookSecret: string | null;
}

export interface CreatedOrder {
  gatewayOrderId: string;
}

/** A payment the gateway says was captured for an order. */
export interface CapturedPayment {
  gatewayPaymentId: string;
  amountPaise: number;
  /** upi, card, netbanking, wallet: kept in the receipt's remarks. */
  method: string | null;
}

/**
 * What the fee module needs from a payment gateway (ADR-006). Razorpay is
 * the first driver; Cashfree would be the second.
 */
export interface PaymentGateway {
  readonly provider: GatewayProvider;
  createOrder(
    creds: GatewayCredentials,
    order: {
      amountPaise: number;
      receipt: string;
      notes: Record<string, string>;
    },
  ): Promise<CreatedOrder>;
  /** Asks the gateway, server to server, whether the order has been paid. */
  findCapturedPayment(
    creds: GatewayCredentials,
    gatewayOrderId: string,
  ): Promise<CapturedPayment | null>;
  /** The signature Checkout hands the browser after a payment. */
  verifyCheckoutSignature(
    creds: GatewayCredentials,
    gatewayOrderId: string,
    gatewayPaymentId: string,
    signature: string,
  ): boolean;
  /** The signature header on a webhook, over the raw request body. */
  verifyWebhookSignature(
    creds: GatewayCredentials,
    rawBody: Buffer,
    signature: string,
  ): boolean;
}

export const PAYMENT_GATEWAYS = Symbol('PAYMENT_GATEWAYS');
export type PaymentGateways = Record<GatewayProvider, PaymentGateway>;

export class GatewayError extends Error {}
