import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { recordCreditSale } from '@/features/debts/api';
import { DueChoice } from '@/features/debts/DueChoice';
import { listProducts, newId, type Product } from '@/features/products/api';
import { StockBadge } from '@/features/products/StockBadge';
import { addDays, toDay } from '@/lib/debts';
import { UserFacingError } from '@/lib/errors';
import { addToCart, listTotal, overStock, saleProfit, setQuantity, type CartLine } from '@/lib/cart';
import { applyAmountKey, currencies, formatMoney, formatMoneyInputAsTyped, parseMoneyInput, type CurrencyCode } from '@/lib/money';
import { formatQuantity } from '@/lib/stock';
import { useLoader } from '@/lib/useLoader';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Card, Field, Keypad, Notice, Row, Screen, ScreenHeader, SearchField, Segmented, StateView, Stepper, Text, Tile } from '@/ui';
import { LockSimple, Package, Tag, WifiSlash } from '@/ui/icons';
import { recordSale } from './api';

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
  const compact = useWindowDimensions().height < 760;
  const currency = business.currencyCode;
  const canSeeProfit = can(business, 'finance.view_profit') && can(business, 'products.view_cost');
  const canGiveCredit = can(business, 'debts.record');
  // One id per sale (and per debt): retries can't record either twice.
  const entryId = useRef(newId()).current;
  const debtId = useRef(newId()).current;
  const usual = listTotal(cart);
  const [raw, setRaw] = useState(toRaw(usual, currency));
  const [edited, setEdited] = useState(false);
  const [payment, setPayment] = useState<'full' | 'credit'>('full');
  const [paidRaw, setPaidRaw] = useState('');
  const [active, setActive] = useState<'total' | 'paid'>('total');
  const [customer, setCustomer] = useState('');
  const [dueOn, setDueOn] = useState<string | null>(addDays(toDay(new Date()), 7));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // While the phone keyboard is open (typing the customer's name), the keypad
  // and figures step aside so the name field stays in view.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  const amount = parseMoneyInput(raw, currency);
  const paidNow = paidRaw ? (parseMoneyInput(paidRaw, currency) ?? 0) : 0;
  const owes = amount != null ? amount - paidNow : null;
  const credit = payment === 'credit';
  const result = amount != null ? saleProfit(cart, amount) : null;
  const short = overStock(cart);

  const missing = !amount
    ? 'Enter the sale total'
    : credit && owes != null && owes <= 0
      ? 'They paid everything: choose “Paid in full”'
      : credit && !customer.trim()
        ? 'Say who owes the money'
        : null;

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
    if (missing) return;
    setSaving(true);
    setError(null);
    try {
      if (credit) {
        await recordCreditSale({ businessId: business.id, saleId: entryId, debtId, lines: cart, total: amount!, paidNow, debtorName: customer.trim(), dueOn });
      } else {
        await recordSale(business.id, entryId, cart, amount!, customer.trim() || null);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.replace({ pathname: '/entry/[id]', params: { id: entryId, saved: '1' } });
    } catch (e) {
      setError(e instanceof UserFacingError ? e.message : 'Couldn’t record the sale. Please try again.');
      setSaving(false);
    }
  };

  const figureBox = (which: 'total' | 'paid', label: string, value: string) => {
    const on = active === which;
    return (
      <Pressable
        onPress={() => setActive(which)}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${label}: ${currencies[currency].symbol}${value || '0'}. ${on ? 'Typing here' : 'Tap to type here'}`}
        style={[styles.figureBox, { borderColor: on ? colors.brand : colors.rule, backgroundColor: colors.surface }]}
      >
        <Text variant="label" tone={on ? 'brand' : 'muted'}>
          {label}
        </Text>
        <Text variant="figureLarge" tone={value ? 'ink' : 'faint'} numberOfLines={1} adjustsFontSizeToFit>
          {currencies[currency].symbol}
          {value ? formatMoneyInputAsTyped(value, currency) : '0'}
        </Text>
      </Pressable>
    );
  };

  return (
    <Screen
      header={<ScreenHeader title="Check and record" kind="back" onLeave={onBack} />}
      footer={
        <View style={styles.footer}>
          {error && <Notice tone="error" title={error} />}
          {/* The figure being typed sits on the keypad, so it never scrolls out of sight. */}
          {typing ? null : credit ? (
            <View style={styles.creditBlock} accessibilityLiveRegion="polite">
              <View style={styles.figures}>
                {figureBox('total', 'Sale total', raw)}
                {figureBox('paid', 'Paid now', paidRaw)}
              </View>
              {owes != null && owes > 0 && (
                <View style={[styles.pill, styles.center, { backgroundColor: colors.warnSoft }]}>
                  <Text variant="labelStrong" tone="warn">
                    {formatMoney(owes, currency)} will be owed
                  </Text>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.amount} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Amount received: ${amount ? formatMoney(amount, currency) : 'none yet'}`}>
              <Text variant="label" tone="muted">
                Amount received
              </Text>
              <Text variant={compact ? 'figureHero' : 'figureEntry'} tone={amount ? 'ink' : 'faint'} numberOfLines={1} adjustsFontSizeToFit>
                {currencies[currency].symbol}
                {raw ? formatMoneyInputAsTyped(raw, currency) : '0'}
              </Text>
            </View>
          )}
          {!typing && (
            <Keypad
              compact={compact}
              extraKey={currencies[currency].wholeUnitPrices ? '00' : '.'}
              onKey={(key) => {
                if (credit && active === 'paid') {
                  setPaidRaw((r) => applyAmountKey(r, key, currency));
                } else {
                  setEdited(true);
                  setRaw((r) => applyAmountKey(r, key, currency));
                }
              }}
            />
          )}
          <Button
            label={missing ?? (credit ? `Record sale · ${formatMoney(owes!, currency)} owed` : `Record sale · ${formatMoney(amount!, currency)}`)}
            size="large"
            fill
            disabled={!!missing}
            loading={saving}
            onPress={save}
          />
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
          <Notice
            tone="warning"
            title={
              short.length > 1
                ? 'Some items are more than Clario has in stock'
                : short[0].stock <= 0
                  ? `${short[0].name} is out of stock in Clario`
                  : `Clario only has ${formatQuantity(short[0].stock)} of ${short[0].name} in stock`
            }
          >
            You can still record it. Stock will show below zero until you record the stock you bought or correct the count.
          </Notice>
        )}

        {canGiveCredit && (
          <Segmented
            options={[
              { value: 'full', label: 'Paid in full' },
              { value: 'credit', label: 'Owes some or all' },
            ]}
            value={payment}
            onChange={(p) => {
              setPayment(p);
              setActive(p === 'credit' ? 'paid' : 'total');
            }}
            accessibilityLabel="How did they pay?"
          />
        )}

        {(canSeeProfit && result && amount) || (amount != null && edited && amount !== usual) ? (
          <View style={styles.center}>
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
        ) : null}

        <Field
          label={credit ? 'Who owes it?' : 'Customer (optional)'}
          placeholder="e.g. Mama Tunde"
          value={customer}
          onChangeText={setCustomer}
          autoCapitalize="words"
          maxLength={120}
          returnKeyType="done"
        />
        {credit && <DueChoice value={dueOn} onChange={setDueOn} />}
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
  amount: { alignItems: 'center', gap: space[1] },
  pill: { borderRadius: radius.pill, paddingHorizontal: space[3], paddingVertical: space[1] },
  footer: { gap: space[2] },
  center: { alignItems: 'center', gap: space[2] },
  creditBlock: { gap: space[3] },
  figures: { flexDirection: 'row', gap: space[3] },
  figureBox: { flex: 1, borderWidth: 1.5, borderRadius: radius.button, padding: space[3], gap: space[1] },
});
