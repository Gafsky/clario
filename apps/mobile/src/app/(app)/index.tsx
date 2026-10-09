import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowUpRight, ChatCircleText, HandCoins, Package, Plus, Receipt, Tag, TrendUp } from '@/ui/icons';
import { displayNameOf, useAuth } from '@/auth/AuthProvider';
import { formatLongDate, formatTime } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { PreviewLabel } from '@/preview/PreviewLabel';
import { sample } from '@/preview/sample';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, space } from '@/theme/tokens';
import { Button, Icon, Insight, Money, Row, Rule, Screen, SectionHeader, Text } from '@/ui';

const kindIcon = { sale: Tag, expense: Receipt, debt_payment: HandCoins, owner_withdrawal: ArrowUpRight } as const;
const kindLabel = { sale: 'Sale', expense: 'Expense', debt_payment: 'Debt repaid', owner_withdrawal: 'Taken out' } as const;

export default function Today() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const { currency, today } = sample;
  const change = today.profit - today.profitYesterday;

  return (
    <Screen
      footer={
        <View style={styles.actions}>
          <View style={styles.primaryAction}>
            <Button label="Record" icon={Plus} size="large" fill onPress={() => router.push('/record')} />
          </View>
          <Button label="Ask Clario" icon={ChatCircleText} variant="secondary" size="large" />
        </View>
      }
    >
      <PreviewLabel />

      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text variant="overline" tone="muted">
            {formatLongDate(new Date())}
          </Text>
          <Text variant="title">{sample.businessName}</Text>
        </View>
        <Pressable
          onPress={() => router.push('/account')}
          accessibilityRole="button"
          accessibilityLabel="Your account"
          hitSlop={4}
          style={[styles.avatar, { backgroundColor: colors.surface, borderColor: colors.ruleStrong }]}
        >
          <Text variant="label">{displayNameOf(session).charAt(0).toUpperCase()}</Text>
        </Pressable>
      </View>

      <View style={styles.headline}>
        <Text variant="voiceLarge" accessibilityRole="header">
          You’ve made{' '}
          <Text variant="voiceLarge" style={{ fontFamily: fonts.voiceMedium }}>
            {formatMoney(today.profit, currency)}
          </Text>{' '}
          profit today.
        </Text>
        <View style={styles.change}>
          <Icon as={TrendUp} size={16} color={change >= 0 ? 'gain' : 'loss'} weight="bold" />
          <Text variant="label" tone={change >= 0 ? 'gain' : 'loss'}>
            {formatMoney(Math.abs(change), currency)} {change >= 0 ? 'more' : 'less'} than yesterday
          </Text>
        </View>
      </View>

      <SectionHeader title="How today adds up" />
      <Rule />
      <Row dense divider={false} title="Sales" trailing={<Money minor={today.sales} currency={currency} />} />
      <Row
        dense
        divider={false}
        title="What those goods cost you"
        trailing={<Money minor={-today.costOfGoods} currency={currency} />}
      />
      <Row dense title="Expenses" detail="Transport, rent, airtime…" trailing={<Money minor={-today.expenses} currency={currency} />} divider={false} />
      <Rule strong />
      <Row
        title="Profit"
        trailing={<Money minor={today.profit} currency={currency} tone="signed" />}
      />
      <Row
        title="Taken out by you"
        detail="Kept separate — it isn’t an expense"
        trailing={<Money minor={today.withdrawals} currency={currency} tone="muted" />}
        divider={false}
      />

      <SectionHeader title="Needs attention" />
      <Rule />
      <Row
        leading={<Icon as={Package} color="warn" />}
        title={sample.attention.lowStock.name}
        detail={`${sample.attention.lowStock.left} left · you usually sell ${sample.attention.lowStock.perDay} a day`}
        onPress={() => {}}
      />
      <Row
        leading={<Icon as={HandCoins} color="inkMuted" />}
        title={`${sample.attention.debt.name} owes you`}
        detail={sample.attention.debt.due}
        trailing={<Money minor={sample.attention.debt.amount} currency={currency} />}
        onPress={() => {}}
        divider={false}
      />

      <View style={styles.insight}>
        <Insight>{sample.insight}</Insight>
      </View>

      <SectionHeader title="Recent" action={{ label: 'See all', onPress: () => {} }} />
      <Rule />
      {sample.recent.map((entry, i) => (
        <Row
          key={entry.id}
          leading={<Icon as={kindIcon[entry.kind]} color="inkMuted" />}
          title={entry.title}
          detail={`${kindLabel[entry.kind]} · ${formatTime(entry.time)}`}
          trailing={<Money minor={entry.amount} currency={currency} sign="always" />}
          divider={i < sample.recent.length - 1}
        />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[4] },
  headerText: { flex: 1, gap: space[1] },
  avatar: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headline: { marginTop: space[8], gap: space[3] },
  change: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  insight: { marginTop: space[8] },
  actions: { flexDirection: 'row', gap: space[3] },
  primaryAction: { flex: 1 },
});
