import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

// The ledger line. Clario separates content with hairlines, not boxes.
export function Rule({ strong = false, inset = 0 }: { strong?: boolean; inset?: number }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ height: StyleSheet.hairlineWidth * (strong ? 2 : 1), marginLeft: inset, backgroundColor: strong ? colors.ruleStrong : colors.rule }}
    />
  );
}
