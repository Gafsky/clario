import type { ComponentType } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { IconProps } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Icon, Text } from '@/ui';

export type QuickAction = { key: string; label: string; icon: ComponentType<IconProps>; onPress: () => void; accessibilityLabel?: string };

// The four most common things to record, one tap each.
export function QuickActions({ actions }: { actions: QuickAction[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {actions.map((a) => (
        <Pressable
          key={a.key}
          onPress={a.onPress}
          accessibilityRole="button"
          accessibilityLabel={a.accessibilityLabel ?? `Record ${a.label.toLowerCase()}`}
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
        >
          <View style={[styles.tile, { backgroundColor: colors.brandSoft }]}>
            <Icon as={a.icon} color="brand" size={24} />
          </View>
          <Text variant="label" align="center" numberOfLines={1}>
            {a.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space[2] },
  action: { flex: 1, alignItems: 'center', gap: space[2], minHeight: 48 },
  tile: { width: 54, height: 54, borderRadius: radius.action, alignItems: 'center', justifyContent: 'center' },
});
