import { StyleSheet, View } from 'react-native';
import { useCurrentBusiness } from '@/business/BusinessProvider';
import { FREE_FOREVER, PLUS_FEATURES, endingText, planNotice } from '@/features/plan/plan';
import { usePlan } from '@/features/plan/usePlan';
import { formatLongDate } from '@/lib/dates';
import { formatMoney, type CurrencyCode } from '@/lib/money';
import { space } from '@/theme/tokens';
import { Button, Card, Notice, Row, Screen, ScreenHeader, Text, Tile } from '@/ui';
import { Check, LockSimple } from '@/ui/icons';

export default function Plus() {
  const business = useCurrentBusiness();
  const { plan } = usePlan(business.id);
  const notice = planNotice(plan);
  const price = plan?.price_app_minor == null ? null : formatMoney(plan.price_app_minor, plan.currency_code as CurrencyCode);

  return (
    <Screen header={<ScreenHeader title="Clario Plus" />}>
      <View style={styles.stack}>
        <View style={styles.intro}>
          <Text variant="title" accessibilityRole="header">
            Clario Plus
          </Text>
          {price && (
            <Text variant="heading" tone="brand">
              {price} a month
            </Text>
          )}
          {plan?.state === 'plus' && plan.plus_until && (
            <Notice tone="success" title="You have Clario Plus">{`Active until ${formatLongDate(new Date(plan.plus_until))}.`}</Notice>
          )}
          {notice?.kind === 'ending' && <Notice tone="warning" title={endingText(notice.daysLeft)} />}
          {notice?.kind === 'ended' && <Notice title="Your free period has ended" />}
        </View>

        <Card title="With Clario Plus">
          {PLUS_FEATURES.map((f, i) => (
            <Row key={f} divider={i > 0} leading={<Tile icon={LockSimple} />} title={f} />
          ))}
        </Card>

        <Card title="Free forever">
          {FREE_FOREVER.map((f, i) => (
            <Row key={f} divider={i > 0} leading={<Tile icon={Check} />} title={f} />
          ))}
        </Card>

        {plan?.state !== 'plus' && (
          <View style={styles.buy}>
            <Button label={price ? `Get Clario Plus · ${price} a month` : 'Get Clario Plus'} size="large" disabled onPress={() => {}} />
            <Text variant="caption" tone="muted" align="center">
              Payment opens when Clario launches in the Play Store and App Store.
            </Text>
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[5] },
  intro: { gap: space[2] },
  buy: { gap: space[2] },
});
