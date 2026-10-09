import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { displayNameOf, useAuth } from '@/auth/AuthProvider';
import { ProfitCard } from '@/features/home/ProfitCard';
import { QuickActions } from '@/features/home/QuickActions';
import { formatTime } from '@/lib/dates';
import { initialsOf } from '@/lib/names';
import { SampleChip } from '@/preview/SampleChip';
import { sample, type Period } from '@/preview/sample';
import { space } from '@/theme/tokens';
import { Card, IconButton, Insight, Money, Row, Screen, Segmented, Text, Tile } from '@/ui';
import { HandCoins, Package, Receipt, Tag, User, Warning } from '@/ui/icons';

const kindIcon = { sale: Tag, expense: Receipt, debt_payment: HandCoins } as const;
const kindLabel = { sale: 'Sale', expense: 'Expense', debt_payment: 'Debt repaid' } as const;

const periods = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
] as const;

export default function Home() {
  const { session } = useAuth();
  const [period, setPeriod] = useState<Period>('today');
  const { currency } = sample;
  const figures = sample.periods[period];

  return (
    <Screen>
      <View style={styles.top}>
        <View style={styles.business}>
          <Text variant="heading" numberOfLines={1}>
            {sample.businessName}
          </Text>
          <SampleChip />
        </View>
        <IconButton initials={initialsOf(displayNameOf(session))} label="Your account" onPress={() => router.push('/account')} />
      </View>

      <View style={styles.stack}>
        <Segmented options={periods} value={period} onChange={setPeriod} accessibilityLabel="Period" />

        <ProfitCard {...figures} currency={currency} />

        <QuickActions
          actions={[
            { key: 'sale', label: 'Sale', icon: Tag, onPress: () => router.push('/record') },
            { key: 'expense', label: 'Expense', icon: Receipt, onPress: () => router.push({ pathname: '/record', params: { kind: 'expense' } }) },
            { key: 'stock', label: 'Stock in', icon: Package, onPress: () => router.push({ pathname: '/record', params: { kind: 'stock' } }) },
            { key: 'debt', label: 'Debt', icon: User, onPress: () => router.push({ pathname: '/record', params: { kind: 'debt' } }) },
          ]}
        />

        <Card title="Needs attention" count={2}>
          <Row
            leading={<Tile icon={Warning} tone="warn" />}
            title={`${sample.attention.lowStock.name} is running low`}
            detail={`${sample.attention.lowStock.left} left · you sell about ${sample.attention.lowStock.perDay} a day`}
          />
          <Row
            divider
            leading={<Tile icon={User} />}
            title={`${sample.attention.debt.name} owes you`}
            detail={sample.attention.debt.due}
            trailing={<Money minor={sample.attention.debt.amount} currency={currency} />}
          />
        </Card>

        <Insight>{sample.insight}</Insight>

        <Card title="Recent" action={{ label: 'See all', onPress: () => router.navigate('/activity') }}>
          {sample.recent.map((entry, i) => (
            <Row
              key={entry.id}
              divider={i > 0}
              leading={<Tile icon={kindIcon[entry.kind]} />}
              title={entry.title}
              detail={`${kindLabel[entry.kind]} · ${formatTime(entry.time)}`}
              trailing={<Money minor={entry.amount} currency={currency} sign="always" tone={entry.amount > 0 ? 'gain' : 'ink'} />}
            />
          ))}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], marginBottom: space[4] },
  business: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  stack: { gap: space[4] },
});
