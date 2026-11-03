import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { signOut } from '@/auth/signIn';
import { useBusiness } from '@/business/BusinessProvider';
import { messageFor } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme/tokens';
import { Button, Field, Notice, Screen, ScreenHeader, Text } from '@/ui';
import { Trash } from '@/ui/icons';

// Apple and Google both require that people can delete their account from inside the app.
// The database does the work (public.delete_my_account); this screen makes sure they mean it.
export default function DeleteAccount() {
  const { businesses } = useBusiness();
  const owned = businesses.filter((b) => b.role === 'owner').map((b) => b.name);
  const joined = businesses.filter((b) => b.role !== 'owner').map((b) => b.name);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmed = typed.trim().toUpperCase() === 'DELETE';

  async function deleteAccount() {
    setDeleting(true);
    setError(null);
    const { error: failed } = await supabase.rpc('delete_my_account');
    if (failed) {
      setError(messageFor(failed, 'Your account couldn’t be deleted. Check your internet connection and try again.'));
      setDeleting(false);
      return;
    }
    await signOut(); // the session listener moves the app back to the sign-in screen
  }

  return (
    <Screen header={<ScreenHeader title="Delete account" />}>
      <View style={styles.stack}>
        <Text variant="title" accessibilityRole="header">
          Delete your account
        </Text>

        {owned.length > 0 && (
          <Notice tone="error" title="This can’t be undone">
            {`${owned.join(', ')} and everything recorded there (sales, stock, expenses and debts) will be deleted for good, for everyone in the business.`}
          </Notice>
        )}
        {joined.length > 0 && (
          <Notice tone="warning" title={owned.length ? 'Businesses you work in' : 'This can’t be undone'}>
            {`Your access to ${joined.join(', ')} ends. What you recorded stays with the business, without your name or email.`}
          </Notice>
        )}

        <Text variant="body" tone="muted">
          Your name, email and sign-in are deleted too. You can start again later with a new account.
        </Text>

        <Field
          label="Type DELETE to confirm"
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={10}
          returnKeyType="done"
        />

        {error && <Notice tone="error" title={error} />}

        <Button label="Delete my account" icon={Trash} variant="danger" size="large" disabled={!confirmed} loading={deleting} onPress={deleteAccount} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[4] },
});
