import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { displayNameOf, useAuth } from '@/auth/AuthProvider';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { ProfitCard } from '@/features/home/ProfitCard';
import { QuickActions } from '@/features/home/QuickActions';
import { useHomeData, type Period } from '@/features/home/useHomeData';
import { PlanNotice } from '@/features/plan/PlanNotice';
import { usePlan } from '@/features/plan/usePlan';
import { formatTime } from '@/lib/dates';
import { formatQuantity } from '@/lib/stock';
import { dueState, dueText, toDay } from '@/lib/debts';
import { entryKindLabel, entrySignedAmount, entryTitle, type EntryKind } from '@/lib/entries';
import { initialsOf } from '@/lib/names';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Card, Icon, IconButton, Money, Row, Screen, Segmented, StateView, Text, Tile } from '@/ui';
import { ArrowUpRight, Bank, ChartBar, Check, HandCoins, Package, Receipt, Tag, User, Warning, WifiSlash, type IconProps } from '@/ui/icons';

const periods = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
] as const;

const periodText: Record<Period, { label: string; comparison: string }> = {
  today: { label: 'Profit today', comparison: 'this time yesterday' },
  week: { label: 'Profit this week', comparison: 'this point last week' },
  month: { label: 'Profit this month', comparison: 'this point last month' },
};

const kindIcon: Record<EntryKind, React.ComponentType<IconProps>> = {
  sale: Tag,
  stock_purchase: Package,
  stock_adjustment: Package,
  expense: Receipt,
  owner_withdrawal: ArrowUpRight,
  financing_in: HandCoins,
  debt_payment: HandCoins,
};

export default function Home() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const business = useCurrentBusiness();
  const [period, setPeriod] = useState<Period>('today');
  const { status, data, refreshing, reload, refresh } = useHomeData(business.id, period, can(business, 'products.view'), can(business, 'debts.view'));
  const currency = business.currencyCode;
  const { plan } = usePlan(business.id);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.top}>
        <Text variant="heading" numberOfLines={1} style={styles.flex} accessibilityRole="header">
          {business.name}
        </Text>
        <IconButton initials={initialsOf(displayNameOf(session))} label="Your account" onPress={() => router.push('/account')} />
      </View>

      <View style={styles.stack}>
        {business.role === 'owner' && <PlanNotice plan={plan} />}
        <Segmented options={periods} value={period} onChange={setPeriod} accessibilityLabel="Period" />

        {status === 'loading' && !data && (
          <View style={[styles.heroLoading, { backgroundColor: colors.hero }]} accessibilityLabel="Loading your figures">
            <ActivityIndicator color={colors.onHero} />
          </View>
        )}

        {status === 'error' && !data && (
          <Card>
            <StateView
              icon={WifiSlash}
              tone="error"
              title="Couldn’t load your figures"
              body="Check your internet connection. Pull down or tap below to try again."
              action={{ label: 'Try again', onPress: reload }}
            />
          </Card>
        )}

        {data && (
          <ProfitCard
            label={periodText[period].label}
            comparison={periodText[period].comparison}
            profit={data.current.net_profit_minor}
            previousProfit={data.previous.net_profit_minor}
            sales={data.current.revenue_minor}
            costOfGoods={data.current.cost_of_goods_sold_minor}
            expenses={data.current.expenses_minor}
            missingCost={data.current.sale_lines_missing_cost}
            currency={currency}
          />
        )}

        <QuickActions
          actions={[
            { key: 'sale', label: 'Sale', icon: Tag, onPress: () => router.push('/record') },
            { key: 'expense', label: 'Expense', icon: Receipt, onPress: () => router.push({ pathname: '/record', params: { kind: 'expense' } }) },
            { key: 'stock', label: 'Stock in', icon: Package, onPress: () => router.push('/stock-in') },
            { key: 'debt', label: 'Debts', icon: User, onPress: () => router.push('/debts'), accessibilityLabel: 'See who owes you' },
          ]}
        />

        {can(business, 'sales.view_all') && (
          <Card>
            <Row leading={<Tile icon={ChartBar} tone="brand" />} title="Reports" detail="Daily profit, best sellers and expenses" onPress={() => router.push('/reports')} />
          </Card>
        )}

        {data && ((data.current.owner_withdrawals_minor ?? 0) > 0 || (data.current.financing_in_minor ?? 0) > 0) && (
          <Card title="Outside your profit">
            <Text variant="caption" tone="muted" style={styles.cardIntro}>
              Money that moved but isn’t sales, expenses or profit.
            </Text>
            {(data.current.owner_withdrawals_minor ?? 0) > 0 && (
              <Row
                leading={<Tile icon={ArrowUpRight} />}
                title="Taken out by you"
                detail="Not an expense, but the business has less cash"
                trailing={<Money minor={-(data.current.owner_withdrawals_minor ?? 0)} currency={currency} sign="always" />}
              />
            )}
            {(data.current.financing_in_minor ?? 0) > 0 && (
              <Row
                divider={(data.current.owner_withdrawals_minor ?? 0) > 0}
                leading={<Tile icon={Bank} />}
                title="Money received"
                detail="Loans and money put in, not sales"
                trailing={<Money minor={data.current.financing_in_minor ?? 0} currency={currency} sign="always" />}
              />
            )}
          </Card>
        )}

        {data && data.lowStock.length + data.dueDebts.length > 0 && (
          <Card title="Needs attention" count={data.lowStock.length + data.dueDebts.length}>
            {data.dueDebts.map((d, i) => (
              <Row
                key={d.id}
                divider={i > 0}
                leading={<Tile icon={User} tone={dueState(d.dueOn, toDay(new Date())) === 'overdue' ? 'loss' : 'warn'} />}
                title={`${d.debtorName} owes you`}
                detail={dueText(d.dueOn, toDay(new Date()))}
                trailing={<Money minor={d.balance} currency={currency} />}
                onPress={() => router.push({ pathname: '/debt/[id]', params: { id: d.id } })}
              />
            ))}
            {data.lowStock.map((p, i) => (
              <Row
                key={p.id}
                divider={i + data.dueDebts.length > 0}
                leading={<Tile icon={Warning} tone={p.stock <= 0 ? 'loss' : 'warn'} />}
                title={p.stock <= 0 ? `${p.name} is out of stock` : `${p.name} is running low`}
                detail={p.stock <= 0 ? 'Restock to keep selling it' : `${formatQuantity(p.stock)} left · you asked to be warned at ${formatQuantity(p.lowStockThreshold)}`}
                onPress={() => router.push({ pathname: '/product/[id]', params: { id: p.id } })}
              />
            ))}
          </Card>
        )}

        {data && data.recent.length === 0 && (
          <Card title="Get started">
            <Text variant="body" tone="muted" style={styles.cardIntro}>
              Two steps and Clario starts working out your profit for you.
            </Text>
            <Row
              leading={<StepNumber n={1} done={data.productCount > 0} />}
              title="Add what you sell"
              detail={data.productCount > 0 ? `Done: ${data.productCount} ${data.productCount === 1 ? 'product' : 'products'} added` : 'Name, what you paid for it and your selling price'}
              onPress={() => router.navigate('/stock')}
            />
            <Row
              divider
              leading={<StepNumber n={2} />}
              title="Record your first sale"
              detail="Tap the green + whenever you sell something"
              onPress={() => router.push('/record')}
            />
          </Card>
        )}

        {data && data.recent.length > 0 && (
          <Card title="Recent" action={{ label: 'See all', onPress: () => router.navigate('/activity') }}>
            {data.recent.map((entry, i) => {
              const amount = entrySignedAmount(entry);
              const wasCorrected = data.recent.some((r) => r.reverses_entry_id === entry.id);
              return (
                <Row
                  key={entry.id}
                  divider={i > 0}
                  leading={<Tile icon={kindIcon[entry.kind]} />}
                  title={entryTitle(entry)}
                  detail={`${entryKindLabel(entry.kind)} · ${formatTime(new Date(entry.occurred_at))}${wasCorrected ? ' · corrected' : ''}`}
                  trailing={<Money minor={amount} currency={currency} sign={amount === 0 ? 'auto' : 'always'} tone={wasCorrected ? 'muted' : amount > 0 && !entry.reverses_entry_id ? 'gain' : 'ink'} />}
                  onPress={() => router.push({ pathname: '/entry/[id]', params: { id: entry.id } })}
                />
              );
            })}
          </Card>
        )}
      </View>
    </Screen>
  );
}

function StepNumber({ n, done = false }: { n: number; done?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.step, { backgroundColor: done ? colors.brand : colors.brandSoft }]} accessibilityLabel={done ? `Step ${n}, done` : `Step ${n}`}>
      {done ? <Icon as={Check} color="onBrand" weight="bold" /> : <Text variant="bodyStrong" tone="brand">{n}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], marginBottom: space[4] },
  flex: { flex: 1 },
  stack: { gap: space[4] },
  heroLoading: { height: 196, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  cardIntro: { marginBottom: space[1] },
  step: { width: 38, height: 38, borderRadius: radius.tile, alignItems: 'center', justifyContent: 'center' },
});
