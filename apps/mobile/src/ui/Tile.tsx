import type { ComponentType } from 'react';
import { View } from 'react-native';
import type { IconProps } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Icon } from './Icon';

type Tone = 'neutral' | 'brand' | 'warn' | 'loss';

// An icon in a soft rounded square — the leading mark on list rows.
export function Tile({ icon, tone = 'neutral', size = 38 }: { icon: ComponentType<IconProps>; tone?: Tone; size?: number }) {
  const { colors } = useTheme();
  const bg = { neutral: colors.sunken, brand: colors.brandSoft, warn: colors.warnSoft, loss: colors.lossSoft }[tone];
  const fg = ({ neutral: 'ink', brand: 'brand', warn: 'warn', loss: 'loss' } as const)[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: radius.tile, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon as={icon} color={fg} size={20} />
    </View>
  );
}
