import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Text } from '@/ui';

// Marks every screen that shows invented figures. Removed with src/preview.
export function SampleChip() {
  const { colors } = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: colors.sunken }]} accessibilityLabel="These are sample figures, not your real data">
      <Text variant="micro" tone="muted">
        Sample figures
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { borderRadius: radius.pill, paddingHorizontal: space[2], paddingVertical: 3 },
});
