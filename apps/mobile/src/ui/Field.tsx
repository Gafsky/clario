import { forwardRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space, type as typeScale } from '@/theme/tokens';
import { Text } from './Text';

// The box border already shows focus; browsers (web previews only) would draw a
// second outline inside it. Phones never use this.
const noWebOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

export type FieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  helper?: string;
  error?: string | null;
  prefix?: ReactNode;
  large?: boolean; // big figure entry (amounts)
};

export const Field = forwardRef<TextInput, FieldProps>(function Field(
  { label, helper, error, prefix, large = false, onFocus, onBlur, ...input },
  ref,
) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.loss : focused ? colors.ink : colors.ruleStrong;

  return (
    <View style={styles.wrap}>
      <Text variant="label" tone="muted" nativeID={`${label}-label`}>
        {label}
      </Text>
      <View style={[styles.box, large && styles.boxLarge, { borderColor, backgroundColor: colors.surface }]}>
        {prefix}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? helper}
          placeholderTextColor={colors.inkMuted}
          selectionColor={colors.ink}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          maxFontSizeMultiplier={1.6}
          style={[large ? typeScale.figureLarge : typeScale.body, styles.input, noWebOutline, { color: colors.ink }]}
          {...input}
        />
      </View>
      {error ? (
        <Text variant="caption" tone="loss" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : helper ? (
        <Text variant="caption" tone="muted">
          {helper}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: 52,
    paddingHorizontal: space[4],
    borderWidth: 1,
    borderRadius: radius.tile + 2,
  },
  boxLarge: { minHeight: 64 },
  input: { flex: 1, paddingVertical: space[3] },
});
