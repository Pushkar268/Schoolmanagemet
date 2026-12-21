import type { MeResponse } from '@school/types';
import { colors } from '@school/ui';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { apiFetch } from '@/lib/api';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1
      ? `${parts[0]![0]}${parts[parts.length - 1]![0]}`
      : (parts[0]?.slice(0, 2) ?? '?');
  return letters.toUpperCase();
}

/** A person's photo, or their initials when they have none. */
export function Avatar({
  name,
  image,
  size = 34,
}: {
  name: string;
  image: string | null;
  size?: number;
}) {
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (image) return <Image source={{ uri: image }} style={box} />;
  return (
    <View
      style={[
        box,
        {
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.background,
          borderWidth: 1,
          borderColor: colors.primary,
        },
      ]}
    >
      <Text
        style={{
          color: colors.primary,
          fontWeight: '600',
          fontSize: size * 0.38,
        }}
      >
        {initials(name)}
      </Text>
    </View>
  );
}

/** The header's way to My profile, shown as the person's photo. */
export function ProfileButton() {
  const [me, setMe] = useState<MeResponse | null>(null);
  useEffect(() => {
    apiFetch<MeResponse>('/me')
      .then(setMe)
      .catch(() => undefined);
  }, []);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="My profile"
      hitSlop={8}
      onPress={() => router.push('/profile')}
    >
      <Avatar name={me?.user.name ?? ''} image={me?.user.image ?? null} />
    </Pressable>
  );
}
