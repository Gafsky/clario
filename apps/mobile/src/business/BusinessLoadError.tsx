import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { signOut } from '@/auth/signIn';
import { space } from '@/theme/tokens';
import { Button, Screen, StateView } from '@/ui';
import { WifiSlash } from '@/ui/icons';
import { useBusiness } from './BusinessProvider';

// Shown when we couldn't find out which business you belong to (usually no
// internet). Retrying is safe; we never guess "no business" from a failure.
export function BusinessLoadError() {
  const { reload } = useBusiness();
  const [signingOut, setSigningOut] = useState(false);
  return (
    <Screen scroll={false}>
      <View style={styles.center}>
        <StateView
          icon={WifiSlash}
          tone="error"
          title="Couldn’t load your business"
          body="Check your internet connection and try again. Nothing has been lost."
          action={{ label: 'Try again', onPress: () => reload() }}
        />
        <Button
          label="Sign out"
          variant="quiet"
          loading={signingOut}
          onPress={async () => {
            setSigningOut(true);
            await signOut();
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: space[2] },
});
