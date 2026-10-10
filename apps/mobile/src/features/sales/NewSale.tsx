import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { listProducts, newId, type Product } from '@/features/products/api';
import { StockBadge } from '@/features/products/StockBadge';
import { addToCart, listTotal, overStock, saleProfit, setQuantity, type CartLine } from '@/lib/cart';
import { applyAmountKey, currencies, formatMoney, formatMoneyInputAsTyped, parseMoneyInput, type CurrencyCode } from '@/lib/money';
import { formatQuantity } from '@/lib/stock';
import { useLoader } from '@/lib/useLoader';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Card, Field, Keypad, Notice, Row, Screen, ScreenHeader, SearchField, StateView, Stepper, Text, Tile } from '@/ui';
import { LockSimple, Package, Tag, WifiSlash } from '@/ui/icons';
import { recordSale, SalesError } from './api';

const toRaw = (minor: number, code: CurrencyCode) => formatMoney(minor, code, { symbol: false }).replace(/,/g, '');

// Recording a sale: 1) pick what was sold, 2) check quantities and enter what
// the customer actually paid. Stock goes down and profit is worked out from
// each product's buying cost at this moment.
export function NewSale() {
  const business = useCurrentBusiness();
  const { status, data, error, reload } = useLoader(() => listProducts(business.id), [business.id]);
  const [step, setStep] = useState<'pick' | 'review'>('pick');
  const [cart, setCart] = useState<CartLine[]>([]);

  if (!can(business, 'sales.record')) {
    return <Screen header={<ScreenHeader title="New sale" kind="close" />}><StateView icon={LockSimple} title="You can’t record sales in this business" body="Ask the owner to change your role." /></Screen>;
  }
  if (status === 'loading') return <Screen header={<ScreenHeader title="New sale" kind="close" />}><ActivityIndicator style={styles.loading} /></Screen>;
  if (status === 'error' || !data) {
    return <Screen header={<ScreenHeader title="New sale" kind="close" />}><StateView icon={WifiSlash} tone="error" title="Couldn’t load your products" body={error ?? undefined} action={{ label: 'Try again', onPress: reload }} /></Screen>;
  }
  if (data.length === 0) {
    return (
      <Screen header={<ScreenHeader title="New sale" kind="close" />}>
        <StateView
          icon={Package}
          title="Add a product first"
          body="A sale needs something to sell. Add your products with what you paid and your selling price, and Clario works out the profit on every sale."
          action={can(business, 'products.manage') ? { label: 'Add a product', onPress: () => router.replace('/product/new') } : undefined}
        />
      </Screen>
    );
  }

  return step === 'pick' ? (
    <PickItems products={data} cart={cart} setCart={setCart} onContinue={() => setStep('review')} />
  ) : (
    <Review cart={cart} setCart={setCart} onBack={() => setStep('pick')} />
  );
}

function PickItems({ products, cart, setCart, onContinue }: { products: Product[]; cart: CartLine[]; setCart: (c: CartLine[]) => void; onContinue: () => void }) {
  const business = useCurrentBusiness();
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => !q || [p.name, p.category, p.sku].some((v) => v?.toLowerCase().includes(q)));
  }, [products, query]);
  const count = cart.reduce((n, l) => n + l.quantity, 0);

  return (
    <Screen
      header={<ScreenHeader title="What did you sell?" kind="close" />}
      footer={
        cart.length > 0 ? (
          <Button
            label={`Continue · ${formatQuantity(count)} ${count === 1 ? 'item' : 'items'} · ${formatMoney(listTotal(cart), business.currencyCode)}`}
            size="large"
            fill
            onPress={onContinue}
          />
        ) : (
          <Text variant="caption" tone="muted" align="center">
            Tap what you sold. Tap again to add another.
          </Text>
        )
      }
    >
      <View style={styles.stack}>
        <SearchField value={query} onChangeText={setQuery} placeholder="Search products" />
        <Card>
          {shown.length === 0 ? (
            <Text variant="body" tone="muted" style={styles.none}>
              Nothing matches “{query.trim()}”.
            </Text>
          ) : (
            shown.map((p, i) => {
              const inCart = cart.find((l) => l.productId === p.id)?.quantity ?? 0;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setCart(addToCart(cart, { productId: p.id, name: p.name, unitPrice: p.sellingPrice, unitCost: p.unitCost, stock: p.stock, trackStock: p.trackStock }));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.name}, ${formatMoney(p.sellingPrice, business.currencyCode)}${inCart ? `, ${inCart} added` : ''}`}
                  accessibilityHint="Adds one to the sale"
                  style={({ pressed }) => pressed && { opacity: 0.6 }}
                >
                  <Row
                    divider={i > 0}
                    leading={
                      inCart > 0 ? (
                        <View style={[styles.count, { backgroundColor: colors.brand }]}>
                          <Text variant="labelStrong" tone="onBrand">
                            {formatQuantity(inCart)}
                          </Text>
                        </View>
                      ) : (
                        <Tile icon={Tag} />
                      )
                    }
                    title={p.name}
                    detail={formatMoney(p.sellingPrice, business.currencyCode)}
                    trailing={<StockBadge {...p} />}
                  />
                </Pressable>
              );
            })
          )}
        </Card>
      </View>
    </Screen>
  );
}

function Review({ cart, setCart, onBack }: { cart: CartLine[]; setCart: (c: CartLine[]) => void; onBack: () => void }) {
  const business = useCurrentBusiness();
  const { colors } = useTheme();
  const compact = useWindowDimensions().height < 700;
  const currency = business.currencyCode;
  const canSeeProfit = can(business, 'finance.view_profit') && can(business, 'products.view_cost');
  const entryId = useRef(newId()).current; // one id per sale: retries can't record it twice
  const usual = listTotal(cart);
  const [raw, setRaw] = useState(toRaw(usual, currency));
  const [edited, setEdited] = useState(false);
  const [customer, setCustomer] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = parseMoneyInput(raw, currency);
  const result = amount != null ? saleProfit(cart, amount) : null;
  const short = overStock(cart);

  const changeQty = (productId: string, q: number) => {
    const next = setQuantity(cart, productId, q);
    if (next.length === 0) {
      setCart(next);
      onBack();
      return;
    }
    setCart(next);
    // Until the person types their own amount, follow the usual prices.
    if (!edited) setRaw(toRaw(listTotal(next), currency));
  };

  const save = async () => {
    if (!amount) return;
    setSaving(true);
    setError(null);
    try {
      await recordSale(business.id, entryId, cart, amount, customer.trim() || null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.replace({ pathname: '/entry/[id]', params: { id: entryId, saved: '1' } });
    } catch (e) {
      setError(e instanceof SalesError ? e.message : 'Couldn’t record the sale. Please try again.');
      setSaving(false);
    }
  };

  return (
    <Screen
      header={<ScreenHeader title="Check and record" kind="back" onLeave={onBack} />}
      footer={
        <View style={styles.footer}>
          {error && <Notice tone="error" title={error} />}
          <Keypad
            compact={compact}
            extraKey={currencies[currency].wholeUnitPrices ? '00' : '.'}
            onKey={(key) => {
              setEdited(true);
              setRaw((r) => applyAmountKey(r, key, currency));
            }}
          />
          <Button label={amount ? `Record sale · ${formatMoney(amount, currency)}` : 'Enter what the customer paid'} size="large" fill disabled={!amount} loading={saving} onPress={save} />
        </View>
      }
    >
      <View style={styles.stack}>
        <Card>
          {cart.map((l, i) => (
            <View key={l.productId} style={[styles.line, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.ruleStrong }]}>
              <View style={styles.flex}>
                <Text variant="bodyStrong" numberOfLines={2}>
                  {l.name}
                </Text>
                <Text variant="caption" tone="muted">
                  {formatMoney(l.unitPrice, currency)} each{l.trackStock ? ` · ${formatQuantity(l.stock)} in stock` : ''}
                </Text>
              </View>
              <Stepper label={`How many ${l.name}`} size="small" value={l.quantity} min={0} max={99999} onChange={(q) => changeQty(l.productId, q)} />
            </View>
          ))}
        </Card>

        {short.length > 0 && (
          <Notice tone="warning" title={
              short.length > 1
                ? 'Some items are more than Clario has in stock'
                : short[0].stock <= 0
                  ? `${short[0].name} is out of stock in Clario`
                  : `Clario only has ${formatQuantity(short[0].stock)} of ${short[0].name} in stock`
            }>
            You can still record it. Stock will show below zero until you record the stock you bought or correct the count.
          </Notice>
        )}

        <View style={styles.amount} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Amount received: ${amount ? formatMoney(amount, currency) : 'none yet'}`}>
          <Text variant="label" tone="muted">
            Amount received
          </Text>
          <Text variant={compact ? 'figureHero' : 'figureEntry'} tone={amount ? 'ink' : 'faint'} numberOfLines={1} adjustsFontSizeToFit>
            {currencies[currency].symbol}
            {raw ? formatMoneyInputAsTyped(raw, currency) : '0'}
          </Text>
          {canSeeProfit && result && amount ? (
            <View style={[styles.pill, { backgroundColor: result.profit >= 0 ? colors.gainSoft : colors.lossSoft }]}>
              <Text variant="labelStrong" tone={result.profit >= 0 ? 'gain' : 'loss'}>
                {result.profit > 0 ? `${formatMoney(result.profit, currency)} profit` : result.profit < 0 ? `${formatMoney(-result.profit, currency)} loss` : 'No profit, no loss'}
                {result.itemsWithoutCost > 0 ? ' · some costs unknown' : ''}
              </Text>
            </View>
          ) : null}
          {amount != null && edited && amount !== usual && (
            <Text variant="caption" tone="muted">
              {amount < usual ? `${formatMoney(usual - amount, currency)} below` : `${formatMoney(amount - usual, currency)} above`} your usual prices ({formatMoney(usual, currency)})
            </Text>
          )}
        </View>

        <Field label="Customer (optional)" placeholder="e.g. Mama Tunde" value={customer} onChangeText={setCustomer} autoCapitalize="words" maxLength={120} returnKeyType="done" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space[10] },
  stack: { gap: space[4] },
  none: { paddingVertical: space[3] },
  count: { width: 38, height: 38, borderRadius: radius.tile, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3] },
  flex: { flex: 1, gap: 2 },
  amount: { alignItems: 'center', gap: space[2], marginVertical: space[2] },
  pill: { borderRadius: radius.pill, paddingHorizontal: space[3], paddingVertical: space[1] },
  footer: { gap: space[2] },
});
