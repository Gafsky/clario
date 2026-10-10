import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { listProducts } from '@/features/products/api';
import { StockBadge } from '@/features/products/StockBadge';
import { formatMoney } from '@/lib/money';
import { stockStatus } from '@/lib/stock';
import { useLoader } from '@/lib/useLoader';
import { space } from '@/theme/tokens';
import { Card, IconButton, Row, Screen, SearchField, Segmented, StateView, Text, Tile } from '@/ui';
import { Package, Plus, WifiSlash } from '@/ui/icons';

type Filter = 'all' | 'low' | 'out';

export default function Stock() {
  const business = useCurrentBusiness();
  const canManage = can(business, 'products.manage');
  const { status, data, refreshing, refresh, reload, error } = useLoader(() => listProducts(business.id), [business.id]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const counts = useMemo(() => {
    const all = data ?? [];
    return {
      low: all.filter((p) => stockStatus(p) === 'low').length,
      out: all.filter((p) => stockStatus(p) === 'out').length,
    };
  }, [data]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter((p) => {
      if (filter !== 'all' && stockStatus(p) !== filter) return false;
      if (!q) return true;
      return [p.name, p.category, p.sku].some((v) => v?.toLowerCase().includes(q));
    });
  }, [data, query, filter]);

  const addProduct = () => router.push('/product/new');

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text variant="title" accessibilityRole="header">
            Stock
          </Text>
          {data && data.length > 0 && (
            <Text variant="caption" tone="muted">
              {data.length} {data.length === 1 ? 'product' : 'products'}
              {counts.low > 0 ? ` · ${counts.low} running low` : ''}
              {counts.out > 0 ? ` · ${counts.out} out of stock` : ''}
            </Text>
          )}
        </View>
        {canManage && <IconButton icon={Plus} label="Add product" onPress={addProduct} />}
      </View>

      {status === 'loading' && <ActivityIndicator style={styles.loading} />}

      {status === 'error' && (
        <StateView icon={WifiSlash} tone="error" title="Couldn’t load your products" body={error ?? undefined} action={{ label: 'Try again', onPress: reload }} />
      )}

      {data && data.length === 0 && (
        <StateView
          icon={Package}
          title="No products yet"
          body="Add what you sell with what you paid for it and your selling price. Clario keeps count and warns you before you run out."
          action={canManage ? { label: 'Add your first product', onPress: addProduct } : undefined}
        />
      )}

      {data && data.length > 0 && (
        <View style={styles.stack}>
          <SearchField value={query} onChangeText={setQuery} placeholder="Search products" />
          <Segmented
            options={[
              { value: 'all', label: 'All' },
              { value: 'low', label: counts.low ? `Low (${counts.low})` : 'Low' },
              { value: 'out', label: counts.out ? `Out (${counts.out})` : 'Out' },
            ]}
            value={filter}
            onChange={setFilter}
            accessibilityLabel="Show"
          />
          {shown.length === 0 ? (
            <Text variant="body" tone="muted" align="center" style={styles.noMatch}>
              {query ? `Nothing matches “${query.trim()}”.` : filter === 'low' ? 'Nothing is running low.' : 'Nothing is out of stock.'}
            </Text>
          ) : (
            <Card>
              {shown.map((p, i) => (
                <Row
                  key={p.id}
                  divider={i > 0}
                  leading={<Tile icon={Package} tone={stockStatus(p) === 'out' ? 'loss' : stockStatus(p) === 'low' ? 'warn' : 'neutral'} />}
                  title={p.name}
                  detail={[formatMoney(p.sellingPrice, business.currencyCode), p.category].filter(Boolean).join(' · ')}
                  trailing={<StockBadge {...p} />}
                  onPress={() => router.push({ pathname: '/product/[id]', params: { id: p.id } })}
                />
              ))}
            </Card>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginBottom: space[4] },
  flex: { flex: 1, gap: 2 },
  stack: { gap: space[3] },
  loading: { marginTop: space[10] },
  noMatch: { marginTop: space[6] },
});
