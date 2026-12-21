'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import { appName } from '@school/ui';
import {
  emailSignInSchema,
  otpSchema,
  phoneNumberSchema,
} from '@school/validation';
import { Button, Card, ErrorText, Field } from '@/components/ui';
import { SIGNED_OUT_REASON, resetActivity } from '@/components/auto-sign-out';
import { LoginBackdrop } from '@/components/login-backdrop';
import { authClient } from '@/lib/auth-client';
import { setMe } from '@/lib/use-me';

type Mode = 'staff' | 'family';

const noSubscription = () => () => {};

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>('staff');
  const reason = useSyncExternalStore(
    noSubscription,
    () => window.sessionStorage.getItem(SIGNED_OUT_REASON),
    () => null,
  );
  const notice =
    reason === 'idle'
      ? 'You were signed out after 2 minutes without activity.'
      : reason === 'away'
        ? 'You were signed out because the screen was locked or the app was out of sight.'
        : null;

  // A fresh start for the 2-minute idle and screen-lock rules (ADR-011).
  useEffect(() => {
    resetActivity();
    setMe(null);
  }, []);

  return (
    <main className="relative isolate flex flex-1 flex-col">
      <LoginBackdrop />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12">
        <div className="text-center text-white">
          <h1 className="text-2xl font-semibold">{appName}</h1>
          <p className="mt-1 text-sm text-blue-100">Sign in to your school</p>
        </div>
        {notice ? (
          <p
            role="status"
            className="rounded-lg bg-white/90 px-4 py-3 text-center text-sm text-ink"
          >
            {notice}
          </p>
        ) : null}
        <Card className="shadow-xl shadow-blue-950/30">
          <div
            role="tablist"
            className="mb-6 grid grid-cols-2 rounded-lg bg-canvas p-1 text-sm"
          >
            {(
              [
                ['staff', 'Staff'],
                ['family', 'Parent or student'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                role="tab"
                aria-selected={mode === value}
                onClick={() => setMode(value)}
                className={`h-9 rounded-md font-medium ${mode === value ? 'bg-white shadow-sm' : 'text-muted'}`}
              >
                {label}
              </button>
            ))}
          </div>
          {mode === 'staff' ? <StaffForm /> : <PhoneForm />}
        </Card>
      </div>
    </main>
  );
}

function StaffForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = emailSignInSchema.safeParse({
      email: form.get('email'),
      password: form.get('password'),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check your details');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: authError } = await authClient.signIn.email(parsed.data);
    setBusy(false);
    if (authError) {
      setError('That email and password do not match');
      return;
    }
    router.replace('/schools');
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        required
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <ErrorText>{error}</ErrorText>
      <Button type="submit" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
      </Button>
      <Link
        href="/forgot-password"
        className="text-center text-sm text-brand hover:underline"
      >
        Forgot password?
      </Link>
    </form>
  );
}

function PhoneForm() {
  const router = useRouter();
  const [phone, setPhone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = phoneNumberSchema.safeParse(
      new FormData(event.currentTarget).get('phone'),
    );
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the number');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: authError } = await authClient.phoneNumber.sendOtp({
      phoneNumber: parsed.data,
    });
    setBusy(false);
    if (authError) {
      setError('We could not send a code. Try again in a minute.');
      return;
    }
    setPhone(parsed.data);
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = otpSchema.safeParse(
      new FormData(event.currentTarget).get('code'),
    );
    if (!parsed.success || !phone) {
      setError(parsed.error?.issues[0]?.message ?? 'Enter the code');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: authError } = await authClient.phoneNumber.verify({
      phoneNumber: phone,
      code: parsed.data,
    });
    setBusy(false);
    if (authError) {
      setError('That code is wrong or has expired');
      return;
    }
    router.replace('/schools');
  }

  if (!phone) {
    return (
      <form onSubmit={sendCode} className="flex flex-col gap-4" noValidate>
        <Field
          label="Mobile number"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="98765 43210"
          hint="The number your school has on record"
          required
        />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>
          {busy ? 'Sending…' : 'Send code'}
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={verify} className="flex flex-col gap-4" noValidate>
      <p className="text-sm text-muted">
        If {phone} is registered with a school, a 6-digit code is on its way.
      </p>
      <Field
        label="Code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
      />
      <ErrorText>{error}</ErrorText>
      <Button type="submit" disabled={busy}>
        {busy ? 'Checking…' : 'Sign in'}
      </Button>
      <Button type="button" variant="ghost" onClick={() => setPhone(null)}>
        Use a different number
      </Button>
    </form>
  );
}
