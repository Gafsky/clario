import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Text } from './Text';

type Props = {
  title?: string;
  count?: number; // small badge after the title, e.g. items needing attention
  action?: { label: string; onPress: () => void };
  children: ReactNode;
  style?: ViewStyle;
};

// White card on the canvas. Used for groups of rows; the profit card and
// insights have their own components.
export function Card({ title, count, action, children, style }: Props) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }, style]}>
      {title && (
        <View style={styles.head}>
          <View style={styles.titleRow}>
            <Text variant="heading" accessibilityRole="header">
              {title}
            </Text>
            {count != null && count > 0 && (
              <View style={[styles.count, { backgroundColor: colors.warnSoft }]}>
                <Text variant="micro" tone="warn">
                  {count}
                </Text>
              </View>
            )}
          </View>
          {action && (
            <Pressable onPress={action.onPress} accessibilityRole="button" hitSlop={12}>
              <Text variant="labelStrong" tone="link">
                {action.label}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: 1, paddingHorizontal: space[3.5], paddingVertical: space[1] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space[3], paddingBottom: space[1] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  count: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: space[1.5], alignItems: 'center', justifyContent: 'center' },
});
