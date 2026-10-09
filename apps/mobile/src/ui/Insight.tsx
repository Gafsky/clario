import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { LogoMark } from './Logo';
import { Text } from './Text';

type Props = { children: string; action?: { label: string; onPress: () => void } };

// Something Clario noticed. Always carries the Clario mark so people learn to
// recognise advice from Clario at a glance.
export function Insight({ children, action }: Props) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
      <View style={styles.head} accessible accessibilityLabel={`Clario insight. ${children}`}>
        <View style={styles.label}>
          <LogoMark size={18} variant="brand" />
          <Text variant="labelStrong">Clario insight</Text>
        </View>
        <Text variant="body">{children}</Text>
      </View>
      {action && (
        <Pressable onPress={action.onPress} accessibilityRole="button" hitSlop={10} style={styles.action}>
          <Text variant="labelStrong" tone="link">
            {action.label}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: 1, padding: space[3.5], gap: space[2] },
  head: { gap: space[2] },
  label: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  action: { alignSelf: 'flex-start' },
});
