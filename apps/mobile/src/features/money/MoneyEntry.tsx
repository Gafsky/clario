import { useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { newId } from '@/features/products/api';
import { occurredAt } from '@/lib/dates';
import { applyAmountKey, currencies, formatMoney, formatMoneyInputAsTyped, parseMoneyInput } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Field, Icon, Keypad, Notice, Screen, ScreenHeader, Segmented, StateView, Text } from '@/ui';
import {
  Car,
  DeviceMobile,
  DotsThree,
  HouseLine,
  Lightning,
  LockSimple,
  Megaphone,
  Moped,
  Package,
  Users,
  Wrench,
  type IconProps,
} from '@/ui/icons';
import { expenseCategories, MoneyError, recordMoneyEntry, type ExpenseCategory, type MoneyKind } from './api';

const categoryIcon: Record<ExpenseCategory, React.ComponentType<IconProps>> = {
  transport: Car,
  delivery: Moped,
  packaging: Package,
  electricity: Lightning,
  internet: DeviceMobile,
  rent: HouseLine,
  salaries: Users,
  advertising: Megaphone,
  repairs: Wrench,
  other: DotsThree,
};

const config: Record<
  MoneyKind,
  { title: string; permission: string; explain: string; from?: { label: string; placeholder: string }; button: string; noPermission: string }
> = {
  expense: {
    title: 'New expense',
    permission: 'expenses.record',
    explain: 'Running costs like transport, rent or airtime. They reduce your profit.',
    from: { label: 'Paid to (optional)', placeholder: 'e.g. Danfo driver, NEPA' },
    button: 'Record expense',
    noPermission: 'Only the owner or a manager can record expenses.',
  },
  owner_withdrawal: {
    title: 'Take money out',
    permission: 'withdrawals.record',
    explain: 'Money you take from the business for yourself. It isn’t an expense, so your profit stays the same, but the business has less cash.',
    button: 'Record money taken out',
    noPermission: 'Only the owner can record money taken out.',
  },
  financing_in: {
    title: 'Loan or money received',
    permission: 'financing.record',
    explain: 'Money that comes in but isn’t from selling: a loan, or money you or someone else puts in. It isn’t counted as sales or profit.',
    from: { label: 'From (optional)', placeholder: 'e.g. LAPO, my brother' },
    button: 'Record money received',
    noPermission: 'Only the owner can record loans and money received.',
  },
};

export function MoneyEntry({ kind }: { kind: MoneyKind }) {
  const business = useCurrentBusiness();
  const { colors } = useTheme();
  const compact = useWindowDimensions().height < 700;
  const c = config[kind];
  const currency = business.currencyCode;
  const entryId = useRef(newId()).current; // one id per form: retries can't record it twice
  const [raw, setRaw] = useState('');
  const [when, setWhen] = useState<'today' | 'yesterday'>('today');
  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [from, setFrom] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!can(business, c.permission)) {
    return (
      <Screen header={<ScreenHeader title={c.title} kind="close" />}>
        <StateView icon={LockSimple} title={c.noPermission} body="Ask the owner if you need this." />
      </Screen>
    );
  }

  const amount = parseMoneyInput(raw, currency);
  const missing = !amount ? 'Enter the amount' : kind === 'expense' && !category ? 'Choose what it was for' : null;

  const save = async () => {
    if (missing) return;
    setSaving(true);
    setError(null);
    try {
      await recordMoneyEntry({
        businessId: business.id,
        entryId,
        kind,
        amount: amount!,
        occurredAt: occurredAt(when),
        category: category ?? undefined,
        counterparty: from.trim() || null,
        note: note.trim() || null,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.replace({ pathname: '/entry/[id]', params: { id: entryId, saved: '1' } });
    } catch (e) {
      setError(e instanceof MoneyError ? e.message : 'Couldn’t save. Please try again.');
      setSaving(false);
    }
  };

  return (
    <Screen
      header={<ScreenHeader title={c.title} kind="close" />}
      footer={
        <View style={styles.footer}>
          {error && <Notice tone="error" title={error} />}
          <Keypad compact={compact} extraKey={currencies[currency].wholeUnitPrices ? '00' : '.'} onKey={(k) => setRaw((r) => applyAmountKey(r, k, currency))} />
          <Button label={missing ?? `${c.button} · ${formatMoney(amount!, currency)}`} size="large" fill disabled={!!missing} loading={saving} onPress={save} />
        </View>
      }
    >
      <View style={styles.stack}>
        <Text variant="body" tone="muted">
          {c.explain}
        </Text>

        <View style={styles.amount} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Amount: ${amount ? formatMoney(amount, currency) : 'none yet'}`}>
          <Text variant={compact ? 'figureHero' : 'figureEntry'} tone={amount ? 'ink' : 'faint'} numberOfLines={1} adjustsFontSizeToFit>
            {currencies[currency].symbol}
            {raw ? formatMoneyInputAsTyped(raw, currency) : '0'}
          </Text>
        </View>

        <Segmented
          options={[
            { value: 'today', label: 'Today' },
            { value: 'yesterday', label: 'Yesterday' },
          ]}
          value={when}
          onChange={setWhen}
          accessibilityLabel="When"
        />

        {kind === 'expense' && (
          <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel="What was it for?">
            <Text variant="label" tone="muted">
              What was it for?
            </Text>
            <View style={styles.chips}>
              {expenseCategories.map((cat) => {
                const on = category === cat.key;
                return (
                  <Pressable
                    key={cat.key}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setCategory(cat.key);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={cat.label}
                    style={({ pressed }) => [
                      styles.chip,
                      { backgroundColor: on ? colors.brand : colors.surface, borderColor: on ? colors.brand : colors.rule },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Icon as={categoryIcon[cat.key]} size={16} color={on ? 'onBrand' : 'ink'} />
                    <Text variant="labelStrong" tone={on ? 'onBrand' : 'ink'}>
                      {cat.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {c.from && <Field label={c.from.label} placeholder={c.from.placeholder} value={from} onChangeText={setFrom} maxLength={120} autoCapitalize="words" />}
        <Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={500} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[4] },
  amount: { alignItems: 'center', paddingVertical: space[1] },
  group: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1.5],
    minHeight: 44,
    paddingHorizontal: space[3],
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  footer: { gap: space[2] },
});
