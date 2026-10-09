import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Text } from './Text';

type Props = { label?: string; children: string; footer?: ReactNode };

// Clario speaking. The marigold mark and the serif voice are reserved for
// things Clario tells you, so people learn to recognise them at a glance.
export function Insight({ label = 'Clario noticed', children, footer }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap} accessible accessibilityLabel={`${label}. ${children}`}>
      <View style={styles.head}>
        <View style={[styles.mark, { backgroundColor: colors.accent }]} />
        <Text variant="overline" tone="muted">
          {label}
        </Text>
      </View>
      <Text variant="voiceSmall">{children}</Text>
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  mark: { width: 8, height: 8, borderRadius: 4 },
});
