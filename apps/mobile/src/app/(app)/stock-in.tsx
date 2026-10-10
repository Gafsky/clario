import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { listProducts } from '@/features/products/api';
import { StockBadge } from '@/features/products/StockBadge';
import { useLoader } from '@/lib/useLoader';
import { space } from '@/theme/tokens';
import { Card, Row, Screen, ScreenHeader, SearchField, StateView, Text, Tile } from '@/ui';
import { LockSimple, Package, WifiSlash } from '@/ui/icons';

// "Stock in" from Home: pick which product you bought, then enter the details.
export default function PickProductForStockIn() {
  const business = useCurrentBusiness();
  const { status, data, error, reload } = useLoader(() => listProducts(business.id), [business.id]);
  const [query, setQuery] = useState('');
  const header = <ScreenHeader title="Stock in" kind="close" />;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter((p) => p.trackStock && (!q || [p.name, p.category, p.sku].some((v) => v?.toLowerCase().includes(q))));
  }, [data, query]);

  if (!can(business, 'purchases.record')) {
    return <Screen header={header}><StateView icon={LockSimple} title="Only the owner or a manager can record stock bought" /></Screen>;
  }

  return (
    <Screen header={header}>
      {status === 'loading' && <ActivityIndicator style={styles.loading} />}
      {status === 'error' && <StateView icon={WifiSlash} tone="error" title="Couldn’t load your products" body={error ?? undefined} action={{ label: 'Try again', onPress: reload }} />}
      {data && data.length === 0 && (
        <StateView
          icon={Package}
          title="Add a product first"
          body="Stock in is for products you already sell. Add the product, then record what you bought."
          action={can(business, 'products.manage') ? { label: 'Add a product', onPress: () => router.replace('/product/new') } : undefined}
        />
      )}
      {data && data.length > 0 && (
        <View style={styles.stack}>
          <Text variant="body" tone="muted">
            Which product did you buy?
          </Text>
          <SearchField value={query} onChangeText={setQuery} placeholder="Search products" />
          <Card>
            {shown.length === 0 ? (
              <Text variant="body" tone="muted" style={styles.none}>
                Nothing matches.
              </Text>
            ) : (
              shown.map((p, i) => (
                <Row
                  key={p.id}
                  divider={i > 0}
                  leading={<Tile icon={Package} />}
                  title={p.name}
                  trailing={<StockBadge {...p} />}
                  onPress={() => router.replace({ pathname: '/product/[id]/stock-in', params: { id: p.id } })}
                />
              ))
            )}
          </Card>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space[10] },
  stack: { gap: space[3] },
  none: { paddingVertical: space[3] },
});
