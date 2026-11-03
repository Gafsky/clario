import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { loadReports, PlusRequired, type ReportData } from '@/features/reports/api';
import { DailyColumns, RankedBars } from '@/features/reports/charts';
import { total } from '@/features/reports/reports';
import { formatMoney } from '@/lib/money';
import { formatQuantity } from '@/lib/stock';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Card, Screen, ScreenHeader, Segmented, StateView } from '@/ui';
import { ChartBar, LockSimple, WifiSlash } from '@/ui/icons';

type Span = '7' | '30';
const SPANS: readonly { value: Span; label: string }[] = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
];

type State = { status: 'loading' | 'ready' | 'locked' | 'error'; data: ReportData | null };

export default function Reports() {
  const business = useCurrentBusiness();
  const { colors } = useTheme();
  const [span, setSpan] = useState<Span>('7');
  const [state, setState] = useState<State>({ status: 'loading', data: null });
  const currency = business.currencyCode;
  const canSeeSales = can(business, 'sales.view_all');
  const canSeeExpenses = can(business, 'expenses.view');
  const owner = business.role === 'owner';

  const load = useCallback(() => {
    let current = true;
    setState((s) => ({ status: s.data ? s.status : 'loading', data: s.data }));
    loadReports(business.id, Number(span), { sales: canSeeSales, expenses: canSeeExpenses }).then(
      (data) => current && setState({ status: 'ready', data }),
      (e) => {
        if (!current) return;
        if (!(e instanceof PlusRequired)) console.warn('[reports] load failed', e);
        setState({ status: e instanceof PlusRequired ? 'locked' : 'error', data: null });
      },
    );
    return () => {
      current = false;
    };
  }, [business.id, span, canSeeSales, canSeeExpenses]);

  useEffect(load, [load]);

  const data = state.data;
  const sales = data?.days.map((d) => ({ day: d.day, value: d.sales ?? 0 })) ?? [];
  const profit = data?.days.map((d) => ({ day: d.day, value: d.profit ?? 0 })) ?? [];
  const showSales = data != null && total(data.days.map((d) => d.sales)) != null;
  const showProfit = data != null && total(data.days.map((d) => d.profit)) != null;
  const empty = data != null && data.top.length === 0 && data.expenses.length === 0 && data.days.every((d) => !d.sales && !d.profit);
  const when = span === '7' ? 'last 7 days' : 'last 30 days';

  return (
    <Screen header={<ScreenHeader title="Reports" />}>
      {state.status === 'locked' ? (
        <StateView
          icon={LockSimple}
          title="Reports are part of Clario Plus"
          body={owner ? 'Your records stay free. Get Clario Plus to keep seeing your reports.' : 'Ask the business owner about Clario Plus.'}
          action={owner ? { label: 'See Clario Plus', onPress: () => router.push('/plus') } : undefined}
        />
      ) : state.status === 'error' ? (
        <StateView icon={WifiSlash} tone="error" title="Couldn’t load your reports" body="Check your internet connection and try again." action={{ label: 'Try again', onPress: load }} />
      ) : (
        <View style={styles.stack}>
          <Segmented options={SPANS} value={span} onChange={setSpan} accessibilityLabel="Period" />

          {!data && <ActivityIndicator color={colors.brand} accessibilityLabel="Loading your reports" style={styles.loading} />}

          {empty && <StateView icon={ChartBar} title="Nothing to show yet" body={`Nothing was recorded in the ${when}. Record a sale and it will appear here.`} />}

          {data && !empty && showProfit && (
            <Card title="Profit each day">
              <DailyColumns key={span} days={profit} currency={currency} totalLabel={`Profit, ${when}`} />
            </Card>
          )}
          {data && !empty && showSales && (
            <Card title="Sales each day">
              <DailyColumns key={span} days={sales} currency={currency} totalLabel={`Sales, ${when}`} />
            </Card>
          )}
          {data && data.top.length > 0 && (
            <Card title="Best sellers">
              <RankedBars
                currency={currency}
                items={data.top.map((p) => ({
                  key: p.id,
                  label: p.name,
                  value: p.revenue,
                  detail: [
                    `${formatQuantity(p.quantity)} sold`,
                    p.profit != null && p.missingCost === 0 ? `${formatMoney(p.profit, currency)} profit` : null,
                    p.missingCost > 0 ? 'some costs unknown' : null,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                }))}
              />
            </Card>
          )}
          {data && data.expenses.length > 0 && (
            <Card title="Where your expenses went">
              <RankedBars currency={currency} items={data.expenses.map((e) => ({ key: e.category, label: e.label, value: e.total }))} />
            </Card>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[4] },
  loading: { marginTop: space[10] },
});
