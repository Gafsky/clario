import { Text as RNText, type TextProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { type, type Palette, type TypeVariant } from '@/theme/tokens';

export type Tone = 'ink' | 'muted' | 'faint' | 'onInk' | 'accent' | 'gain' | 'loss' | 'warn';

const toneColor: Record<Tone, keyof Palette> = {
  ink: 'ink',
  muted: 'inkMuted',
  faint: 'inkFaint',
  onInk: 'onInk',
  accent: 'accent',
  gain: 'gain',
  loss: 'loss',
  warn: 'warn',
};

type Props = TextProps & {
  variant?: TypeVariant;
  tone?: Tone;
  align?: 'left' | 'center' | 'right';
};

export function Text({ variant = 'body', tone = 'ink', align, style, ...rest }: Props) {
  const { colors } = useTheme();
  const isFigure = variant.startsWith('figure');
  return (
    <RNText
      // Respect the phone's text size, but stop huge figures from breaking layouts.
      maxFontSizeMultiplier={isFigure || variant === 'voiceLarge' ? 1.4 : 1.8}
      style={[type[variant], { color: colors[toneColor[tone]], textAlign: align }, style]}
      {...rest}
    />
  );
}
