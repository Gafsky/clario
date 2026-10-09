import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Text } from './Text';

// The Clario mark: a "C" with a dot — the business, and the point Clario
// draws your attention to. Same geometry as the app icon (assets/brand).
export function LogoMark({ size = 40, variant = 'onHero' }: { size?: number; variant?: 'onHero' | 'brand' }) {
  const { colors } = useTheme();
  const tile = variant === 'onHero' ? colors.onHero : colors.hero;
  const stroke = variant === 'onHero' ? colors.hero : colors.onHero;
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" accessibilityElementsHidden importantForAccessibility="no">
      <Rect width={40} height={40} rx={12} fill={tile} />
      <Path d="M26.5 13.6A9 9 0 1 0 26.5 26.4" fill="none" stroke={stroke} strokeWidth={4.2} strokeLinecap="round" />
      <Circle cx={28.4} cy={20} r={2.6} fill={colors.mark} />
    </Svg>
  );
}

export function Wordmark({ tone = 'onHero' }: { tone?: 'onHero' | 'ink' }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }} accessible accessibilityLabel="Clario">
      <LogoMark size={40} variant={tone === 'onHero' ? 'onHero' : 'brand'} />
      <Text variant="title" tone={tone} style={{ fontSize: 24, letterSpacing: -0.6 }}>
        Clario
      </Text>
    </View>
  );
}
