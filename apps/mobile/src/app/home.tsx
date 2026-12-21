import {
  ROLE_LABELS,
  areasFor,
  isAreaReady,
  type SchoolContextResponse,
} from '@school/types';
import { colors, spacing } from '@school/ui';
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  View,
} from 'react-native';
import { ProfileButton } from '@/components/profile-button';
import { Button, Card, ErrorText, Muted, Screen } from '@/components/ui';
import { ApiError, apiFetch } from '@/lib/api';
import { getSelectedSchool, setSelectedSchool } from '@/lib/school';

/** Areas that have a screen in the app; the rest are on the web. */
const SCREENS: Record<string, '/attendance' | '/timetable' | '/results'> = {
  attendance: '/attendance',
  timetable: '/timetable',
  marks: '/results',
};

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
      <Stack.Screen
        options={{
          title: ctx.school.name,
          headerRight: () => <ProfileButton />,
        }}
      />
      <Muted>{ctx.roles.map((r) => ROLE_LABELS[r]).join(', ')}</Muted>
      <FlatList
        data={areasFor(ctx.permissions)}
        keyExtractor={(a) => a.key}
        contentContainerStyle={{ gap: spacing.sm }}
        renderItem={({ item }) => {
          const screen = SCREENS[item.key];
          const card = (
            <Card>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                }}
              >
                <Text
                  style={{
                    fontSize: 16,
                    fontWeight: '600',
                    color: screen ? colors.primary : colors.text,
                  }}
                >
                  {item.label}
                </Text>
                <Muted>
                  {screen
                    ? 'Open'
                    : isAreaReady(item)
                      ? 'On the web'
                      : `Phase ${item.phase}`}
                </Muted>
              </View>
              <Muted>{item.description}</Muted>
            </Card>
          );
          return screen ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(screen)}
            >
              {card}
            </Pressable>
          ) : (
            card
          );
        }}
      />
      <Button
        variant="ghost"
        title="Switch school"
        onPress={() => router.replace('/schools')}
      />
    </Screen>
  );
}
