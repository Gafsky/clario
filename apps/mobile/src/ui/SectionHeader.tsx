import { Pressable, StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Text } from './Text';

type Props = { title: string; action?: { label: string; onPress: () => void } };

export function SectionHeader({ title, action }: Props) {
  return (
    <View style={styles.wrap}>
      <Text variant="labelStrong" tone="muted" accessibilityRole="header">
        {title}
      </Text>
      {action && (
        <Pressable onPress={action.onPress} accessibilityRole="button" hitSlop={12}>
          <Text variant="label">{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: space[8],
    marginBottom: space[2],
  },
});
