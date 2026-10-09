import type { ComponentType } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { IconProps } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, motion, radius, space, type Palette } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: 'large' | 'regular';
  icon?: ComponentType<IconProps>;
  loading?: boolean;
  disabled?: boolean;
  fill?: boolean; // stretch to the available width
  accessibilityHint?: string;
};

const looks: Record<Variant, { bg: keyof Palette | null; fg: 'ink' | 'onBrand' | 'loss' | 'brand'; border: keyof Palette | null }> = {
  primary: { bg: 'brand', fg: 'onBrand', border: null },
  secondary: { bg: 'surface', fg: 'ink', border: 'ruleStrong' },
  quiet: { bg: null, fg: 'brand', border: null },
  danger: { bg: 'surface', fg: 'loss', border: 'ruleStrong' },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'regular',
  icon,
  loading = false,
  disabled = false,
  fill = false,
  accessibilityHint,
}: Props) {
  const { colors, reduceMotion } = useTheme();
  const look = looks[variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={() => {
        if (variant === 'primary') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.();
      }}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      hitSlop={size === 'regular' ? 4 : 0}
      style={({ pressed }) => [
        styles.base,
        size === 'large' ? styles.large : styles.regular,
        variant === 'quiet' && styles.quiet,
        fill && styles.fill,
        look.bg && { backgroundColor: colors[look.bg] },
        look.border && { borderColor: colors[look.border], borderWidth: 1 },
        disabled && styles.disabled,
        pressed && { opacity: 0.88, transform: reduceMotion ? [] : [{ scale: motion.pressedScale }] },
      ]}
    >
      <View style={[styles.content, loading && styles.hidden]}>
        {icon && <Icon as={icon} color={look.fg} size={20} weight="bold" />}
        <Text variant={size === 'large' ? 'bodyStrong' : 'labelStrong'} tone={look.fg}>
          {label}
        </Text>
      </View>
      {loading && <ActivityIndicator style={StyleSheet.absoluteFill} color={colors[look.fg === 'onBrand' ? 'onBrand' : 'ink']} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.button, paddingHorizontal: space[5] },
  large: { minHeight: 54 },
  regular: { minHeight: layout.minTouch },
  quiet: { paddingHorizontal: space[3] },
  fill: { alignSelf: 'stretch', flexGrow: 1 },
  disabled: { opacity: 0.4 },
  content: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  hidden: { opacity: 0 },
});
