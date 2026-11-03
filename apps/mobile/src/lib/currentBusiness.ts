import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Which business this person last opened on this phone. Not secret, and losing
// it is harmless: Clario then opens their first business.
const keyFor = (userId: string) => `clario.currentBusiness.${userId}`;

export async function readCurrentBusiness(userId: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return typeof localStorage === 'undefined' ? null : localStorage.getItem(keyFor(userId));
    return await SecureStore.getItemAsync(keyFor(userId));
  } catch {
    return null;
  }
}

export async function saveCurrentBusiness(userId: string, businessId: string): Promise<void> {
  try {
    if (Platform.OS === 'web') localStorage.setItem(keyFor(userId), businessId);
    else await SecureStore.setItemAsync(keyFor(userId), businessId);
  } catch {
    // Only a convenience.
  }
}
