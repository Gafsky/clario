import { isValidElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { CheckCircle, Info, WarningCircle, XCircle } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space, type Palette } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

type Tone = 'info' | 'success' | 'warning' | 'error';

const looks = {
  info: { icon: Info, fg: 'ink', bg: 'sunken' },
  success: { icon: CheckCircle, fg: 'gain', bg: 'gainSoft' },
  warning: { icon: WarningCircle, fg: 'warn', bg: 'warnSoft' },
  error: { icon: XCircle, fg: 'loss', bg: 'lossSoft' },
} as const satisfies Record<Tone, { icon: unknown; fg: keyof Palette; bg: keyof Palette }>;

type Props = { tone?: Tone; title: string; children?: ReactNode; action?: ReactNode };

// Inline message. Colour is never the only signal: every tone has its own icon.
export function Notice({ tone = 'info', title, children, action }: Props) {
  const { colors } = useTheme();
  const look = looks[tone];
  return (
    <View
      style={[styles.wrap, { backgroundColor: colors[look.bg] }]}
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
    >
      <Icon as={look.icon} color={look.fg} weight="fill" />
      <View style={styles.body}>
        <Text variant="label" tone={look.fg}>
          {title}
        </Text>
        {children != null && children !== false && !isValidElement(children) ? (
          <Text variant="caption" tone="ink">
            {children}
          </Text>
        ) : (
          children
        )}
        {action && <View style={styles.action}>{action}</View>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: space[3], padding: space[4], borderRadius: radius.tile + 2 },
  body: { flex: 1, gap: space[1] },
  action: { marginTop: space[2], alignItems: 'flex-start' },
});
