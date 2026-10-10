import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { getProduct, productHistory, setArchived, type ProductHistoryItem } from '@/features/products/api';
import { StockBadge } from '@/features/products/StockBadge';
import { formatWhen } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { formatQuantity, unitMargin } from '@/lib/stock';
import { useLoader } from '@/lib/useLoader';
import { space } from '@/theme/tokens';
import { Button, Card, IconButton, Money, Notice, Row, Screen, ScreenHeader, StateView, Text } from '@/ui';
import { Package, PencilSimple, Scales, WifiSlash } from '@/ui/icons';

const historyLabel = (h: ProductHistoryItem) => {
  const base =
    h.kind === 'sale'
      ? 'Sold'
      : h.kind === 'stock_purchase'
        ? 'Stock bought'
        : h.reason === 'opening_stock'
          ? 'Opening stock'
          : h.reason === 'damaged'
            ? 'Damaged'
            : h.reason === 'lost'
              ? 'Lost'
              : h.reason === 'returned'
                ? 'Returned'
                : 'Count corrected';
  return h.isCorrection ? `Corrected: ${base.toLowerCase()}` : base;
};

export default function ProductDetail() {
  const { id, added } = useLocalSearchParams<{ id: string; added?: string }>();
  const business = useCurrentBusiness();
  const canManage = can(business, 'products.manage');
  const canSeeCost = can(business, 'products.view_cost');
  const { status, data, error, reload, refreshing, refresh } = useLoader(
    async () => ({ product: await getProduct(id), history: await productHistory(id) }),
    [id],
  );
  const currency = business.currencyCode;
  const product = data?.product;

  const header = (
    <ScreenHeader
      right={product && canManage && !product.archivedAt ? <IconButton icon={PencilSimple} label="Edit product" onPress={() => router.push({ pathname: '/product/[id]/edit', params: { id } })} /> : undefined}
    />
  );

  if (status === 'loading') {
    return (
      <Screen header={header}>
        <ActivityIndicator style={styles.loading} />
      </Screen>
    );
  }
  if (status === 'error' || !data) {
    return (
      <Screen header={header}>
        <StateView icon={WifiSlash} tone="error" title="Couldn’t load this product" body={error ?? undefined} action={{ label: 'Try again', onPress: reload }} />
      </Screen>
    );
  }
  if (!product) {
    return (
      <Screen header={header}>
        <StateView icon={Package} title="Product not found" body="It may have been removed, or it belongs to another business." />
      </Screen>
    );
  }

  const margin = unitMargin(product.sellingPrice, product.unitCost);

  return (
    <Screen header={header} refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.stack}>
        {added === '1' && <Notice tone="success" title={`${product.name} added`} />}
        {product.archivedAt && (
          <Notice
            tone="warning"
            title="This product is archived"
            action={canManage ? <Button label="Bring it back" variant="secondary" onPress={async () => { await setArchived(product.id, false); reload(); }} /> : undefined}
          >
            It’s hidden from your stock list and can’t be sold. Its history is kept.
          </Notice>
        )}

        <View style={styles.hero}>
          <Text variant="title" accessibilityRole="header">
            {product.name}
          </Text>
          {(product.category || product.sku) && (
            <Text variant="caption" tone="muted">
              {[product.category, product.sku].filter(Boolean).join(' · ')}
            </Text>
          )}
          <View style={styles.stockRow}>
            {product.trackStock ? (
              <Text variant="figureHero" accessibilityLabel={`${formatQuantity(product.stock)} in stock`}>
                {formatQuantity(product.stock)}
              </Text>
            ) : null}
            <StockBadge {...product} wording="status" />
          </View>
          {product.trackStock && product.lowStockThreshold != null && (
            <Text variant="caption" tone="muted">
              Clario warns you at {formatQuantity(product.lowStockThreshold)} left.
            </Text>
          )}
        </View>

        {!product.archivedAt && (can(business, 'purchases.record') || can(business, 'stock.adjust')) && product.trackStock && (
          <View style={styles.actions}>
            {can(business, 'purchases.record') && (
              <View style={styles.flex}>
                <Button label="Stock in" icon={Package} fill onPress={() => router.push({ pathname: '/product/[id]/stock-in', params: { id } })} />
              </View>
            )}
            {can(business, 'stock.adjust') && (
              <View style={styles.flex}>
                <Button label="Correct count" icon={Scales} variant="secondary" fill onPress={() => router.push({ pathname: '/product/[id]/adjust', params: { id } })} />
              </View>
            )}
          </View>
        )}

        <Card title={canSeeCost ? 'Price and profit' : 'Price'}>
          <Row title="You sell one for" trailing={<Money minor={product.sellingPrice} currency={currency} />} />
          {canSeeCost && (
            <Row
              divider
              title="You pay for one"
              detail={product.unitCost == null ? 'Not set yet: add it so Clario can work out profit' : 'Average of what you’ve paid'}
              trailing={product.unitCost == null ? <Text variant="figure" tone="faint">—</Text> : <Money minor={product.unitCost} currency={currency} />}
            />
          )}
          {canSeeCost && margin && (
            <Row
              divider
              title={margin.amount >= 0 ? 'You make on each one' : 'You lose on each one'}
              trailing={
                <Text variant="figure" tone={margin.amount >= 0 ? 'gain' : 'loss'}>
                  {formatMoney(Math.abs(margin.amount), currency)}
                  {margin.percent != null ? ` (${Math.abs(margin.percent)}%)` : ''}
                </Text>
              }
            />
          )}
        </Card>

        <Card title="History">
          {data.history.length === 0 ? (
            <Text variant="body" tone="muted" style={styles.empty}>
              Nothing yet. Sales, stock you buy and count corrections appear here.
            </Text>
          ) : (
            data.history.map((h, i) => (
              <Row
                key={h.id}
                divider={i > 0}
                title={historyLabel(h)}
                detail={formatWhen(new Date(h.occurredAt))}
                trailing={
                  h.stockChange !== 0 ? (
                    <Text variant="figure" tone={h.stockChange > 0 ? 'gain' : 'ink'}>
                      {h.stockChange > 0 ? '+' : '−'}
                      {formatQuantity(Math.abs(h.stockChange))}
                    </Text>
                  ) : undefined
                }
                trailingDetail={h.kind === 'sale' || h.kind === 'stock_purchase' ? formatMoney(Math.abs(h.lineTotal), currency) : undefined}
              />
            ))
          )}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[4] },
  loading: { marginTop: space[10] },
  hero: { gap: space[1] },
  stockRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginTop: space[2] },
  actions: { flexDirection: 'row', gap: space[3] },
  flex: { flex: 1 },
  empty: { paddingVertical: space[3] },
});
