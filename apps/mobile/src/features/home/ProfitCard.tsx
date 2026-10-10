import { StyleSheet, View } from 'react-native';
import { formatMoney, type CurrencyCode } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Icon, Money, Text } from '@/ui';
import { ArrowDownRight, ArrowUpRight } from '@/ui/icons';

type Props = {
  label: string; // "Profit today"
  comparison: string; // "this time yesterday"
  profit: number | null; // null = not allowed to see it
  previousProfit: number | null;
  sales: number | null;
  costOfGoods: number | null;
  expenses: number | null;
  missingCost?: number | null; // sale lines whose buying cost is unknown
  bars?: { label: string; value: number }[]; // recent periods, most recent last
  currency: CurrencyCode;
};

const BAR_AREA = 56;

// The emerald card at the top of Home: the period's profit, how it compares,
// optionally a small chart, and what the profit is made of.
export function ProfitCard({ label, comparison, profit, previousProfit, sales, costOfGoods, expenses, missingCost, bars, currency }: Props) {
  const { colors } = useTheme();
  const change = profit != null && previousProfit != null ? profit - previousProfit : null;
  const max = bars ? Math.max(...bars.map((b) => Math.max(b.value, 0)), 1) : 1;

  const figure = (value: number | null, variant: 'figureHero' | 'figureSmall') =>
    value == null ? (
      <Text variant={variant} tone="onHero" accessibilityLabel="Not available">
        —
      </Text>
    ) : (
      <Money minor={value} currency={currency} variant={variant} tone="onHero" />
    );

  return (
    <View style={[styles.card, { backgroundColor: colors.hero }]}>
      <Text variant="label" tone="onHeroMuted">
        {label}
      </Text>
      {figure(profit, 'figureHero')}
      {change != null && (
        <View style={[styles.chip, { backgroundColor: colors.heroChip }]}>
          {change !== 0 && <Icon as={change > 0 ? ArrowUpRight : ArrowDownRight} size={16} color="heroChipText" weight="bold" />}
          <Text variant="labelStrong" tone="heroChipText">
            {change === 0
              ? `Same as ${comparison}`
              : `${formatMoney(Math.abs(change), currency)} ${change > 0 ? 'more' : 'less'} than ${comparison}`}
          </Text>
        </View>
      )}

      {bars && bars.length > 0 && (
        <View
          style={styles.chart}
          accessible
          accessibilityLabel={`Chart of profit: ${bars.map((b) => `${b.label} ${formatMoney(b.value, currency)}`).join(', ')}`}
        >
          <View style={styles.bars}>
            {bars.map((b, i) => (
              <View
                key={b.label}
                style={[
                  styles.bar,
                  {
                    height: Math.max(4, (Math.max(b.value, 0) / max) * BAR_AREA),
                    backgroundColor: i === bars.length - 1 ? colors.heroBarOn : colors.heroBar,
                  },
                ]}
              />
            ))}
          </View>
          <View style={styles.barLabels}>
            {bars.map((b) => (
              <Text key={b.label} variant="micro" tone="onHeroMuted" align="center" style={styles.barLabel}>
                {b.label}
              </Text>
            ))}
          </View>
        </View>
      )}

      <View style={[styles.stats, { borderTopColor: colors.heroRule }]}>
        {(
          [
            ['Sales', sales],
            ['Goods cost', costOfGoods],
            ['Expenses', expenses],
          ] as const
        ).map(([name, value], i) => (
          <View key={name} style={[styles.stat, i > 0 && { borderLeftColor: colors.heroRule, borderLeftWidth: 1, paddingLeft: space[3] }]}>
            <Text variant="caption" tone="onHeroMuted">
              {name}
            </Text>
            {figure(value, 'figureSmall')}
          </View>
        ))}
      </View>

      {!!missingCost && missingCost > 0 && (
        <Text variant="caption" tone="onHeroMuted" style={styles.note}>
          Profit leaves out {missingCost} {missingCost === 1 ? 'item' : 'items'} sold without a buying cost.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, padding: space[4], paddingTop: space[4] + 2, gap: space[1] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space[1], alignSelf: 'flex-start', borderRadius: radius.pill, paddingVertical: space[1], paddingHorizontal: space[3], marginTop: space[1] },
  chart: { marginTop: space[4], gap: space[1] },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 7, height: BAR_AREA },
  bar: { flex: 1, borderTopLeftRadius: 5, borderTopRightRadius: 5, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  barLabels: { flexDirection: 'row', gap: 7 },
  barLabel: { flex: 1 },
  stats: { flexDirection: 'row', marginTop: space[4], paddingTop: space[3], borderTopWidth: 1 },
  stat: { flex: 1, gap: 2 },
  note: { marginTop: space[2] },
});
