'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { appName } from '@school/ui';
import { resetPasswordSchema } from '@school/validation';
import { Button, Card, ErrorText, Field } from '@/components/ui';
import { LoginBackdrop } from '@/components/login-backdrop';
import { authClient } from '@/lib/auth-client';

/** Choosing a new password from the emailed link (?token=…). */
export default function ResetPasswordPage() {
  return (
    <main className="relative isolate flex flex-1 flex-col">
      <LoginBackdrop />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12">
        <div className="text-center text-white">
          <h1 className="text-2xl font-semibold">{appName}</h1>
          <p className="mt-1 text-sm text-blue-100">Choose a new password</p>
        </div>
        <Card className="shadow-xl shadow-blue-950/30">
          <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
            <ResetForm />
          </Suspense>
        </Card>
      </div>
    </main>
  );
}

function ResetForm() {
  const params = useSearchParams();
  const token = params.get('token');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!token || params.get('error')) {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p className="font-medium">This link has expired or was used.</p>
        <Link href="/forgot-password" className="text-brand hover:underline">
          Send a new link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p className="font-medium">Your password is changed.</p>
        <p className="text-muted">
          You were signed out everywhere. Sign in with the new password.
        </p>
        <Link href="/login" className="text-brand hover:underline">
          Sign in
        </Link>
      </div>
    );
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const parsed = resetPasswordSchema.safeParse(
      Object.fromEntries(new FormData(e.currentTarget)),
    );
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    setBusy(true);
    const { error: authError } = await authClient.resetPassword({
      token: token!,
      newPassword: parsed.data.newPassword,
    });
    setBusy(false);
    if (authError) {
      setError(
        'This link has expired or was used. Ask for a new one from the sign-in page.',
      );
      return;
    }
    setDone(true);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters"
        required
      />
      <Field
        label="New password again"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
      />
      <ErrorText>{error}</ErrorText>
      <Button type="submit" disabled={busy}>
        {busy ? 'Saving…' : 'Save new password'}
      </Button>
    </form>
  );
}
