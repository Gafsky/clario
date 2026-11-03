import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import {
  FamiljenGrotesk_400Regular,
  FamiljenGrotesk_500Medium,
  FamiljenGrotesk_600SemiBold,
  FamiljenGrotesk_700Bold,
  useFonts,
} from '@expo-google-fonts/familjen-grotesk';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { BusinessLoadError } from '@/business/BusinessLoadError';
import { BusinessProvider, useBusiness } from '@/business/BusinessProvider';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { Text } from '@/ui';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    FamiljenGrotesk_400Regular,
    FamiljenGrotesk_500Medium,
    FamiljenGrotesk_600SemiBold,
    FamiljenGrotesk_700Bold,
  });

  // If fonts fail to load the app still opens, using the system font.
  if (!fontsLoaded && !fontError) return null;

  return (
    <ThemeProvider>
      <AuthProvider>
        <BusinessProvider>
          <Navigator />
        </BusinessProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

function Navigator() {
  const { colors, scheme } = useTheme();
  const { session, isLoading } = useAuth();
  const { status, business } = useBusiness();
  const signedIn = !!session;
  const waiting = isLoading || (signedIn && status === 'loading');

  useEffect(() => {
    if (!waiting) SplashScreen.hideAsync().catch(() => {});
  }, [waiting]);

  // The splash screen covers this on launch; after sign-in it shows briefly.
  if (waiting) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, backgroundColor: colors.canvas }}>
        <ActivityIndicator color={colors.brand} />
        <SlowHint />
      </View>
    );
  }
  if (signedIn && status === 'error') return <BusinessLoadError />;

  const hasBusiness = signedIn && !!business;
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Protected guard={hasBusiness}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        {/* Also reachable with a business: adding another one, or joining someone else's. */}
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="join" />
        </Stack.Protected>
        <Stack.Screen name="auth-callback" />
      </Stack>
    </>
  );
}

// After a few seconds of loading, say what is happening instead of spinning silently.
function SlowHint() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, []);
  if (!slow) return null;
  return (
    <Text variant="body" tone="muted" align="center" accessibilityLiveRegion="polite">
      Still connecting… check your internet connection.
    </Text>
  );
}
