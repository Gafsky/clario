import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Text } from '@/ui';

// Marks every screen that shows invented figures. Removed with src/preview.
export function PreviewLabel() {
  const { colors } = useTheme();
  return (
    <View style={[styles.wrap, { borderColor: colors.ruleStrong }]}>
      <Text variant="overline" tone="muted">
        Design preview · sample figures
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.sm,
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    marginBottom: space[4],
  },
});
