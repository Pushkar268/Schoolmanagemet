'use client';

import { useCallback, useEffect, useState } from 'react';
import type { CheckoutOrderDto, MyFeesDto } from '@school/types';
import { InvoiceTable, PaymentList, money } from '@/components/fees';
import { Badge, Button, Card, ErrorText, SectionTitle } from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = CHECKOUT_SRC;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error('Could not load Razorpay. Check your connection.'));
    document.body.appendChild(script);
  });
}

type Child = MyFeesDto['children'][number];

function ChildFees({
  child,
  online,
  onPaid,
}: {
  child: Child;
  online: MyFeesDto['onlinePayments'];
  onPaid: () => void;
}) {
  const open = child.invoices.filter((i) => i.balancePaise > 0);
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(open.filter((i) => i.overdue).map((i) => i.id)),
  );
  const [testOrder, setTestOrder] = useState<CheckoutOrderDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const total = open
    .filter((i) => selected.has(i.id))
    .reduce((s, i) => s + i.balancePaise, 0);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function pay() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const order = await schoolFetch<CheckoutOrderDto>(
        '/my-fees/orders',
        'POST',
        {
          studentId: child.studentId,
          invoiceIds: [...selected],
        },
      );
      if (order.provider === 'test') {
        setTestOrder(order);
        setBusy(false);
        return;
      }
      await loadCheckout();
      const checkout = new window.Razorpay!({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: order.schoolName,
        description: order.description,
        order_id: order.gatewayOrderId,
        handler: (response: RazorpayResponse) => {
          schoolFetch<{ status: 'paid' | 'pending' }>(
            `/my-fees/orders/${order.orderId}/confirm`,
            'POST',
            response,
          )
            .then((r) => {
              setMessage(
                r.status === 'paid'
                  ? 'Payment received. Your receipt is below.'
                  : 'Payment is being confirmed by the bank. It will show here in a few minutes.',
              );
              onPaid();
            })
            .catch((e: unknown) => setError(errorMessage(e)));
        },
        modal: { ondismiss: () => setBusy(false) },
        theme: { color: '#1d4ed8' },
      });
      checkout.open();
    } catch (e) {
      setError(
        e instanceof Error && !('status' in e) ? e.message : errorMessage(e),
      );
      setBusy(false);
    }
  }

  async function completeTest() {
    if (!testOrder) return;
    setBusy(true);
    try {
      await schoolFetch(
        `/my-fees/orders/${testOrder.orderId}/test-complete`,
        'POST',
      );
      setTestOrder(null);
      setMessage('Test payment recorded. Your receipt is below.');
      onPaid();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <SectionTitle
        action={
          <span className="text-sm text-muted">
            Due: {money(child.balancePaise)}
          </span>
        }
      >
        {child.name}{' '}
        <span className="font-normal text-muted">
          · {child.admissionNumber} · {child.currentClass ?? ''}
        </span>
      </SectionTitle>
      <InvoiceTable
        invoices={child.invoices}
        selectable={online.enabled}
        selected={selected}
        onToggle={toggle}
      />
      {online.enabled && open.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button disabled={busy || total === 0} onClick={pay}>
            {total > 0
              ? `Pay ${money(total)} online`
              : 'Pick instalments to pay'}
          </Button>
          <span className="text-xs text-muted">
            UPI, cards and net banking through Razorpay.
          </span>
        </div>
      ) : open.length > 0 ? (
        <p className="mt-4 text-sm text-muted">
          Please pay at the school office.
        </p>
      ) : null}
      {testOrder ? (
        <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          <p className="font-medium">
            <Badge tone="warn">Test mode</Badge> No real money moves.
          </p>
          <p className="mt-1">
            {testOrder.description}: {money(testOrder.amountPaise)}
          </p>
          <div className="mt-3 flex gap-2">
            <Button disabled={busy} onClick={completeTest}>
              Complete test payment
            </Button>
            <Button variant="outline" onClick={() => setTestOrder(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
      {message ? (
        <p className="mt-3 text-sm text-green-700">{message}</p>
      ) : null}
      <ErrorText>{error}</ErrorText>
      <div className="mt-6">
        <h3 className="mb-1 text-sm font-semibold">Receipts</h3>
        <PaymentList payments={child.payments} />
      </div>
    </Card>
  );
}

/** A parent's view: each child's dues, online payment and receipts. */
export function MyFees() {
  const [data, setData] = useState<MyFeesDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    schoolFetch<MyFeesDto>('/my-fees')
      .then(setData)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Fees</h1>
      <ErrorText>{error}</ErrorText>
      {data && data.children.length === 0 ? (
        <p className="text-sm text-muted">
          No children are linked to your mobile number at this school. Please
          ask the school office.
        </p>
      ) : null}
      {data?.children.map((c) => (
        <ChildFees
          key={c.studentId}
          child={c}
          online={data.onlinePayments}
          onPaid={load}
        />
      ))}
    </div>
  );
}
