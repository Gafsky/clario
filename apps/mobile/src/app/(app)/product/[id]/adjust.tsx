import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { ApiError, getProduct, newId, recordAdjustment, type AdjustmentReason } from '@/features/products/api';
import { formatQuantity, parseQuantity } from '@/lib/stock';
import { useLoader } from '@/lib/useLoader';
import { space } from '@/theme/tokens';
import { Button, Choice, Field, Notice, Screen, ScreenHeader, StateView, Text } from '@/ui';
import { LockSimple, Package, WifiSlash } from '@/ui/icons';

const reasons: { value: AdjustmentReason; label: string; detail: string }[] = [
  { value: 'count_correction', label: 'I counted again', detail: 'The number in Clario was wrong' },
  { value: 'damaged', label: 'Damaged', detail: 'Broken, spoilt or expired' },
  { value: 'lost', label: 'Lost or stolen', detail: 'It’s gone and wasn’t sold' },
  { value: 'returned', label: 'Returned to stock', detail: 'A customer brought it back' },
  { value: 'other', label: 'Something else', detail: 'Add a note below' },
];

// Correct the stock count to what's actually on the shelf. Recorded as an
// adjustment in the history, never by overwriting the number.
export default function AdjustStock() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const business = useCurrentBusiness();
  const { status, data: product, error: loadError, reload } = useLoader(() => getProduct(id), [id]);
  const entryId = useRef(newId()).current;
  const [counted, setCounted] = useState('');
  const [reason, setReason] = useState<AdjustmentReason>('count_correction');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const header = <ScreenHeader title="Correct stock count" kind="close" />;

  if (!can(business, 'stock.adjust')) {
    return <Screen header={header}><StateView icon={LockSimple} title="Only the owner or a manager can correct stock" /></Screen>;
  }
  if (status === 'loading') return <Screen header={header}><ActivityIndicator style={styles.loading} /></Screen>;
  if (status === 'error') return <Screen header={header}><StateView icon={WifiSlash} tone="error" title="Couldn’t load this product" body={loadError ?? undefined} action={{ label: 'Try again', onPress: reload }} /></Screen>;
  if (!product) return <Screen header={header}><StateView icon={Package} title="Product not found" /></Screen>;

  const actual = parseQuantity(counted);
  const change = actual == null ? null : Math.round((actual - product.stock) * 1000) / 1000;

  const save = async () => {
    if (change == null || change === 0) return;
    setSaving(true);
    setError(null);
    try {
      await recordAdjustment(business.id, entryId, product.id, change, reason, note.trim() || null);
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t save. Please try again.');
      setSaving(false);
    }
  };

  return (
    <Screen
      header={header}
      footer={
        <View style={styles.footer}>
          {error && <Notice tone="error" title={error} />}
          <Button
            label={change == null || change === 0 ? 'Enter the new count' : `Save · ${change > 0 ? '+' : '−'}${formatQuantity(Math.abs(change))}`}
            size="large"
            fill
            loading={saving}
            disabled={change == null || change === 0}
            onPress={save}
          />
        </View>
      }
    >
      <View style={styles.stack}>
        <View style={styles.intro}>
          <Text variant="title">{product.name}</Text>
          <Text variant="body" tone="muted">
            Clario has {formatQuantity(product.stock)} in stock.
          </Text>
        </View>
        <Field
          label="How many do you actually have?"
          placeholder={formatQuantity(product.stock)}
          value={counted}
          onChangeText={setCounted}
          keyboardType="decimal-pad"
          inputMode="decimal"
          autoFocus
          error={counted !== '' && actual == null ? 'Enter a number, like 8 or 2.5' : null}
          helper={
            change == null
              ? undefined
              : change === 0
                ? 'That matches what Clario has, nothing to change.'
                : `That’s ${formatQuantity(Math.abs(change))} ${change > 0 ? 'more' : 'fewer'} than Clario has.`
          }
        />
        <View style={styles.choices} accessibilityRole="radiogroup">
          <Text variant="label" tone="muted">
            Why is it different?
          </Text>
          {reasons.map((r) => (
            <Choice key={r.value} label={r.label} detail={r.detail} selected={reason === r.value} onPress={() => setReason(r.value)} />
          ))}
        </View>
        <Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={500} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space[10] },
  stack: { gap: space[5] },
  intro: { gap: space[1] },
  choices: { gap: space[2] },
  footer: { gap: space[2] },
});
