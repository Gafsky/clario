import { Platform, Pressable, StyleSheet, TextInput, View, type TextStyle } from 'react-native';
import { MagnifyingGlass, X } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space, type as typeScale } from '@/theme/tokens';
import { Icon } from './Icon';

const noWebOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

type Props = { value: string; onChangeText: (v: string) => void; placeholder: string };

export function SearchField({ value, onChangeText, placeholder }: Props) {
  const { colors } = useTheme();
  return (
    <View style={[styles.box, { backgroundColor: colors.sunken }]}>
      <Icon as={MagnifyingGlass} size={20} color="inkMuted" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        autoCorrect={false}
        selectionColor={colors.brand}
        maxFontSizeMultiplier={1.6}
        style={[typeScale.body, styles.input, noWebOutline, { color: colors.ink }]}
      />
      {value !== '' && (
        <Pressable onPress={() => onChangeText('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={12}>
          <Icon as={X} size={16} color="inkMuted" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 46, borderRadius: radius.button, paddingHorizontal: space[3.5] },
  input: { flex: 1, paddingVertical: space[2] },
});
