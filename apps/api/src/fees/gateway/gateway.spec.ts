import { SecretBox } from './secrets.js';
import { RazorpayGateway, hmacSha256Hex } from './razorpay.gateway.js';

const creds = {
  keyId: 'rzp_test_abc123',
  keySecret: 'key-secret',
  webhookSecret: 'hook-secret',
};

describe('SecretBox', () => {
  const box = SecretBox.fromConfig({ BETTER_AUTH_SECRET: 'x'.repeat(32) });

  it('round-trips and never stores the plain text', () => {
    const sealed = box.seal('rzp-secret-value');
    expect(sealed).not.toContain('rzp-secret-value');
    expect(box.open(sealed)).toBe('rzp-secret-value');
    expect(box.seal('same')).not.toBe(box.seal('same'));
  });

  it('refuses tampered text and other keys', () => {
    const sealed = box.seal('value');
    const parts = sealed.split('.');
    parts[3] = Buffer.from('other').toString('base64url');
    expect(() => box.open(parts.join('.'))).toThrow();
    const other = SecretBox.fromConfig({ BETTER_AUTH_SECRET: 'y'.repeat(32) });
    expect(() => other.open(sealed)).toThrow();
  });
});

describe('RazorpayGateway signatures', () => {
  const gateway = new RazorpayGateway('https://api.example.test');

  it('accepts the checkout signature Razorpay computes', () => {
    const sig = hmacSha256Hex('key-secret', 'order_1|pay_1');
    expect(
      gateway.verifyCheckoutSignature(creds, 'order_1', 'pay_1', sig),
    ).toBe(true);
    expect(
      gateway.verifyCheckoutSignature(creds, 'order_1', 'pay_2', sig),
    ).toBe(false);
  });

  it('checks webhooks over the raw bytes with the webhook secret', () => {
    const raw = Buffer.from('{"event":"order.paid"}');
    const sig = hmacSha256Hex('hook-secret', raw);
    expect(gateway.verifyWebhookSignature(creds, raw, sig)).toBe(true);
    expect(
      gateway.verifyWebhookSignature(
        creds,
        Buffer.from('{"event": "order.paid"}'),
        sig,
      ),
    ).toBe(false);
    expect(
      gateway.verifyWebhookSignature(
        { ...creds, webhookSecret: null },
        raw,
        sig,
      ),
    ).toBe(false);
  });

  it('creates orders with basic auth and amounts in paise', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const http = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ id: 'order_X' }), { status: 200 });
    }) as unknown as typeof fetch;
    const g = new RazorpayGateway('https://api.example.test', http);
    const order = await g.createOrder(creds, {
      amountPaise: 1234,
      receipt: 'r',
      notes: {},
    });
    expect(order.gatewayOrderId).toBe('order_X');
    expect(calls[0]!.url).toBe('https://api.example.test/orders');
    expect(JSON.parse(calls[0]!.init.body as string)).toMatchObject({
      amount: 1234,
      currency: 'INR',
    });
    expect(
      (calls[0]!.init.headers as Record<string, string>).authorization,
    ).toBe(
      `Basic ${Buffer.from('rzp_test_abc123:key-secret').toString('base64')}`,
    );
  });
});
