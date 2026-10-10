import { router, useLocalSearchParams } from 'expo-router';
import { NewSale } from '@/features/sales/NewSale';
import { Screen, ScreenHeader, StateView } from '@/ui';
import { HandCoins, Receipt } from '@/ui/icons';

const comingLater = {
  expense: { title: 'Record an expense', icon: Receipt, body: 'Transport, rent, airtime and other running costs, kept separate from what you pay for stock. This comes in Stage 7.' },
  debt: { title: 'Record a debt', icon: HandCoins, body: 'Who owes you, how much and when it’s due, with a reminder. No customer profile needed. This comes in Stage 8.' },
} as const;

export default function Record() {
  const { kind } = useLocalSearchParams<{ kind?: keyof typeof comingLater }>();
  const later = kind ? comingLater[kind] : undefined;

  if (later) {
    return (
      <Screen header={<ScreenHeader title={later.title} kind="close" />}>
        <StateView icon={later.icon} title="Coming soon" body={later.body} action={{ label: 'Back to Home', onPress: () => router.back() }} />
      </Screen>
    );
  }
  return <NewSale />;
}
