import { colors } from '@school/ui';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { useAutoSignOut } from '@/lib/use-auto-sign-out';

export default function RootLayout() {
  // Idle and locked-phone sign-out for every role (ADR-011).
  const onTouch = useAutoSignOut();
  return (
    <View style={{ flex: 1 }} onTouchStart={onTouch}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.primary,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen
          name="sign-in"
          options={{ title: 'Sign in', headerBackVisible: false }}
        />
        <Stack.Screen
          name="schools"
          options={{ title: 'Choose a school', headerBackVisible: false }}
        />
        <Stack.Screen
          name="home"
          options={{ title: 'Home', headerBackVisible: false }}
        />
        <Stack.Screen name="attendance" options={{ title: 'Attendance' }} />
        <Stack.Screen name="timetable" options={{ title: 'Timetable' }} />
        <Stack.Screen name="results" options={{ title: 'Results' }} />
        <Stack.Screen name="profile" options={{ title: 'My profile' }} />
      </Stack>
    </View>
  );
}
