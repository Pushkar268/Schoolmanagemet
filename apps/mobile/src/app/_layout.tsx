import { colors } from '@school/ui';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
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
      </Stack>
    </>
  );
}
