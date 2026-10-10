import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { ApiError, getProduct, newId, recordStockPurchase } from '@/features/products/api';
import { formatMoney } from '@/lib/money';
import { formatQuantity, parseQuantity } from '@/lib/stock';
import { useLoader } from '@/lib/useLoader';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { AmountField, Button, Field, Notice, Row, Screen, ScreenHeader, StateView, Text, Tile } from '@/ui';
import { LockSimple, Package, WifiSlash } from '@/ui/icons';

// Record stock you bought: how many and what you paid in total. Stock goes up
// and the buying cost becomes the average of what you've paid.
export default function StockIn() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const business = useCurrentBusiness();
  const { colors } = useTheme();
  const { status, data: product, error: loadError, reload } = useLoader(() => getProduct(id), [id]);
  const entryId = useRef(newId()).current;
  const [qty, setQty] = useState('');
  const [total, setTotal] = useState<number | null>(null);
  const [supplier, setSupplier] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const header = <ScreenHeader title="Stock in" kind="close" />;

  if (!can(business, 'purchases.record')) {
    return <Screen header={header}><StateView icon={LockSimple} title="Only the owner or a manager can record stock bought" /></Screen>;
  }
  if (status === 'loading') return <Screen header={header}><ActivityIndicator style={styles.loading} /></Screen>;
  if (status === 'error') return <Screen header={header}><StateView icon={WifiSlash} tone="error" title="Couldn’t load this product" body={loadError ?? undefined} action={{ label: 'Try again', onPress: reload }} /></Screen>;
  if (!product) return <Screen header={header}><StateView icon={Package} title="Product not found" /></Screen>;

  const quantity = parseQuantity(qty, { allowZero: false });
  const each = quantity && total != null ? Math.round(total / quantity) : null;
  const errors = {
    qty: quantity == null ? 'How many did you buy? For example 10 or 2.5' : null,
    total: total == null ? 'What did you pay in total?' : null,
  };

  const save = async () => {
    if (errors.qty || errors.total) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await recordStockPurchase(business.id, entryId, product.id, quantity!, total!, supplier.trim() || null);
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
          <Button label="Save stock in" size="large" fill loading={saving} onPress={save} />
        </View>
      }
    >
      <View style={styles.stack}>
        <View style={[styles.product, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          <Row leading={<Tile icon={Package} />} title={product.name} detail={`${formatQuantity(product.stock)} in stock now`} />
        </View>
        <Field
          label="How many did you buy?"
          placeholder="e.g. 10"
          value={qty}
          onChangeText={setQty}
          keyboardType="decimal-pad"
          inputMode="decimal"
          autoFocus
          error={showErrors ? errors.qty : null}
        />
        <AmountField
          label="Total you paid"
          currency={business.currencyCode}
          valueMinor={total}
          onChangeMinor={setTotal}
          error={showErrors ? errors.total : null}
          helper={each != null ? `That’s ${formatMoney(each, business.currencyCode)} each.` : 'For all of them together, including delivery if you paid it to the supplier.'}
        />
        <Field label="Supplier (optional)" placeholder="e.g. Balogun market" value={supplier} onChangeText={setSupplier} maxLength={120} autoCapitalize="words" />
        {quantity != null && (
          <Text variant="caption" tone="muted">
            Stock goes from {formatQuantity(product.stock)} to {formatQuantity(product.stock + quantity)}. Clario updates the buying cost to the average of what you’ve paid.
          </Text>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space[10] },
  stack: { gap: space[5] },
  product: { borderRadius: radius.tile + 2, borderWidth: 1, paddingHorizontal: space[3] },
  footer: { gap: space[2] },
});
