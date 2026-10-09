import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as AppleAuthentication from 'expo-apple-authentication';
import { StatusBar } from 'expo-status-bar';
import { GoogleButton } from '@/auth/GoogleButton';
import { isAppleSignInAvailable, signInWithApple, signInWithGoogle, SignInError } from '@/auth/signIn';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, radius, space } from '@/theme/tokens';
import { Icon, Notice, Text, Wordmark } from '@/ui';
import { CloudCheck, LockSimple } from '@/ui/icons';

type Provider = 'google' | 'apple';

export default function SignIn() {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    isAppleSignInAvailable().then(setAppleAvailable).catch(() => setAppleAvailable(false));
  }, []);

  const run = async (provider: Provider) => {
    setError(null);
    setBusy(provider);
    try {
      await (provider === 'google' ? signInWithGoogle() : signInWithApple());
      // On success the session changes and the app switches screens by itself.
    } catch (e) {
      setError(e instanceof SignInError ? e.message : 'Sign-in didn’t work. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.hero }]}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={[styles.hero, { paddingTop: insets.top + space[10] }]} bounces={false}>
        <Wordmark />
        <View style={styles.pitch}>
          <Text variant="display" tone="onHero" accessibilityRole="header">
            Your business, finally clear.
          </Text>
          <Text variant="body" tone="onHeroMuted" style={styles.pitchBody}>
            Record sales, stock and spending in seconds. Clario works out the profit and tells you what needs attention.
          </Text>
          <View style={styles.proof}>
            <View style={styles.proofItem}>
              <Icon as={LockSimple} size={16} color="onHeroMuted" />
              <Text variant="caption" tone="onHeroMuted">
                Private to your business
              </Text>
            </View>
            <View style={styles.proofItem}>
              <Icon as={CloudCheck} size={16} color="onHeroMuted" />
              <Text variant="caption" tone="onHeroMuted">
                Stored securely online
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, space[4]) + space[2] }]}>
        {error && <Notice tone="error" title={error} />}
        {appleAvailable && Platform.OS === 'ios' && (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={
              scheme === 'dark'
                ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
            }
            cornerRadius={radius.button}
            style={[styles.apple, busy !== null && styles.dimmed]}
            onPress={() => busy === null && run('apple')}
          />
        )}
        <GoogleButton onPress={() => run('google')} loading={busy === 'google'} disabled={busy !== null} />
        <Text variant="caption" tone="muted" align="center">
          Clario only receives your name and email address.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: layout.gutter + space[2], paddingBottom: space[8], gap: space[10] },
  pitch: { gap: space[3] },
  pitchBody: { maxWidth: 360 },
  proof: { flexDirection: 'row', flexWrap: 'wrap', gap: space[4], marginTop: space[1] },
  proofItem: { flexDirection: 'row', alignItems: 'center', gap: space[1.5] },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: layout.gutter + space[1],
    paddingTop: space[6],
    gap: space[3],
  },
  apple: { height: 54, width: '100%' },
  dimmed: { opacity: 0.5 },
});
