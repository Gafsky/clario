import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { listActivity, type ActivityFilter } from '@/features/sales/api';
import { formatTime, groupByDay } from '@/lib/dates';
import { entryKindLabel, entrySignedAmount, entryTitle, type EntryKind } from '@/lib/entries';
import { useLoader } from '@/lib/useLoader';
import { space } from '@/theme/tokens';
import { Card, Money, Row, Screen, Segmented, StateView, Text, Tile } from '@/ui';
import { ArrowCounterClockwise, ArrowUpRight, HandCoins, ListBullets, Package, Receipt, Tag, WifiSlash, type IconProps } from '@/ui/icons';

const kindIcon: Record<EntryKind, React.ComponentType<IconProps>> = {
  sale: Tag,
  stock_purchase: Package,
  stock_adjustment: Package,
  expense: Receipt,
  owner_withdrawal: ArrowUpRight,
  financing_in: HandCoins,
  debt_payment: HandCoins,
};

export default function Activity() {
  const business = useCurrentBusiness();
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const { status, data, error, reload, refreshing, refresh } = useLoader(() => listActivity(business.id, filter), [business.id, filter]);
  const seesAllSales = can(business, 'sales.view_all');
  // Entries cancelled by a correction that is also in this list.
  const corrected = new Set((data ?? []).map((e) => e.reverses_entry_id).filter(Boolean));

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.top}>
        <Text variant="title" accessibilityRole="header">
          Activity
        </Text>
        {!seesAllSales && (
          <Text variant="caption" tone="muted">
            Showing the sales you recorded.
          </Text>
        )}
      </View>

      <View style={styles.stack}>
        <Segmented
          options={[
            { value: 'all', label: 'All' },
            { value: 'sales', label: 'Sales' },
            { value: 'stock', label: 'Stock' },
            { value: 'money', label: 'Money' },
          ]}
          value={filter}
          onChange={setFilter}
          accessibilityLabel="Show"
        />

        {status === 'loading' && !data && <ActivityIndicator style={styles.loading} />}
        {status === 'error' && !data && <StateView icon={WifiSlash} tone="error" title="Couldn’t load your activity" body={error ?? undefined} action={{ label: 'Try again', onPress: reload }} />}

        {data && data.length === 0 && (
          <StateView
            icon={ListBullets}
            title={filter === 'stock' ? 'No stock changes yet' : filter === 'sales' ? 'No sales yet' : filter === 'money' ? 'No expenses or money movements yet' : 'Nothing recorded yet'}
            body="Tap the green + to record something. Everything you record appears here, newest first."
            action={can(business, 'sales.record') ? { label: 'Record a sale', onPress: () => router.push('/record') } : undefined}
          />
        )}

        {data &&
          groupByDay(data, (e) => new Date(e.occurred_at)).map((group) => (
            <View key={group.label} style={styles.group}>
              <Text variant="labelStrong" tone="muted" accessibilityRole="header">
                {group.label}
              </Text>
              <Card>
                {group.items.map((entry, i) => {
                  const amount = entrySignedAmount(entry);
                  const isCorrection = !!entry.reverses_entry_id;
                  const wasCorrected = corrected.has(entry.id);
                  return (
                    <Row
                      key={entry.id}
                      divider={i > 0}
                      leading={<Tile icon={isCorrection ? ArrowCounterClockwise : kindIcon[entry.kind]} tone={isCorrection ? 'warn' : 'neutral'} />}
                      title={entryTitle(entry)}
                      detail={`${entryKindLabel(entry.kind)} · ${formatTime(new Date(entry.occurred_at))}${wasCorrected ? ' · corrected' : ''}`}
                      trailing={amount !== 0 ? <Money minor={amount} currency={business.currencyCode} sign="always" tone={wasCorrected ? 'muted' : amount > 0 && !isCorrection ? 'gain' : 'ink'} /> : undefined}
                      onPress={() => router.push({ pathname: '/entry/[id]', params: { id: entry.id } })}
                    />
                  );
                })}
              </Card>
            </View>
          ))}

        {data && data.length >= 60 && (
          <Text variant="caption" tone="muted" align="center">
            Showing the latest 60. Older entries come with search and date filters.
          </Text>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { gap: 2, marginBottom: space[4] },
  stack: { gap: space[4] },
  loading: { marginTop: space[10] },
  group: { gap: space[2] },
});
