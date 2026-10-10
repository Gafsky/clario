import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, X } from '@/ui/icons';
import { space } from '@/theme/tokens';
import { IconButton } from './IconButton';
import { Text } from './Text';

type Props = {
  title?: string;
  kind?: 'back' | 'close'; // back for pushed screens, close for sheets
  right?: ReactNode;
  onLeave?: () => void;
};

// The one header layout every inner screen uses.
export function ScreenHeader({ title, kind = 'back', right, onLeave }: Props) {
  const leave = onLeave ?? (() => router.back());
  return (
    <View style={styles.row}>
      {kind === 'back' && <IconButton icon={ArrowLeft} label="Back" onPress={leave} />}
      <View style={styles.title}>
        {title && (
          <Text variant="heading" numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        )}
      </View>
      {right}
      {kind === 'close' && <IconButton icon={X} label="Close" onPress={leave} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingTop: space[3], paddingBottom: space[2], minHeight: 56 },
  title: { flex: 1 },
});
