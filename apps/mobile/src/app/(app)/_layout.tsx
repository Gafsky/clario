import { Stack } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';

export default function AppLayout() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="new" options={{ presentation: 'modal' }} />
      <Stack.Screen name="record" options={{ presentation: 'modal' }} />
      <Stack.Screen name="stock-in" options={{ presentation: 'modal' }} />
      <Stack.Screen name="product/new" options={{ presentation: 'modal' }} />
      <Stack.Screen name="product/[id]/index" />
      <Stack.Screen name="product/[id]/edit" options={{ presentation: 'modal' }} />
      <Stack.Screen name="product/[id]/stock-in" options={{ presentation: 'modal' }} />
      <Stack.Screen name="product/[id]/adjust" options={{ presentation: 'modal' }} />
      <Stack.Screen name="entry/[id]" />
      <Stack.Screen name="debts" />
      <Stack.Screen name="debt/[id]/index" />
      <Stack.Screen name="debt/[id]/pay" options={{ presentation: 'modal' }} />
      <Stack.Screen name="debt/[id]/edit" options={{ presentation: 'modal' }} />
      <Stack.Screen name="account" />
      <Stack.Screen name="delete-account" />
      <Stack.Screen name="reports" />
      <Stack.Screen name="exports" />
      <Stack.Screen name="staff" />
      <Stack.Screen name="plus" />
      <Stack.Screen name="design" />
    </Stack>
  );
}
