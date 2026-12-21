'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { appName } from '@school/ui';
import { emailSignInSchema } from '@school/validation';
import { Button, Card, ErrorText, Field } from '@/components/ui';
import { LoginBackdrop } from '@/components/login-backdrop';
import { authClient } from '@/lib/auth-client';

/** "Forgot password?": sends a one-hour reset link to a staff email. */
export default function ForgotPasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const parsed = emailSignInSchema.shape.email.safeParse(
      new FormData(e.currentTarget).get('email'),
    );
    if (!parsed.success) {
      setError('Enter a valid email address');
      return;
    }
    setBusy(true);
    const { error: authError } = await authClient.requestPasswordReset({
      email: parsed.data,
      redirectTo: '/reset-password',
    });
    setBusy(false);
    if (authError) {
      setError('We could not send the link. Try again in a minute.');
      return;
    }
    // The same answer whether or not the address has an account.
    setSent(true);
  }

  return (
    <main className="relative isolate flex flex-1 flex-col">
      <LoginBackdrop />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12">
        <div className="text-center text-white">
          <h1 className="text-2xl font-semibold">{appName}</h1>
          <p className="mt-1 text-sm text-blue-100">Reset your password</p>
        </div>
        <Card className="shadow-xl shadow-blue-950/30">
          {sent ? (
            <div className="flex flex-col gap-3 text-sm">
              <p className="font-medium">Check your email.</p>
              <p className="text-muted">
                If that address has an account, a link to choose a new password
                is on its way. It works for one hour.
              </p>
            </div>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
              <p className="text-sm text-muted">
                Enter the email you sign in with. Parents and students sign in
                with a code sent to their mobile, so they never need a password.
              </p>
              <Field
                label="Email"
                name="email"
                type="email"
                autoComplete="username"
                required
              />
              <ErrorText>{error}</ErrorText>
              <Button type="submit" disabled={busy}>
                {busy ? 'Sending…' : 'Send reset link'}
              </Button>
            </form>
          )}
          <Link
            href="/login"
            className="mt-4 block text-center text-sm text-brand hover:underline"
          >
            Back to sign in
          </Link>
        </Card>
      </div>
    </main>
  );
}
