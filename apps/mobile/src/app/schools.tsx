import { ROLE_LABELS, type MeResponse } from '@school/types';
import { colors, radius, spacing } from '@school/ui';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, Text } from 'react-native';
import { Button, Card, ErrorText, Muted, Screen } from '@/components/ui';
import { ApiError, apiFetch } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { setSelectedSchool } from '@/lib/school';

export default function Schools() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<MeResponse>('/me')
      .then(async (data) => {
        if (data.memberships.length === 1) {
          await setSelectedSchool(data.memberships[0]!.school.slug);
          router.replace('/home');
          return;
        }
        setMe(data);
      })
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401)
          router.replace('/sign-in');
        else setError('Could not load your schools. Check your connection.');
      });
  }, []);

  async function signOut() {
    await authClient.signOut();
    await setSelectedSchool(null);
    router.replace('/sign-in');
  }

  return (
    <Screen>
      <ErrorText>{error}</ErrorText>
      {me && me.memberships.length === 0 ? (
        <Card>
          <Text style={{ fontWeight: '600', color: colors.text }}>
            You are not part of any school yet.
          </Text>
          <Muted>Ask your school office to add your number.</Muted>
        </Card>
      ) : null}
      <FlatList
        data={me?.memberships ?? []}
        keyExtractor={(m) => m.school.id}
        contentContainerStyle={{ gap: spacing.sm }}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              await setSelectedSchool(item.school.slug);
              router.replace('/home');
            }}
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: radius.lg,
              padding: spacing.md,
            }}
          >
            <Text
              style={{ fontSize: 16, fontWeight: '600', color: colors.text }}
            >
              {item.school.name}
            </Text>
            <Muted>{item.roles.map((r) => ROLE_LABELS[r]).join(', ')}</Muted>
          </Pressable>
        )}
      />
      <Button
        variant="ghost"
        title="My profile"
        onPress={() => router.push('/profile')}
      />
      <Button variant="ghost" title="Sign out" onPress={signOut} />
    </Screen>
  );
}
