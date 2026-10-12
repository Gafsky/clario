import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { newId } from '@/features/products/api';
import { occurredAt } from '@/lib/dates';
import { addDays, toDay } from '@/lib/debts';
import { applyAmountKey, currencies, formatMoney, formatMoneyInputAsTyped, parseMoneyInput } from '@/lib/money';
import { space } from '@/theme/tokens';
import { Button, Field, Keypad, Notice, Screen, ScreenHeader, Segmented, StateView, Text } from '@/ui';
import { LockSimple } from '@/ui/icons';
import { createDebt, DebtError } from './api';
import { DueChoice } from './DueChoice';

// Someone owes the business money. Only a name and an amount are needed.
export function NewDebt() {
  const business = useCurrentBusiness();
  const compact = useWindowDimensions().height < 700;
  const currency = business.currencyCode;
  const debtId = useRef(newId()).current; // one id per form: retries can't add it twice
  const [name, setName] = useState('');
  const [raw, setRaw] = useState('');
  const [reason, setReason] = useState('');
  const [when, setWhen] = useState<'today' | 'yesterday'>('today');
  const [dueOn, setDueOn] = useState<string | null>(addDays(toDay(new Date()), 7));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!can(business, 'debts.record')) {
    return (
      <Screen header={<ScreenHeader title="New debt" kind="close" />}>
        <StateView icon={LockSimple} title="You can’t record debts in this business" body="Ask the owner to change your role." />
      </Screen>
    );
  }

  const amount = parseMoneyInput(raw, currency);
  const missing = !name.trim() ? 'Say who owes you' : !amount ? 'Enter how much they owe' : null;

  const save = async () => {
    if (missing) return;
    setSaving(true);
    setError(null);
    try {
      await createDebt(business.id, debtId, {
        debtorName: name.trim(),
        amount: amount!,
        incurredOn: toDay(occurredAt(when)),
        dueOn,
        reason: reason.trim() || null,
        notes: notes.trim() || null,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.replace({ pathname: '/debt/[id]', params: { id: debtId, saved: '1' } });
    } catch (e) {
      setError(e instanceof DebtError ? e.message : 'Couldn’t save. Please try again.');
      setSaving(false);
    }
  };

  return (
    <Screen
      header={<ScreenHeader title="New debt" kind="close" />}
      footer={
        <View style={styles.footer}>
          {error && <Notice tone="error" title={error} />}
          <Keypad compact={compact} extraKey={currencies[currency].wholeUnitPrices ? '00' : '.'} onKey={(k) => setRaw((r) => applyAmountKey(r, k, currency))} />
          <Button label={missing ?? `Save debt · ${formatMoney(amount!, currency)}`} size="large" fill disabled={!!missing} loading={saving} onPress={save} />
        </View>
      }
    >
      <View style={styles.stack}>
        <Field label="Who owes you?" placeholder="e.g. John, Mama Tunde" value={name} onChangeText={setName} autoCapitalize="words" maxLength={120} autoFocus />
        <View style={styles.amount} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Amount owed: ${amount ? formatMoney(amount, currency) : 'none yet'}`}>
          <Text variant="label" tone="muted">
            How much?
          </Text>
          <Text variant={compact ? 'figureHero' : 'figureEntry'} tone={amount ? 'ink' : 'faint'} numberOfLines={1} adjustsFontSizeToFit>
            {currencies[currency].symbol}
            {raw ? formatMoneyInputAsTyped(raw, currency) : '0'}
          </Text>
        </View>
        <Field label="What for? (optional)" placeholder="e.g. 2 bags of rice" value={reason} onChangeText={setReason} maxLength={300} />
        <DueChoice value={dueOn} onChange={setDueOn} />
        <View style={styles.group}>
          <Text variant="label" tone="muted">
            When did they take it?
          </Text>
          <Segmented
            options={[
              { value: 'today', label: 'Today' },
              { value: 'yesterday', label: 'Yesterday' },
            ]}
            value={when}
            onChange={setWhen}
            accessibilityLabel="When did they take it?"
          />
        </View>
        <Field label="Notes (optional)" placeholder="e.g. phone number, where they stay" value={notes} onChangeText={setNotes} maxLength={1000} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[5] },
  amount: { alignItems: 'center', gap: space[1] },
  group: { gap: space[2] },
  footer: { gap: space[2] },
});
