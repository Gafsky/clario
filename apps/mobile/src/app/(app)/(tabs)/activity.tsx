import { Screen, StateView, Text } from '@/ui';
import { ListBullets } from '@/ui/icons';

export default function Activity() {
  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        Activity
      </Text>
      <StateView
        icon={ListBullets}
        title="Everything you record will appear here"
        body="Every sale, expense, stock purchase and payment, newest first, with search and filters. This comes once recording is connected (Stage 6)."
      />
    </Screen>
  );
}
