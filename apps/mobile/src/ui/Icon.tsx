import type { ComponentType } from 'react';
import type { IconProps } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import type { Palette } from '@/theme/tokens';

// One icon family (Phosphor), one default size and weight, colours only from
// the palette — so icons look like they belong to the same product.
type Props = {
  as: ComponentType<IconProps>;
  size?: 16 | 20 | 24 | 28 | 32;
  color?: keyof Palette;
  weight?: 'regular' | 'bold' | 'fill';
};

export function Icon({ as: Glyph, size = 20, color = 'ink', weight = 'regular' }: Props) {
  const { colors } = useTheme();
  return <Glyph size={size} color={colors[color]} weight={weight} />;
}
