import { useLocalSearchParams } from 'expo-router';
import { NewDebt } from '@/features/debts/NewDebt';
import { MoneyEntry } from '@/features/money/MoneyEntry';
import { NewSale } from '@/features/sales/NewSale';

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
      return <NewDebt />;
    default:
      return <NewSale />;
  }
}
