import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { GoogleButton } from '@/auth/GoogleButton';
import { isAppleSignInAvailable, signInWithApple, signInWithGoogle, SignInError } from '@/auth/signIn';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Notice, Screen, Text } from '@/ui';

type Provider = 'google' | 'apple';

export default function SignIn() {
  const { colors, scheme } = useTheme();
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
    <Screen
      scroll={false}
      footer={
        <View style={styles.actions}>
          {error && <Notice tone="error" title={error} />}
          {appleAvailable && Platform.OS === 'ios' && (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={
                scheme === 'dark'
                  ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                  : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
              }
              cornerRadius={radius.md}
              style={[styles.apple, busy !== null && styles.dimmed]}
              onPress={() => busy === null && run('apple')}
            />
          )}
          <GoogleButton onPress={() => run('google')} loading={busy === 'google'} disabled={busy !== null} />
          <Text variant="caption" tone="muted" align="center">
            Clario only receives your name and email address.
          </Text>
        </View>
      }
    >
      <View style={styles.hero}>
        <Text style={styles.wordmark} accessibilityRole="header" accessibilityLabel="Clario">
          Clario<Text style={[styles.wordmark, { color: colors.accent }]}>.</Text>
        </Text>
        <View style={styles.pitch}>
          <Text variant="voiceLarge">Know where your money goes.</Text>
          <Text variant="body" tone="muted">
            Record sales, stock and spending as they happen. Clario keeps the books and tells you what matters.
          </Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, justifyContent: 'space-between', paddingTop: space[8], paddingBottom: space[6] },
  wordmark: { fontFamily: fonts.voiceMedium, fontSize: 34, lineHeight: 40, letterSpacing: -0.5 },
  pitch: { gap: space[3] },
  actions: { gap: space[3] },
  apple: { height: 56, width: '100%' },
  dimmed: { opacity: 0.5 },
});
