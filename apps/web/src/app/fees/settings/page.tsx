'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { GatewaySettingsDto } from '@school/types';
import { gatewaySettingsSchema } from '@school/validation';
import { FeesNav } from '@/components/fees';
import { NotAllowed, SchoolShell } from '@/components/school-shell';
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  SectionTitle,
  SelectField,
} from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { useSchool } from '@/lib/use-school';

function GatewaySettings() {
  const { can } = useSchool();
  const allowed = can('school.settings.manage');
  const [settings, setSettings] = useState<GatewaySettingsDto | null>(null);
  const [provider, setProvider] = useState('razorpay');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    schoolFetch<GatewaySettingsDto>('/fees/settings/gateway')
      .then((s) => {
        setSettings(s);
        if (s.provider) setProvider(s.provider);
      })
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [allowed]);

  if (!allowed) return <NotAllowed />;
  if (!settings)
    return error ? (
      <ErrorText>{error}</ErrorText>
    ) : (
      <p className="text-muted">Loading…</p>
    );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaved(false);
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    const parsed = gatewaySettingsSchema.safeParse({
      provider,
      enabled: data.enabled === 'on',
      ...(provider === 'razorpay'
        ? {
            keyId: data.keyId,
            keySecret: data.keySecret || undefined,
            webhookSecret: data.webhookSecret || undefined,
          }
        : {}),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    try {
      setSettings(
        await schoolFetch<GatewaySettingsDto>(
          '/fees/settings/gateway',
          'PUT',
          parsed.data,
        ),
      );
      setError(null);
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Online payments</h1>
      <FeesNav />
      <Card>
        <SectionTitle>
          Razorpay{' '}
          {settings.enabled ? (
            <Badge tone="good">
              On{settings.testMode ? ', test mode' : ''}
            </Badge>
          ) : (
            <Badge>Off</Badge>
          )}
        </SectionTitle>
        <p className="mb-4 text-sm text-muted">
          Parents pay into your school&apos;s own Razorpay account, and the
          money settles straight to your bank. Create the account at
          razorpay.com, then paste its keys here. Use test keys (rzp_test_…)
          until you are ready to go live.
        </p>
        <form onSubmit={submit} className="grid max-w-xl gap-3">
          <SelectField
            label="Gateway"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
          >
            <option value="razorpay">Razorpay</option>
            {settings.testGatewayAllowed ? (
              <option value="test">
                Test gateway (no real money, not in production)
              </option>
            ) : null}
          </SelectField>
          {provider === 'razorpay' ? (
            <>
              <Field
                label="Key id"
                name="keyId"
                defaultValue={settings.keyId ?? ''}
                placeholder="rzp_test_…"
                required
              />
              <Field
                label="Key secret"
                name="keySecret"
                type="password"
                autoComplete="off"
                placeholder={
                  settings.hasSecrets ? 'Saved. Leave empty to keep it.' : ''
                }
              />
              <Field
                label="Webhook secret"
                name="webhookSecret"
                type="password"
                autoComplete="off"
                placeholder={
                  settings.hasSecrets ? 'Saved. Leave empty to keep it.' : ''
                }
                hint="In Razorpay, add a webhook for order.paid and payment.captured at the address below, with this secret."
              />
              <div className="text-sm">
                <span className="font-medium">Webhook address</span>
                <code className="mt-1 block break-all rounded-lg bg-canvas p-2 text-xs">
                  {settings.webhookUrl}
                </code>
              </div>
            </>
          ) : null}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="enabled"
              defaultChecked={settings.enabled}
              key={String(settings.enabled)}
            />{' '}
            Let parents pay online
          </label>
          <div className="flex items-center gap-3">
            <Button type="submit">Save</Button>
            {saved ? (
              <span className="text-sm text-green-700">Saved.</span>
            ) : null}
          </div>
          <ErrorText>{error}</ErrorText>
        </form>
        <p className="mt-4 text-xs text-muted">
          Secrets are stored encrypted and never shown again. Refunds of online
          payments are recorded here and issued from the Razorpay dashboard.
        </p>
      </Card>
    </div>
  );
}

export default function PaymentSettingsPage() {
  return (
    <SchoolShell>
      <GatewaySettings />
    </SchoolShell>
  );
}
