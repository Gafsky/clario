import { Screen, StateView, Text } from '@/ui';
import { ChatCircle } from '@/ui/icons';

export default function Assistant() {
  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        Ask Clario
      </Text>
      <StateView
        icon={ChatCircle}
        title="Ask anything about your business"
        body="Try “How did I do this week?” or “What should I restock?” Clario answers from your own figures. The assistant comes in Stage 10."
      />
    </Screen>
  );
}
