import { currencies, formatMoney, type CurrencyCode, type FormatOptions } from '@/lib/money';
import { Text, type Tone } from './Text';

type Props = FormatOptions & {
  minor: number;
  currency: CurrencyCode;
  variant?: 'figureHero' | 'figureEntry' | 'figureLarge' | 'figure' | 'figureSmall';
  // 'signed' colours by sign: green when positive, red when negative.
  tone?: Tone | 'signed';
  align?: 'left' | 'center' | 'right';
};

export function Money({ minor, currency, variant = 'figure', tone = 'ink', align, ...format }: Props) {
  const resolvedTone: Tone = tone === 'signed' ? (minor > 0 ? 'gain' : minor < 0 ? 'loss' : 'ink') : tone;
  const spoken = `${minor < 0 ? 'minus ' : ''}${formatMoney(Math.abs(minor), currency, { symbol: false })} ${currencies[currency].name}`;
  return (
    <Text variant={variant} tone={resolvedTone} align={align} accessibilityLabel={spoken} numberOfLines={1}>
      {formatMoney(minor, currency, format)}
    </Text>
  );
}
