import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { DebtError, getDebt, updateDebt, type Debt } from '@/features/debts/api';
import { DueChoice } from '@/features/debts/DueChoice';
import { useLoader } from '@/lib/useLoader';
import { space } from '@/theme/tokens';
import { Button, Field, Notice, Screen, ScreenHeader, StateView, Text } from '@/ui';
import { HandCoins, LockSimple, WifiSlash } from '@/ui/icons';

export default function EditDebt() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const business = useCurrentBusiness();
  const { status, data, error, reload } = useLoader(() => getDebt(id), [id]);
  const header = <ScreenHeader title="Edit debt" kind="close" />;
  if (!can(business, 'debts.record')) return <Screen header={header}><StateView icon={LockSimple} title="You can’t edit debts in this business" /></Screen>;
  if (status === 'loading') return <Screen header={header}><ActivityIndicator style={styles.loading} /></Screen>;
  if (status === 'error') return <Screen header={header}><StateView icon={WifiSlash} tone="error" title="Couldn’t load this debt" body={error ?? undefined} action={{ label: 'Try again', onPress: reload }} /></Screen>;
  if (!data) return <Screen header={header}><StateView icon={HandCoins} title="Debt not found" /></Screen>;
  return <EditForm debt={data.debt} header={header} />;
}

function EditForm({ debt, header }: { debt: Debt; header: React.ReactNode }) {
  const [name, setName] = useState(debt.debtorName);
  const [dueOn, setDueOn] = useState<string | null>(debt.dueOn);
  const [reason, setReason] = useState(debt.reason ?? '');
  const [notes, setNotes] = useState(debt.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await updateDebt(debt.id, { debtorName: name.trim(), dueOn, reason: reason.trim() || null, notes: notes.trim() || null });
      router.back();
    } catch (e) {
      setError(e instanceof DebtError ? e.message : 'Couldn’t save your changes. Please try again.');
      setSaving(false);
    }
  };

  return (
    <Screen
      header={header}
      footer={
        <View style={styles.footer}>
          {error && <Notice tone="error" title={error} />}
          <Button label={name.trim() ? 'Save changes' : 'Say who owes you'} size="large" fill disabled={!name.trim()} loading={saving} onPress={save} />
        </View>
      }
    >
      <View style={styles.stack}>
        <Field label="Who owes you?" value={name} onChangeText={setName} autoCapitalize="words" maxLength={120} />
        <DueChoice value={dueOn} onChange={setDueOn} label="When should they pay?" />
        <Field label="What for? (optional)" value={reason} onChangeText={setReason} maxLength={300} />
        <Field label="Notes (optional)" value={notes} onChangeText={setNotes} maxLength={1000} />
        <Text variant="caption" tone="muted">
          The amount can’t be changed once saved, so your history stays accurate. If it’s wrong, write this debt off and record a new one.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space[10] },
  stack: { gap: space[5] },
  footer: { gap: space[2] },
});
