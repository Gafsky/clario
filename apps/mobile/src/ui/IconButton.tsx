import type { ComponentType } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import type { IconProps } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  icon?: ComponentType<IconProps>;
  initials?: string; // shows an avatar instead of an icon
  label: string; // for screen readers
  onPress?: () => void;
};

// Round 40pt button for the top bar (with 4pt of extra tap area → 48pt).
export function IconButton({ icon, initials, label, onPress }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [
        styles.button,
        initials
          ? { backgroundColor: colors.brandSoft }
          : { backgroundColor: colors.surface, borderColor: colors.rule, borderWidth: 1 },
        pressed && { opacity: 0.7 },
      ]}
    >
      {initials ? (
        <Text variant="labelStrong" tone="brand">
          {initials}
        </Text>
      ) : (
        icon && <Icon as={icon} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
