import { Screen, StateView, Text } from '@/ui';
import { Package } from '@/ui/icons';

export default function Stock() {
  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        Stock
      </Text>
      <StateView
        icon={Package}
        title="Your products will live here"
        body="Add what you sell with its buying cost and price. Clario keeps count of what's left and warns you before you run out. This comes in Stage 5."
      />
    </Screen>
  );
}
