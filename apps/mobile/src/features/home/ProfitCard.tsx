import { StyleSheet, View } from 'react-native';
import { formatMoney, type CurrencyCode } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Icon, Money, Text } from '@/ui';
import { ArrowDownRight, ArrowUpRight } from '@/ui/icons';

type Props = {
  label: string; // "Profit today"
  comparison: string; // "yesterday"
  profit: number;
  previousProfit: number;
  sales: number;
  costOfGoods: number;
  expenses: number;
  bars: { label: string; value: number }[];
  currency: CurrencyCode;
};

const BAR_AREA = 56;

// The emerald card at the top of Home: the period's profit, how it compares,
// a small bar chart of recent periods, and what the profit is made of.
export function ProfitCard({ label, comparison, profit, previousProfit, sales, costOfGoods, expenses, bars, currency }: Props) {
  const { colors } = useTheme();
  const change = profit - previousProfit;
  const max = Math.max(...bars.map((b) => Math.max(b.value, 0)), 1);

  return (
    <View style={[styles.card, { backgroundColor: colors.hero }]}>
      <Text variant="label" tone="onHeroMuted">
        {label}
      </Text>
      <Money minor={profit} currency={currency} variant="figureHero" tone="onHero" />
      <View style={[styles.chip, { backgroundColor: colors.heroChip }]}>
        <Icon as={change >= 0 ? ArrowUpRight : ArrowDownRight} size={16} color="heroChipText" weight="bold" />
        <Text variant="labelStrong" tone="heroChipText">
          {formatMoney(Math.abs(change), currency)} {change >= 0 ? 'more' : 'less'} than {comparison}
        </Text>
      </View>

      <View
        style={styles.chart}
        accessible
        accessibilityLabel={`Chart of profit for the last ${bars.length} periods: ${bars
          .map((b) => `${b.label} ${formatMoney(b.value, currency)}`)
          .join(', ')}`}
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

      <View style={[styles.stats, { borderTopColor: colors.heroRule }]}>
        {[
          ['Sales', sales],
          ['Goods cost', costOfGoods],
          ['Expenses', expenses],
        ].map(([name, value], i) => (
          <View key={name as string} style={[styles.stat, i > 0 && { borderLeftColor: colors.heroRule, borderLeftWidth: 1, paddingLeft: space[3] }]}>
            <Text variant="caption" tone="onHeroMuted">
              {name as string}
            </Text>
            <Money minor={value as number} currency={currency} variant="figureSmall" tone="onHero" />
          </View>
        ))}
      </View>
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
});
