import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { displayNameOf, useAuth } from '@/auth/AuthProvider';
import { signOut } from '@/auth/signIn';
import { space } from '@/theme/tokens';
import { Button, Row, Rule, Screen, SectionHeader, Text } from '@/ui';
import { ArrowLeft, SignOut } from '@/ui/icons';

const providerName: Record<string, string> = { google: 'Google', apple: 'Apple' };

export default function Account() {
  const { session } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const provider = session?.user.app_metadata.provider as string | undefined;

  return (
    <Screen
      header={
        <View style={styles.header}>
          <Button label="Back" icon={ArrowLeft} variant="quiet" onPress={() => router.back()} />
        </View>
      }
    >
      <Text variant="title" accessibilityRole="header">
        Account
      </Text>

      <SectionHeader title="Signed in as" />
      <Rule />
      <Row
        title={displayNameOf(session)}
        detail={[session?.user.email, provider && `via ${providerName[provider] ?? provider}`].filter(Boolean).join(' · ')}
      />

      <SectionHeader title="While Clario is being built" />
      <Rule />
      <Row title="Design gallery" detail="Every component and state" onPress={() => router.push('/design')} />

      <View style={styles.signOut}>
        <Button
          label="Sign out of this phone"
          icon={SignOut}
          variant="secondary"
          loading={signingOut}
          onPress={async () => {
            setSigningOut(true);
            await signOut();
            // The session listener moves the app back to the sign-in screen.
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', paddingTop: space[2], marginLeft: -space[3] },
  signOut: { marginTop: space[10], alignItems: 'flex-start' },
});
