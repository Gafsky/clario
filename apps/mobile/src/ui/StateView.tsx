import { useEffect, useRef, type ComponentType } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import type { IconProps } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button } from './Button';
import { Tile } from './Tile';
import { Text } from './Text';

type Props = {
  icon: ComponentType<IconProps>;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void };
  tone?: 'neutral' | 'error';
};

// Empty, error, offline and no-permission screens all share this shape, so
// no screen is ever left blank.
export function StateView({ icon, title, body, action, tone = 'neutral' }: Props) {
  return (
    <View style={styles.state} accessibilityRole={tone === 'error' ? 'alert' : undefined}>
      <Tile icon={icon} tone={tone === 'error' ? 'loss' : 'brand'} size={56} />
      <View style={styles.text}>
        <Text variant="heading" align="center">
          {title}
        </Text>
        {body && (
          <Text variant="body" tone="muted" align="center">
            {body}
          </Text>
        )}
      </View>
      {action && <Button label={action.label} onPress={action.onPress} variant={tone === 'error' ? 'secondary' : 'primary'} />}
    </View>
  );
}

// Placeholder rows shaped like the content that's loading.
export function LoadingRows({ count = 3 }: { count?: number }) {
  const { colors, reduceMotion } = useTheme();
  const pulse = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduceMotion]);

  return (
    <View accessible accessibilityLabel="Loading" accessibilityState={{ busy: true }}>
      {Array.from({ length: count }, (_, i) => (
        <Animated.View key={i} style={[styles.skeletonRow, { opacity: pulse }]}>
          <View style={[styles.skeletonTile, { backgroundColor: colors.sunken }]} />
          <View style={styles.skeletonMain}>
            <View style={[styles.bar, { width: '60%', backgroundColor: colors.sunken }]} />
            <View style={[styles.bar, styles.barSmall, { width: '35%', backgroundColor: colors.sunken }]} />
          </View>
          <View style={[styles.bar, { width: 64, backgroundColor: colors.sunken }]} />
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  state: { alignItems: 'center', gap: space[4], paddingVertical: space[10], paddingHorizontal: space[6] },
  text: { gap: space[1.5], alignItems: 'center' },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', minHeight: 60, gap: space[3] },
  skeletonTile: { width: 38, height: 38, borderRadius: radius.tile },
  skeletonMain: { flex: 1, gap: space[2] },
  bar: { height: 12, borderRadius: radius.sm },
  barSmall: { height: 9 },
});
