import { router, useLocalSearchParams } from 'expo-router';
import { MoneyEntry } from '@/features/money/MoneyEntry';
import { NewSale } from '@/features/sales/NewSale';
import { Screen, ScreenHeader, StateView } from '@/ui';
import { HandCoins } from '@/ui/icons';

type Kind = 'sale' | 'expense' | 'withdrawal' | 'loan' | 'debt';

export default function Record() {
  const { kind = 'sale' } = useLocalSearchParams<{ kind?: Kind }>();

  switch (kind) {
    case 'expense':
      return <MoneyEntry kind="expense" />;
    case 'withdrawal':
      return <MoneyEntry kind="owner_withdrawal" />;
    case 'loan':
      return <MoneyEntry kind="financing_in" />;
    case 'debt':
      return (
        <Screen header={<ScreenHeader title="Record a debt" kind="close" />}>
          <StateView
            icon={HandCoins}
            title="Coming soon"
            body="Who owes you, how much and when it’s due, with a reminder. No customer profile needed. This comes in Stage 8."
            action={{ label: 'Back', onPress: () => router.back() }}
          />
        </Screen>
      );
    default:
      return <NewSale />;
  }
}
