import { StyleSheet, View } from 'react-native';
import { addDays, dueChoices, formatDay, toDay } from '@/lib/debts';
import { space } from '@/theme/tokens';
import { Button, Text } from '@/ui';

type Props = { value: string | null; onChange: (dueOn: string | null) => void; label?: string };

// Quick choices for when a debt should be paid. Keeps whatever date is already
// set (e.g. when editing) as its own option.
export function DueChoice({ value, onChange, label = 'When should they pay?' }: Props) {
  const today = toDay(new Date());
  const options = dueChoices.map((c) => ({ label: c.label, day: c.days == null ? null : addDays(today, c.days) }));
  const isPreset = options.some((o) => o.day === value);
  return (
    <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <View style={styles.row}>
        {!isPreset && value && <Button label={formatDay(value, today)} variant="primary" onPress={() => onChange(value)} />}
        {options.map((o) => (
          <Button key={o.label} label={o.label} variant={o.day === value ? 'primary' : 'secondary'} onPress={() => onChange(o.day)} />
        ))}
      </View>
      {value && (
        <Text variant="caption" tone="muted">
          Due {formatDay(value, today)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
