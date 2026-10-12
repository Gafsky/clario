import type { ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { space } from '@/theme/tokens';
import { Card, Row, Screen, ScreenHeader, Text, Tile } from '@/ui';
import { ArrowUpRight, Bank, HandCoins, Package, Receipt, Tag, type IconProps } from '@/ui/icons';

type Option = { title: string; detail: string; icon: ComponentType<IconProps>; href: Href; permission: string; tone?: 'brand' };

const options: Option[] = [
  { title: 'Sale', detail: 'Something you sold', icon: Tag, href: '/record', permission: 'sales.record', tone: 'brand' },
  { title: 'Expense', detail: 'Transport, rent, airtime and other running costs', icon: Receipt, href: { pathname: '/record', params: { kind: 'expense' } }, permission: 'expenses.record' },
  { title: 'Stock in', detail: 'Products you bought to sell', icon: Package, href: '/stock-in', permission: 'purchases.record' },
  { title: 'Money taken out', detail: 'Money you took for yourself (not an expense)', icon: ArrowUpRight, href: { pathname: '/record', params: { kind: 'withdrawal' } }, permission: 'withdrawals.record' },
  { title: 'Loan or money received', detail: 'Money in that isn’t from sales', icon: Bank, href: { pathname: '/record', params: { kind: 'loan' } }, permission: 'financing.record' },
  { title: 'Debt', detail: 'Someone took goods or money and will pay later', icon: HandCoins, href: { pathname: '/record', params: { kind: 'debt' } }, permission: 'debts.record' },
];

// The green + : everything you can record, in one place. Only shows what your
// role is allowed to record.
export default function NewEntry() {
  const business = useCurrentBusiness();
  const allowed = options.filter((o) => can(business, o.permission));
  return (
    <Screen header={<ScreenHeader title="Record" kind="close" />}>
      <View style={styles.stack}>
        <Text variant="body" tone="muted">
          What happened?
        </Text>
        <Card>
          {allowed.map((o, i) => (
            <Row
              key={o.title}
              divider={i > 0}
              leading={<Tile icon={o.icon} tone={o.tone ?? 'neutral'} />}
              title={o.title}
              detail={o.detail}
              onPress={() => router.replace(o.href)}
            />
          ))}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[3] },
});
