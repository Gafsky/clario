import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useCurrentBusiness } from '@/business/BusinessProvider';
import { supabase } from '@/lib/supabase';
import { applyAmountKey, currencies, formatMoney, formatMoneyInputAsTyped, parseMoneyInput, type CurrencyCode } from '@/lib/money';
import { SampleChip } from '@/preview/SampleChip';
import { sample } from '@/preview/sample';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, IconButton, Keypad, Notice, Row, Screen, StateView, Stepper, Text, Tile } from '@/ui';
import { HandCoins, Package, Receipt, Tag, WifiSlash, X } from '@/ui/icons';

const comingLater = {
  expense: { title: 'Record an expense', icon: Receipt, body: 'Transport, rent, airtime and other running costs, kept separate from what you pay for stock. This comes in Stage 7.' },
  stock: { title: 'Record stock in', icon: Package, body: 'What you bought, how many and what you paid, so Clario knows your real cost per item. This comes in Stage 5.' },
  debt: { title: 'Record a debt', icon: HandCoins, body: 'Who owes you, how much and when it’s due, with a reminder. No customer profile needed. This comes in Stage 8.' },
} as const;

const toRaw = (minor: number, code: CurrencyCode) => formatMoney(minor, code, { symbol: false }).replace(/,/g, '');

export default function Record() {
  const { kind, preview } = useLocalSearchParams<{ kind?: keyof typeof comingLater; preview?: string }>();
  const later = kind ? comingLater[kind] : undefined;

  const header = (title: string, showSample = false) => (
    <View style={styles.header}>
      <View style={styles.headerTitle}>
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
        {showSample && <SampleChip />}
      </View>
      <IconButton icon={X} label="Close" onPress={() => router.back()} />
    </View>
  );

  if (later) {
    return (
      <Screen header={header(later.title)}>
        <StateView icon={later.icon} title="Coming soon" body={later.body} action={{ label: 'Back to Home', onPress: () => router.back() }} />
      </Screen>
    );
  }
  // The keypad flow with a sample product, opened from the design gallery.
  if (preview === '1') return <RecordSale header={header('New sale', true)} />;
  return <RealSale header={header('New sale')} />;
}

// Real sales are saved from Stage 6. Until then this explains what to do next,
// based on whether the business has any products yet.
function RealSale({ header }: { header: React.ReactNode }) {
  const business = useCurrentBusiness();
  const [products, setProducts] = useState<number | null | 'error'>(null);

  const load = async () => {
    setProducts(null);
    const { count, error } = await supabase
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', business.id)
      .is('archived_at', null);
    setProducts(error ? 'error' : (count ?? 0));
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business.id]);

  return (
    <Screen header={header}>
      {products === null && <ActivityIndicator style={styles.loading} />}
      {products === 'error' && (
        <StateView icon={WifiSlash} tone="error" title="Couldn’t check your products" body="Check your internet connection and try again." action={{ label: 'Try again', onPress: load }} />
      )}
      {products === 0 && (
        <StateView
          icon={Package}
          title="Add a product first"
          body="A sale needs something to sell. Add your products with what you paid and your selling price, and Clario works out the profit on every sale. Adding products comes in Stage 5."
          action={{ label: 'Go to Stock', onPress: () => { router.back(); router.navigate('/stock'); } }}
        />
      )}
      {typeof products === 'number' && products > 0 && (
        <StateView icon={Tag} title="Recording sales is coming" body="Saving sales arrives in Stage 6. Your products are ready for it." action={{ label: 'Back to Home', onPress: () => router.back() }} />
      )}
    </Screen>
  );
}

function RecordSale({ header }: { header: React.ReactNode }) {
  const { colors } = useTheme();
  const compact = useWindowDimensions().height < 700;
  const { product, currency } = sample;
  const [quantity, setQuantity] = useState(1);
  const [raw, setRaw] = useState(toRaw(product.price, currency));
  const [edited, setEdited] = useState(false);
  const [attempted, setAttempted] = useState(false);

  const amount = parseMoneyInput(raw, currency);
  const usual = product.price * quantity;
  const profit = amount == null ? null : amount - product.cost * quantity;

  return (
    <Screen
      header={header}
      footer={
        <View style={styles.footer}>
          {attempted && <Notice tone="info" title="Sample only. Nothing was saved." />}
          <Keypad
            compact={compact}
            extraKey={currencies[currency].wholeUnitPrices ? '00' : '.'}
            onKey={(key) => {
              setEdited(true);
              setAttempted(false);
              setRaw((r) => applyAmountKey(r, key, currency));
            }}
          />
          <Button
            label={amount ? `Record sale · ${formatMoney(amount, currency)}` : 'Enter the amount'}
            size="large"
            fill
            disabled={!amount}
            onPress={() => setAttempted(true)}
          />
        </View>
      }
    >
      <View style={[styles.product, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
        <Row
          leading={<Tile icon={Tag} />}
          title={product.name}
          detail={`${product.stock} in stock · usually ${formatMoney(product.price, currency)}`}
        />
        <View style={[styles.qtyRow, { borderTopColor: colors.rule }]}>
          <Text variant="label" tone="muted">
            Quantity ({product.unit})
          </Text>
          <Stepper
            label="Quantity"
            size="small"
            value={quantity}
            max={999}
            unit={product.unit}
            onChange={(q) => {
              setQuantity(q);
              setAttempted(false);
              // Until the person types their own amount, follow the usual price.
              if (!edited) setRaw(toRaw(product.price * q, currency));
            }}
          />
        </View>
      </View>

      <View style={[styles.amount, compact && styles.amountCompact]} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Amount received: ${amount ? formatMoney(amount, currency) : 'none yet'}`}>
        <Text variant="label" tone="muted">
          Amount received
        </Text>
        <Text variant={compact ? 'figureHero' : 'figureEntry'} tone={amount ? 'ink' : 'faint'} numberOfLines={1} adjustsFontSizeToFit>
          {currencies[currency].symbol}
          {raw ? formatMoneyInputAsTyped(raw, currency) : '0'}
        </Text>
        {profit != null && amount ? (
          <View style={[styles.pill, { backgroundColor: profit >= 0 ? colors.gainSoft : colors.lossSoft }]}>
            <Text variant="labelStrong" tone={profit >= 0 ? 'gain' : 'loss'}>
              {profit > 0
                ? `${formatMoney(profit, currency)} profit`
                : profit < 0
                  ? `${formatMoney(-profit, currency)} loss`
                  : 'No profit, no loss'}
            </Text>
          </View>
        ) : (
          <View style={styles.pillSpace} />
        )}
        {amount != null && amount < usual && edited && (
          <Text variant="caption" tone="muted">
            {formatMoney(usual - amount, currency)} below your usual price
          </Text>
        )}
      </View>

    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space[3], paddingBottom: space[2] },
  headerTitle: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  qtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: space[2] },
  amountCompact: { marginVertical: space[2], gap: space[1] },
  product: { borderRadius: radius.tile + 2, borderWidth: 1, paddingHorizontal: space[3] },
  amount: { alignItems: 'center', gap: space[2], marginVertical: space[6] },
  pill: { borderRadius: radius.pill, paddingHorizontal: space[3], paddingVertical: space[1] },
  pillSpace: { height: 26 },
  loading: { marginTop: space[10] },
  footer: { gap: space[2] },
});
