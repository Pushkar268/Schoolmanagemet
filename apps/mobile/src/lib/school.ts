import * as SecureStore from 'expo-secure-store';

const KEY = 'schoolapp_school_slug';

export const getSelectedSchool = () => SecureStore.getItemAsync(KEY);

export async function setSelectedSchool(slug: string | null): Promise<void> {
  if (slug) await SecureStore.setItemAsync(KEY, slug);
  else await SecureStore.deleteItemAsync(KEY);
}
