import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { DebtError, getDebt, recordPayment } from '@/features/debts/api';
import { newId } from '@/features/products/api';
import { occurredAt } from '@/lib/dates';
import { applyAmountKey, currencies, formatMoney, formatMoneyInputAsTyped, parseMoneyInput } from '@/lib/money';
import { useLoader } from '@/lib/useLoader';
import { space } from '@/theme/tokens';
import { Button, Field, Keypad, Notice, Screen, ScreenHeader, Segmented, StateView, Text } from '@/ui';
import { HandCoins, LockSimple, WifiSlash } from '@/ui/icons';

// Someone paid back some or all of what they owe. Cash in, not a new sale.
export default function PayDebt() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const business = useCurrentBusiness();
  const compact = useWindowDimensions().height < 700;
  const currency = business.currencyCode;
  const { status, data, error: loadError, reload } = useLoader(() => getDebt(id), [id]);
  const entryId = useRef(newId()).current; // one id per payment: retries can't record it twice
  const [raw, setRaw] = useState('');
  const [when, setWhen] = useState<'today' | 'yesterday'>('today');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const header = <ScreenHeader title="Record payment" kind="close" />;

  if (!can(business, 'debts.record')) return <Screen header={header}><StateView icon={LockSimple} title="You can’t record payments in this business" /></Screen>;
  if (status === 'loading') return <Screen header={header}><ActivityIndicator style={styles.loading} /></Screen>;
  if (status === 'error') return <Screen header={header}><StateView icon={WifiSlash} tone="error" title="Couldn’t load this debt" body={loadError ?? undefined} action={{ label: 'Try again', onPress: reload }} /></Screen>;
  if (!data || data.debt.status !== 'open') return <Screen header={header}><StateView icon={HandCoins} title="Nothing to collect" body="This debt is already paid or written off." /></Screen>;

  const { debt } = data;
  const amount = parseMoneyInput(raw, currency);
  const tooMuch = amount != null && amount > debt.balance;
  const toRaw = (minor: number) => formatMoney(minor, currency, { symbol: false }).replace(/,/g, '');

  const save = async () => {
    if (!amount || tooMuch) return;
    setSaving(true);
    setError(null);
    try {
      await recordPayment(entryId, debt.id, amount, occurredAt(when), note.trim() || null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.back();
    } catch (e) {
      setError(e instanceof DebtError ? e.message : 'Couldn’t save. Please try again.');
      setSaving(false);
    }
  };

  return (
    <Screen
      header={header}
      footer={
        <View style={styles.footer}>
          {error && <Notice tone="error" title={error} />}
          <Keypad compact={compact} extraKey={currencies[currency].wholeUnitPrices ? '00' : '.'} onKey={(k) => setRaw((r) => applyAmountKey(r, k, currency))} />
          <Button
            label={!amount ? 'Enter how much they paid' : tooMuch ? `They only owe ${formatMoney(debt.balance, currency)}` : `Record payment · ${formatMoney(amount, currency)}`}
            size="large"
            fill
            disabled={!amount || tooMuch}
            loading={saving}
            onPress={save}
          />
        </View>
      }
    >
      <View style={styles.stack}>
        <Text variant="body" tone="muted">
          {debt.debtorName} owes {formatMoney(debt.balance, currency)}.
        </Text>
        <View style={styles.amount} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Amount paid: ${amount ? formatMoney(amount, currency) : 'none yet'}`}>
          <Text variant={compact ? 'figureHero' : 'figureEntry'} tone={amount ? (tooMuch ? 'loss' : 'ink') : 'faint'} numberOfLines={1} adjustsFontSizeToFit>
            {currencies[currency].symbol}
            {raw ? formatMoneyInputAsTyped(raw, currency) : '0'}
          </Text>
          {amount != null && !tooMuch && amount < debt.balance && (
            <Text variant="caption" tone="muted">
              {formatMoney(debt.balance - amount, currency)} will still be owed
            </Text>
          )}
          {amount === debt.balance && (
            <Text variant="labelStrong" tone="gain">
              This clears the debt
            </Text>
          )}
        </View>
        <View style={styles.leftAlign}>
          <Button label={`Paid everything · ${formatMoney(debt.balance, currency)}`} variant="secondary" onPress={() => setRaw(toRaw(debt.balance))} />
        </View>
        <Segmented
          options={[
            { value: 'today', label: 'Paid today' },
            { value: 'yesterday', label: 'Yesterday' },
          ]}
          value={when}
          onChange={setWhen}
          accessibilityLabel="When did they pay?"
        />
        <Field label="Note (optional)" placeholder="e.g. Bank transfer" value={note} onChangeText={setNote} maxLength={500} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space[10] },
  stack: { gap: space[4] },
  amount: { alignItems: 'center', gap: space[1] },
  leftAlign: { alignItems: 'center' },
  footer: { gap: space[2] },
});
