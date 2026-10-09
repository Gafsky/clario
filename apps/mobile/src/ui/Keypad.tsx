import { Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { AmountKey } from '@/lib/money';
import { Backspace } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  onKey: (key: AmountKey) => void;
  extraKey?: '00' | '.'; // bottom-left key: '.' for currencies that use decimals day to day
  compact?: boolean; // shorter keys for small phones
};

// Big, thumb-friendly number pad for amounts, so the phone keyboard never
// covers the screen and there are no letters to mistype. Hold ⌫ to clear.
export function Keypad({ onKey, extraKey = '00', compact = false }: Props) {
  const { colors } = useTheme();
  const keys: AmountKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', extraKey, '0', 'back'];
  return (
    <View style={styles.grid}>
      {keys.map((k) => (
        <Pressable
          key={k}
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            onKey(k);
          }}
          onLongPress={
            k === 'back'
              ? () => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                  onKey('clear');
                }
              : undefined
          }
          accessibilityRole="keyboardkey"
          accessibilityLabel={k === 'back' ? 'Delete' : k === '.' ? 'Decimal point' : k}
          accessibilityHint={k === 'back' ? 'Hold to clear the amount' : undefined}
          style={({ pressed }) => [styles.key, compact && styles.compact, pressed && { backgroundColor: colors.sunken }]}
        >
          {k === 'back' ? <Icon as={Backspace} size={24} /> : <Text style={styles.digit}>{k}</Text>}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  key: { width: '33.333%', height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: radius.tile },
  compact: { height: 44 },
  digit: { fontFamily: fonts.medium, fontSize: 24, lineHeight: 30 },
});
