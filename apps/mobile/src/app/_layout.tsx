import '@/demo/install'; // must stay first: the web demo answers the app's requests before anything connects
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, Stack, type Href } from 'expo-router';
import * as Linking from 'expo-linking';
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
import { screenFromLink } from '@/lib/pendingLink';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { Text } from '@/ui';

SplashScreen.preventAutoHideAsync().catch(() => {});

// The link Clario was opened with, if any. It is opened once sign-in and the
// business have loaded, which would otherwise send it to Home (see pendingLink.ts).
const openedWith = Linking.getInitialURL().then(screenFromLink, () => null);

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
  const hasBusiness = signedIn && !!business;
  const linkOpened = useRef(false);

  useEffect(() => {
    if (!waiting) SplashScreen.hideAsync().catch(() => {});
  }, [waiting]);

  useEffect(() => {
    if (waiting || !hasBusiness || linkOpened.current) return;
    linkOpened.current = true;
    openedWith.then((screen) => {
      if (screen) router.push(screen as Href);
    });
  }, [waiting, hasBusiness]);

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
