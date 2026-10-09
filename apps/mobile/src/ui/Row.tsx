import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CaretRight } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Icon } from './Icon';
import { Rule } from './Rule';
import { Text } from './Text';

type Props = {
  title: string;
  detail?: string;
  leading?: ReactNode;
  trailing?: ReactNode; // usually <Money/>
  trailingDetail?: string;
  onPress?: () => void;
  divider?: boolean;
  dense?: boolean; // tighter rows for statements (still ≥ 44pt tall)
  accessibilityLabel?: string;
};

// One line of the ledger: what happened on the left, the figure on the right.
export function Row({ title, detail, leading, trailing, trailingDetail, onPress, divider = true, dense = false, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const body = (
    <View style={[styles.row, dense && styles.dense]}>
      {leading && <View style={styles.leading}>{leading}</View>}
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
      {onPress && <Icon as={CaretRight} size={16} color="inkFaint" />}
    </View>
  );

  return (
    <View>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => pressed && { backgroundColor: colors.sunken }}
        >
          {body}
        </Pressable>
      ) : (
        <View accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel}>
          {body}
        </View>
      )}
      {divider && <Rule />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 60,
    paddingVertical: space[3],
  },
  dense: { minHeight: 44, paddingVertical: space[2] },
  leading: { width: 32, alignItems: 'center' },
  main: { flex: 1, gap: space[0.5] },
  trailing: { alignItems: 'flex-end', gap: space[0.5], maxWidth: '50%' },
});
