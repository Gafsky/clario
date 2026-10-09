import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CaretRight } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  title: string;
  detail?: string;
  leading?: ReactNode; // usually <Tile/>
  trailing?: ReactNode; // usually <Money/>
  trailingDetail?: string;
  onPress?: () => void;
  divider?: boolean; // line above this row (off for the first row in a card)
  accessibilityLabel?: string;
};

export function Row({ title, detail, leading, trailing, trailingDetail, onPress, divider = false, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const body = (
    <View style={[styles.row, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.ruleStrong }]}>
      {leading}
      <View style={styles.main}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {title}
        </Text>
        {detail && (
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {detail}
          </Text>
        )}
      </View>
      {(trailing || trailingDetail) && (
        <View style={styles.trailing}>
          {trailing}
          {trailingDetail && (
            <Text variant="caption" tone="muted" align="right" numberOfLines={1}>
              {trailingDetail}
            </Text>
          )}
        </View>
      )}
      {onPress && <Icon as={CaretRight} size={16} color="inkMuted" />}
    </View>
  );

  if (!onPress) {
    return (
      <View accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => pressed && { opacity: 0.6 }}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 60, paddingVertical: space[3] },
  main: { flex: 1, gap: 1 },
  trailing: { alignItems: 'flex-end', gap: 1, maxWidth: '45%' },
});
