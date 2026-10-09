import { Text as RNText, type TextProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { type, type Palette, type TypeVariant } from '@/theme/tokens';

export type Tone =
  | 'ink'
  | 'muted'
  | 'faint'
  | 'brand'
  | 'onBrand'
  | 'link'
  | 'onHero'
  | 'onHeroMuted'
  | 'heroChipText'
  | 'gain'
  | 'loss'
  | 'warn';

const toneColor: Record<Tone, keyof Palette> = {
  ink: 'ink',
  muted: 'inkMuted',
  faint: 'inkFaint',
  brand: 'brand',
  onBrand: 'onBrand',
  link: 'link',
  onHero: 'onHero',
  onHeroMuted: 'onHeroMuted',
  heroChipText: 'heroChipText',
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
  const big = variant.startsWith('figure') || variant === 'display';
  return (
    <RNText
      // Respect the phone's text size, but stop huge figures from breaking layouts.
      maxFontSizeMultiplier={big ? 1.3 : 1.8}
      style={[type[variant], { color: colors[toneColor[tone]], textAlign: align }, style]}
      {...rest}
    />
  );
}
