import { StyleSheet, View } from 'react-native';
import { dueState, dueText } from '@/lib/debts';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Text } from '@/ui';
import type { Debt } from './api';

// "3 days overdue" (red) · "Due today" (amber) · "Due Fri 16 Oct" · "Paid" · "Written off"
export function DebtStatusBadge({ debt, today }: { debt: Debt; today: string }) {
  const { colors } = useTheme();
  const state = dueState(debt.dueOn, today);
  const look =
    debt.status === 'settled'
      ? { bg: colors.gainSoft, tone: 'gain' as const, text: 'Paid' }
      : debt.status === 'written_off'
        ? { bg: colors.sunken, tone: 'muted' as const, text: 'Written off' }
        : state === 'overdue'
          ? { bg: colors.lossSoft, tone: 'loss' as const, text: dueText(debt.dueOn, today) }
          : state === 'today' || state === 'soon'
            ? { bg: colors.warnSoft, tone: 'warn' as const, text: dueText(debt.dueOn, today) }
            : { bg: colors.sunken, tone: 'muted' as const, text: dueText(debt.dueOn, today) };
  return (
    <View style={[styles.badge, { backgroundColor: look.bg }]}>
      <Text variant="labelStrong" tone={look.tone} numberOfLines={1}>
        {look.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: space[2], paddingVertical: 3 },
});
