import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatDay, toDay } from '@/lib/debts';
import { formatMoney, type CurrencyCode } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Row, Text } from '@/ui';
import { bestDay, columnsFor, shareOf } from './reports';

const PLOT_HEIGHT = 120;
const DATA_END = 4; // rounded end of a bar

type DayValue = { day: string; value: number };

// One figure per day. Tap a column to read it; the list view shows the same figures as text.
export function DailyColumns({ days, currency, totalLabel }: { days: DayValue[]; currency: CurrencyCode; totalLabel: string }) {
  const { colors } = useTheme();
  const [picked, setPicked] = useState<string | null>(null);
  const [asList, setAsList] = useState(false);
  const today = toDay(new Date());
  const { columns, zeroFromBottom } = columnsFor(days, PLOT_HEIGHT);
  const money = (minor: number) => formatMoney(minor, currency);
  const chosen = columns.find((c) => c.day === picked) ?? null;
  const best = bestDay(columns);
  const sum = days.reduce((s, d) => s + d.value, 0);

  return (
    <View style={styles.chart}>
      <View accessibilityLiveRegion="polite">
        <Text variant="label" tone="muted">
          {chosen ? formatDay(chosen.day, today) : totalLabel}
        </Text>
        <Text variant="figureLarge" tone={(chosen?.value ?? sum) < 0 ? 'loss' : 'ink'}>
          {money(chosen?.value ?? sum)}
        </Text>
      </View>

      <View style={styles.plot}>
        <View style={[styles.baseline, { bottom: zeroFromBottom, backgroundColor: colors.ruleStrong }]} />
        {columns.map((c) => {
          const dim = chosen && chosen.day !== c.day;
          return (
            <Pressable
              key={c.day}
              style={styles.slot}
              onPress={() => setPicked(picked === c.day ? null : c.day)}
              accessibilityRole="button"
              accessibilityState={{ selected: picked === c.day }}
              accessibilityLabel={`${formatDay(c.day, today)}: ${money(c.value)}`}
            >
              <View
                style={[
                  styles.column,
                  c.value >= 0
                    ? { bottom: zeroFromBottom, borderTopLeftRadius: DATA_END, borderTopRightRadius: DATA_END, backgroundColor: colors.brand }
                    : { top: PLOT_HEIGHT - zeroFromBottom, borderBottomLeftRadius: DATA_END, borderBottomRightRadius: DATA_END, backgroundColor: colors.loss },
                  { height: c.height, opacity: dim ? 0.35 : 1 },
                ]}
              />
            </Pressable>
          );
        })}
      </View>

      <View style={styles.axis}>
        <Text variant="micro" tone="muted">
          {days.length ? formatDay(days[0].day, today) : ''}
        </Text>
        <Text variant="micro" tone="muted">
          Today
        </Text>
      </View>

      {best && (
        <Text variant="caption" tone="muted">
          {`Best day: ${formatDay(best.day, today)}, ${money(best.value)}. Tap a column to see that day.`}
        </Text>
      )}

      <Button label={asList ? 'Hide the list' : 'Show as a list'} variant="quiet" onPress={() => setAsList(!asList)} />
      {asList &&
        [...days].reverse().map((d, i) => (
          <Row key={d.day} divider={i > 0} title={formatDay(d.day, today)} trailing={<Text variant="figure" tone={d.value < 0 ? 'loss' : 'ink'}>{money(d.value)}</Text>} />
        ))}
    </View>
  );
}

export type RankedItem = { key: string; label: string; detail?: string; value: number };

// Largest first, with the figure written beside every name.
export function RankedBars({ items, currency }: { items: RankedItem[]; currency: CurrencyCode }) {
  const { colors } = useTheme();
  const largest = Math.max(0, ...items.map((i) => i.value));
  return (
    <View style={styles.ranked}>
      {items.map((item) => (
        <View key={item.key} style={styles.rankedItem} accessible accessibilityLabel={`${item.label}: ${formatMoney(item.value, currency)}${item.detail ? `, ${item.detail}` : ''}`}>
          <View style={styles.rankedHead}>
            <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
              {item.label}
            </Text>
            <Text variant="figure">{formatMoney(item.value, currency)}</Text>
          </View>
          <View style={[styles.track, { backgroundColor: colors.sunken }]}>
            <View style={[styles.bar, { backgroundColor: colors.brand, width: `${Math.round(shareOf(item.value, largest) * 100)}%` }]} />
          </View>
          {item.detail && (
            <Text variant="caption" tone="muted">
              {item.detail}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: space[2], paddingVertical: space[2] },
  plot: { height: PLOT_HEIGHT, flexDirection: 'row', marginTop: space[2] },
  baseline: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  slot: { flex: 1, height: PLOT_HEIGHT, alignItems: 'center' },
  column: { position: 'absolute', left: 1, right: 1, maxWidth: 24, alignSelf: 'center' },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  ranked: { gap: space[4], paddingVertical: space[3] },
  rankedItem: { gap: space[1] },
  rankedHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
  track: { height: 8, borderRadius: DATA_END, overflow: 'hidden' },
  bar: { height: 8, borderTopRightRadius: DATA_END, borderBottomRightRadius: DATA_END },
});
