import type { ComponentType, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check, type IconProps } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';
import { Tile } from './Tile';

type Props = {
  label: string;
  detail?: string;
  icon?: ComponentType<IconProps>;
  leading?: ReactNode; // e.g. a flag, instead of an icon
  selected: boolean;
  onPress: () => void;
};

// One option in a single-choice list: a bordered row that turns emerald with a
// tick when chosen.
export function Choice({ label, detail, icon, leading, selected, onPress }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={detail ? `${label}. ${detail}` : label}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.surface, borderColor: selected ? colors.brand : colors.rule },
        pressed && { opacity: 0.75 },
      ]}
    >
      {leading ?? (icon && <Tile icon={icon} tone={selected ? 'brand' : 'neutral'} />)}
      <View style={styles.text}>
        <Text variant="bodyStrong">{label}</Text>
        {detail ? (
          <Text variant="caption" tone="muted">
            {detail}
          </Text>
        ) : null}
      </View>
      <View style={[styles.radio, { borderColor: selected ? colors.brand : colors.ruleStrong, backgroundColor: selected ? colors.brand : 'transparent' }]}>
        {selected && <Icon as={Check} size={16} color="onBrand" weight="bold" />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 64,
    paddingHorizontal: space[3.5],
    paddingVertical: space[3],
    borderRadius: radius.button,
    borderWidth: 1.5,
  },
  text: { flex: 1, gap: 1 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
