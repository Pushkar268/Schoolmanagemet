import {
  BUILT_PHASE,
  ROLE_LABELS,
  areasFor,
  type SchoolContextResponse,
} from '@school/types';
import { colors, spacing } from '@school/ui';
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { Button, Card, ErrorText, Muted, Screen } from '@/components/ui';
import { ApiError, apiFetch } from '@/lib/api';
import { getSelectedSchool, setSelectedSchool } from '@/lib/school';

/** Role-aware home: the areas this person's roles can open. */
export default function Home() {
  const [ctx, setCtx] = useState<SchoolContextResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const school = await getSelectedSchool();
      if (!school) return router.replace('/schools');
      try {
        setCtx(
          await apiFetch<SchoolContextResponse>('/school/context', { school }),
        );
      } catch (e) {
        if (e instanceof ApiError && e.status === 401)
          router.replace('/sign-in');
        else if (e instanceof ApiError && e.status === 403) {
          await setSelectedSchool(null);
          router.replace('/schools');
        } else setError('Could not load this school. Check your connection.');
      }
    })();
  }, []);

  if (error) {
    return (
      <Screen>
        <ErrorText>{error}</ErrorText>
      </Screen>
    );
  }
  if (!ctx) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: ctx.school.name }} />
      <Muted>{ctx.roles.map((r) => ROLE_LABELS[r]).join(', ')}</Muted>
      <FlatList
        data={areasFor(ctx.permissions)}
        keyExtractor={(a) => a.key}
        contentContainerStyle={{ gap: spacing.sm }}
        renderItem={({ item }) => (
          <Card>
            <View
              style={{ flexDirection: 'row', justifyContent: 'space-between' }}
            >
              <Text
                style={{ fontSize: 16, fontWeight: '600', color: colors.text }}
              >
                {item.label}
              </Text>
              <Muted>
                {item.phase <= BUILT_PHASE
                  ? 'On the web'
                  : `Phase ${item.phase}`}
              </Muted>
            </View>
            <Muted>{item.description}</Muted>
          </Card>
        )}
      />
      <Button
        variant="ghost"
        title="Switch school"
        onPress={() => router.replace('/schools')}
      />
    </Screen>
  );
}
