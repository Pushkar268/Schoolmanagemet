import { ROLE_LABELS, type MeResponse } from '@school/types';
import { colors } from '@school/ui';
import { changePasswordSchema, updateProfileSchema } from '@school/validation';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Button, Card, ErrorText, Field, Muted, Screen } from '@/components/ui';
import { ApiError, apiFetch, errorMessage } from '@/lib/api';
import { Avatar } from '@/components/profile-button';
import { authClient } from '@/lib/auth-client';
import { setSelectedSchool } from '@/lib/school';

/** The signed-in person's profile: name, roles and password (ADR-009). */
export default function Profile() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<MeResponse>('/me')
      .then(setMe)
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401)
          router.replace('/sign-in');
        else setError('Could not load your profile. Check your connection.');
      });
  }, []);

  if (error) {
    return (
      <Screen>
        <ErrorText>{error}</ErrorText>
      </Screen>
    );
  }
  if (!me) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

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
          <Card>
            <Avatar name={me.user.name} image={me.user.image} size={72} />
            <Text
              style={{ fontSize: 18, fontWeight: '600', color: colors.text }}
            >
              {me.user.name}
            </Text>
            {me.user.email ? <Muted>{me.user.email}</Muted> : null}
            {me.user.phoneNumber ? <Muted>{me.user.phoneNumber}</Muted> : null}
            {me.memberships.map((m) => (
              <Muted key={m.school.id}>
                {m.school.name} ·{' '}
                {m.roles.map((r) => ROLE_LABELS[r]).join(', ')}
              </Muted>
            ))}
            <Muted>
              To change your email or mobile number, ask your school office. Add
              a photo on the web app (My profile).
            </Muted>
          </Card>
          <NameForm
            name={me.user.name}
            onSaved={(name) => setMe({ ...me, user: { ...me.user, name } })}
          />
          {me.user.hasPassword ? (
            <PasswordForm />
          ) : (
            <Card>
              <Muted>
                You sign in with a one-time code sent to your mobile number, so
                there is no password to change.
              </Muted>
            </Card>
          )}
          <Button
            variant="ghost"
            title="Sign out"
            onPress={async () => {
              await authClient.signOut();
              await setSelectedSchool(null);
              router.replace('/sign-in');
            }}
          />
        </Screen>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function NameForm({
  name,
  onSaved,
}: {
  name: string;
  onSaved: (name: string) => void;
}) {
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    setError(null);
    setSaved(false);
    const parsed = updateProfileSchema.safeParse({ name: value });
    if (!parsed.success)
      return setError(parsed.error.issues[0]?.message ?? 'Check your name');
    setBusy(true);
    try {
      const res = await apiFetch<{ name: string }>('/me', {
        method: 'PATCH',
        body: JSON.stringify(parsed.data),
      });
      setValue(res.name);
      onSaved(res.name);
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Field
        label="Your name"
        value={value}
        autoComplete="name"
        onChangeText={(t) => {
          setValue(t);
          setSaved(false);
        }}
      />
      <ErrorText>{error}</ErrorText>
      {saved ? <Muted>Saved.</Muted> : null}
      <Button title="Save name" busy={busy} onPress={save} />
    </Card>
  );
}

function PasswordForm() {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirmPassword, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function change() {
    setError(null);
    setDone(false);
    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success)
      return setError(parsed.error.issues[0]?.message ?? 'Check the form');
    setBusy(true);
    const { error: authError } = await authClient.changePassword({
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.newPassword,
      revokeOtherSessions: true,
    });
    setBusy(false);
    if (authError) {
      return setError(
        authError.code === 'INVALID_PASSWORD'
          ? 'Your current password is not right'
          : (authError.message ?? 'Could not change your password'),
      );
    }
    setCurrent('');
    setNew('');
    setConfirm('');
    setDone(true);
  }

  return (
    <Card>
      <Field
        label="Current password"
        value={currentPassword}
        onChangeText={setCurrent}
        secureTextEntry
        autoComplete="current-password"
      />
      <Field
        label="New password (at least 8 characters)"
        value={newPassword}
        onChangeText={setNew}
        secureTextEntry
        autoComplete="new-password"
      />
      <Field
        label="New password again"
        value={confirmPassword}
        onChangeText={setConfirm}
        secureTextEntry
        autoComplete="new-password"
      />
      <ErrorText>{error}</ErrorText>
      {done ? (
        <Muted>
          Password changed. Your other devices have been signed out.
        </Muted>
      ) : null}
      <Button title="Change password" busy={busy} onPress={change} />
    </Card>
  );
}
