import { colors } from '@school/ui';
import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { authClient } from '@/lib/auth-client';

/** Sends people to sign-in or to their schools. */
export default function Index() {
  const { data, isPending } = authClient.useSession();
  if (isPending) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  return <Redirect href={data ? '/schools' : '/sign-in'} />;
}
