import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { formatMoney, type CurrencyCode } from '@/lib/money';
import { formatQuantity, parseQuantity, unitMargin } from '@/lib/stock';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { AmountField, Button, Field, Text } from '@/ui';
import type { Product, ProductInput } from './api';

type Props = {
  mode: 'create' | 'edit';
  product?: Product;
  currency: CurrencyCode;
  canSeeCost: boolean;
  saving: boolean;
  onSubmit: (input: ProductInput & { openingQuantity: number }) => void;
};

// Returns the form fields and its submit action separately, so the screen can
// dock the save button in its footer, within thumb reach.
export function useProductForm({ mode, product, currency, canSeeCost, saving, onSubmit }: Props) {
  const { colors } = useTheme();
  const [name, setName] = useState(product?.name ?? '');
  const [price, setPrice] = useState<number | null>(product?.sellingPrice ?? null);
  const [cost, setCost] = useState<number | null>(product?.unitCost ?? null);
  const [trackStock, setTrackStock] = useState(product?.trackStock ?? true);
  const [opening, setOpening] = useState('');
  const [low, setLow] = useState(product?.lowStockThreshold != null ? formatQuantity(product.lowStockThreshold) : '');
  const [more, setMore] = useState(!!(product?.category || product?.sku || product?.notes));
  const [category, setCategory] = useState(product?.category ?? '');
  const [sku, setSku] = useState(product?.sku ?? '');
  const [notes, setNotes] = useState(product?.notes ?? '');
  const [showErrors, setShowErrors] = useState(false);

  const openingQty = opening.trim() === '' ? 0 : parseQuantity(opening);
  const lowQty = low.trim() === '' ? null : parseQuantity(low);
  const errors = {
    name: name.trim() === '' ? 'Give the product a name' : null,
    price: price == null || price <= 0 ? 'Enter what you sell one for' : null,
    opening: openingQty == null ? 'Enter a number, like 12 or 2.5' : null,
    low: low.trim() !== '' && lowQty == null ? 'Enter a number, like 3' : null,
  };
  const valid = !Object.values(errors).some(Boolean);
  const margin = price != null ? unitMargin(price, cost) : null;

  const submit = () => {
    if (!valid || saving) {
      setShowErrors(true);
      return;
    }
    onSubmit({
      name: name.trim(),
      sellingPrice: price!,
      unitCost: canSeeCost ? cost : (product?.unitCost ?? null),
      category: category.trim() || null,
      sku: sku.trim() || null,
      trackStock,
      lowStockThreshold: trackStock ? lowQty : null,
      notes: notes.trim() || null,
      openingQuantity: openingQty ?? 0,
    });
  };
  const err = (e: string | null) => (showErrors ? e : null);

  const form = (
      <View style={styles.stack}>
        <Field label="Product name" placeholder="e.g. Plain shirt" value={name} onChangeText={setName} autoCapitalize="sentences" maxLength={120} error={err(errors.name)} />

        <AmountField label="Selling price (for one)" currency={currency} valueMinor={price} onChangeMinor={setPrice} large={false} error={err(errors.price)} />

        {canSeeCost && (
          <AmountField
            label="Buying cost (for one)"
            currency={currency}
            valueMinor={cost}
            onChangeMinor={setCost}
            large={false}
            helper={
              mode === 'edit' && product?.unitCost != null
                ? 'Corrects the cost from now on. Past sales keep the cost they were recorded with.'
                : 'What you pay your supplier for one. Clario uses it to work out your profit.'
            }
          />
        )}

        {canSeeCost && price != null && price > 0 && (
          <View style={[styles.margin, { backgroundColor: margin == null ? colors.sunken : margin.amount >= 0 ? colors.gainSoft : colors.lossSoft }]} accessibilityLiveRegion="polite">
            <Text variant="labelStrong" tone={margin == null ? 'muted' : margin.amount >= 0 ? 'gain' : 'loss'}>
              {margin == null
                ? 'Add the buying cost to see your profit on each one.'
                : margin.amount >= 0
                  ? `You make ${formatMoney(margin.amount, currency)}${margin.percent != null ? ` (${margin.percent}%)` : ''} on each one.`
                  : `You lose ${formatMoney(-margin.amount, currency)} on each one at this price.`}
            </Text>
          </View>
        )}

        <View style={[styles.toggle, { borderColor: colors.rule, backgroundColor: colors.surface }]}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">Count stock</Text>
            <Text variant="caption" tone="muted">
              Turn off for things you don’t count, like services.
            </Text>
          </View>
          <Switch
            value={trackStock}
            onValueChange={setTrackStock}
            trackColor={{ true: colors.brand, false: colors.ruleStrong }}
            thumbColor={colors.surface}
            accessibilityLabel="Count stock"
          />
        </View>

        {trackStock && mode === 'create' && (
          <Field
            label="How many do you have now?"
            placeholder="0"
            value={opening}
            onChangeText={setOpening}
            keyboardType="decimal-pad"
            inputMode="decimal"
            error={err(errors.opening)}
            helper="Leave empty if you have none yet. You can add stock later."
          />
        )}

        {trackStock && (
          <Field
            label="Warn me when stock falls to (optional)"
            placeholder="e.g. 3"
            value={low}
            onChangeText={setLow}
            keyboardType="decimal-pad"
            inputMode="decimal"
            error={err(errors.low)}
            helper="Clario shows it under “Needs attention” on Home."
          />
        )}

        {more ? (
          <>
            <Field label="Category (optional)" placeholder="e.g. Clothing" value={category} onChangeText={setCategory} maxLength={60} autoCapitalize="sentences" />
            <Field label="Code or SKU (optional)" placeholder="e.g. SHIRT-01" value={sku} onChangeText={setSku} maxLength={60} autoCapitalize="characters" autoCorrect={false} />
            <Field label="Notes (optional)" value={notes} onChangeText={setNotes} maxLength={1000} multiline />
          </>
        ) : (
          <View style={styles.moreRow}>
            <Button label="Add category, code or notes" variant="quiet" onPress={() => setMore(true)} />
          </View>
        )}
      </View>
  );

  return { form, submit, valid };
}

const styles = StyleSheet.create({
  stack: { gap: space[5] },
  flex: { flex: 1, gap: 2 },
  margin: { borderRadius: radius.tile, paddingHorizontal: space[4], paddingVertical: space[3], marginTop: -space[2] },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space[3], borderWidth: 1, borderRadius: radius.tile + 2, padding: space[4] },
  moreRow: { alignItems: 'flex-start', marginLeft: -space[3] },
});
