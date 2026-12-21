import {
  emailSignInSchema,
  otpSchema,
  phoneNumberSchema,
} from '@school/validation';
import { appName } from '@school/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import {
  Button,
  Card,
  ErrorText,
  Field,
  Muted,
  Screen,
  Title,
} from '@/components/ui';
import { authClient } from '@/lib/auth-client';

/**
 * Parents and students sign in with their mobile number and a one-time
 * code. Teachers and other staff can switch to email and password.
 */
export default function SignIn() {
  const [mode, setMode] = useState<'phone' | 'staff'>('phone');
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <Screen>
          <Title>{appName}</Title>
          {reason === 'idle' ? (
            <Muted>You were signed out after 2 minutes without activity.</Muted>
          ) : reason === 'away' ? (
            <Muted>
              You were signed out because the phone was locked or the app was in
              the background.
            </Muted>
          ) : null}
          <Card>{mode === 'phone' ? <PhoneSignIn /> : <StaffSignIn />}</Card>
          <Button
            variant="ghost"
            title={
              mode === 'phone'
                ? 'I am staff: use email'
                : 'Use my mobile number'
            }
            onPress={() => setMode(mode === 'phone' ? 'staff' : 'phone')}
          />
        </Screen>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function PhoneSignIn() {
  const [input, setInput] = useState('');
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendCode() {
    const parsed = phoneNumberSchema.safeParse(input);
    if (!parsed.success)
      return setError(parsed.error.issues[0]?.message ?? 'Check the number');
    setBusy(true);
    setError(null);
    const { error: authError } = await authClient.phoneNumber.sendOtp({
      phoneNumber: parsed.data,
    });
    setBusy(false);
    if (authError)
      return setError('We could not send a code. Try again in a minute.');
    setPhone(parsed.data);
  }

  async function verify() {
    const parsed = otpSchema.safeParse(code);
    if (!parsed.success || !phone) return setError('Enter the 6-digit code');
    setBusy(true);
    setError(null);
    const { error: authError } = await authClient.phoneNumber.verify({
      phoneNumber: phone,
      code: parsed.data,
    });
    setBusy(false);
    if (authError) return setError('That code is wrong or has expired');
    router.replace('/schools');
  }

  if (!phone) {
    return (
      <>
        <Field
          label="Mobile number"
          value={input}
          onChangeText={setInput}
          keyboardType="phone-pad"
          autoComplete="tel"
          placeholder="98765 43210"
        />
        <Muted>The number your school has on record</Muted>
        <ErrorText>{error}</ErrorText>
        <Button title="Send code" onPress={sendCode} busy={busy} />
      </>
    );
  }
  return (
    <>
      <Muted>
        If {phone} is registered with a school, a 6-digit code is on its way.
      </Muted>
      <Field
        label="Code"
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
      />
      <ErrorText>{error}</ErrorText>
      <Button title="Sign in" onPress={verify} busy={busy} />
      <Button
        variant="ghost"
        title="Use a different number"
        onPress={() => setPhone(null)}
      />
    </>
  );
}

function StaffSignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const parsed = emailSignInSchema.safeParse({
      email: email.trim(),
      password,
    });
    if (!parsed.success)
      return setError(parsed.error.issues[0]?.message ?? 'Check your details');
    setBusy(true);
    setError(null);
    const { error: authError } = await authClient.signIn.email(parsed.data);
    setBusy(false);
    if (authError) return setError('That email and password do not match');
    router.replace('/schools');
  }

  return (
    <>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
      />
      <ErrorText>{error}</ErrorText>
      <Button title="Sign in" onPress={submit} busy={busy} />
    </>
  );
}
