import { Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Minus, Plus } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  label: string; // for screen readers, e.g. "Quantity"
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  unit?: string;
  size?: 'regular' | 'small';
};

export function Stepper({ label, value, onChange, min = 1, max = 9999, unit, size = 'regular' }: Props) {
  const small = size === 'small';
  const { colors } = useTheme();
  const step = (delta: number) => {
    const next = Math.min(max, Math.max(min, value + delta));
    if (next !== value) Haptics.selectionAsync().catch(() => {});
    onChange(next);
  };

  const button = (delta: number) => {
    const disabled = delta < 0 ? value <= min : value >= max;
    return (
      <Pressable
        onPress={() => step(delta)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={delta < 0 ? 'One less' : 'One more'}
        hitSlop={6}
        style={({ pressed }) => [
          styles.button,
          small && styles.buttonSmall,
          { borderColor: colors.ruleStrong, backgroundColor: colors.surface },
          pressed && { backgroundColor: colors.sunken },
          disabled && styles.disabled,
        ]}
      >
        <Icon as={delta < 0 ? Minus : Plus} weight="bold" />
      </Pressable>
    );
  };

  return (
    <View
      style={[styles.wrap, small && styles.wrapSmall]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ now: value, min, max, text: `${value}${unit ? ' ' + unit : ''}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      {button(-1)}
      <View style={small ? styles.valueSmall : styles.value}>
        <Text variant={small ? 'heading' : 'figureLarge'} align="center">
          {value}
        </Text>
        {unit && !small && (
          <Text variant="caption" tone="muted" align="center">
            {unit}
          </Text>
        )}
      </View>
      {button(1)}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[5] },
  button: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 88 },
  wrapSmall: { gap: space[2] },
  buttonSmall: { width: 36, height: 36, borderRadius: 18 },
  valueSmall: { minWidth: 36 },
  disabled: { opacity: 0.35 },
});
