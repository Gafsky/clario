import { StyleSheet, View } from 'react-native';
import { formatQuantity, stockStatus } from '@/lib/stock';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Text } from '@/ui';

type Props = {
  trackStock: boolean;
  stock: number;
  lowStockThreshold: number | null;
  // 'count' for lists ("12 left"); 'status' next to a big stock number ("In stock").
  wording?: 'count' | 'status';
};

// "12 left" / "3 left" (amber) / "Out of stock" (red) / "Not counted".
export function StockBadge({ wording = 'count', ...p }: Props) {
  const { colors } = useTheme();
  const status = stockStatus(p);
  const look = {
    ok: { bg: wording === 'status' ? colors.gainSoft : colors.sunken, tone: wording === 'status' ? ('gain' as const) : ('muted' as const), text: wording === 'status' ? 'In stock' : `${formatQuantity(p.stock)} left` },
    low: { bg: colors.warnSoft, tone: 'warn' as const, text: wording === 'status' ? 'Running low' : `${formatQuantity(p.stock)} left` },
    out: { bg: colors.lossSoft, tone: 'loss' as const, text: 'Out of stock' },
    untracked: { bg: colors.sunken, tone: 'muted' as const, text: 'Not counted' },
  }[status];
  return (
    <View style={[styles.badge, { backgroundColor: look.bg }]}>
      <Text variant="labelStrong" tone={look.tone} numberOfLines={1}>
        {look.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: radius.pill, paddingHorizontal: space[2], paddingVertical: 3 },
});
