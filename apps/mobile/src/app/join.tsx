import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useBusiness } from '@/business/BusinessProvider';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme/tokens';
import { Button, Field, Notice, Screen, ScreenHeader, Text } from '@/ui';

function joinError(message: string): string {
  if (/already_member/.test(message)) return 'You’re already part of this business.';
  if (/too_many_attempts/.test(message)) return 'Too many wrong codes. Wait an hour, then try again.';
  if (/invite_invalid/.test(message)) return 'That code isn’t right, or it has expired or been used. Ask for a new one.';
  if (/plus_required/.test(message)) return 'This business can’t add people right now. Ask the owner about Clario Plus.';
  return 'Couldn’t join. Check your internet connection and try again.';
}

// Joining someone else's business with the code they gave you.
export default function Join() {
  const { reload } = useBusiness();
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = code.replace(/[^A-Za-z0-9]/g, '').length === 8;

  async function join() {
    setJoining(true);
    setError(null);
    const { data, error: failed } = await supabase.rpc('join_business', { p_code: code });
    // A wrong, used or expired code comes back empty (the database counts wrong tries).
    if (failed || !data) {
      setError(joinError(failed?.message ?? 'invite_invalid'));
      setJoining(false);
      return;
    }
    await reload(data as string); // opens the business they just joined
  }

  return (
    <Screen header={<ScreenHeader title="Join a business" />}>
      <View style={styles.stack}>
        <Text variant="body" tone="muted">
          Enter the code the business owner gave you. It works once and lasts 7 days.
        </Text>
        <Field
          label="Invite code"
          placeholder="e.g. ABCD-EFGH"
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={12}
          returnKeyType="done"
          onSubmitEditing={() => ready && join()}
        />
        {error && <Notice tone="error" title={error} />}
        <Button label="Join business" size="large" disabled={!ready} loading={joining} onPress={join} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[4] },
});
