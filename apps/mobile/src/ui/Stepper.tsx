import { Pressable, StyleSheet, View } from 'react-native';
import { Minus, Plus } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, radius, space } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  unit?: string;
};

export function Stepper({ label, value, onChange, min = 1, max = 9999, unit }: Props) {
  const { colors } = useTheme();
  const step = (delta: number) => onChange(Math.min(max, Math.max(min, value + delta)));

  const button = (delta: number) => {
    const disabled = delta < 0 ? value <= min : value >= max;
    return (
      <Pressable
        onPress={() => step(delta)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={delta < 0 ? `One less` : `One more`}
        style={({ pressed }) => [
          styles.button,
          { borderColor: colors.ruleStrong },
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
      style={styles.wrap}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ now: value, min, max, text: `${value}${unit ? ' ' + unit : ''}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <View style={styles.controls}>
        {button(-1)}
        <View style={styles.value}>
          <Text variant="figureLarge" align="center">
            {value}
          </Text>
          {unit && (
            <Text variant="caption" tone="muted" align="center">
              {unit}
            </Text>
          )}
        </View>
        {button(1)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  controls: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  button: {
    width: 56,
    height: 56,
    minWidth: layout.minTouch,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { flex: 1 },
  disabled: { opacity: 0.35 },
});
