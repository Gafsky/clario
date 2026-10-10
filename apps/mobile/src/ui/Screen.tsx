import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, space } from '@/theme/tokens';

type Props = {
  children: ReactNode;
  header?: ReactNode; // stays put above the scrolling content
  footer?: ReactNode; // docked at the bottom, inside thumb reach, above the keyboard
  scroll?: boolean;
  refreshing?: boolean; // pull down to refresh, when onRefresh is given
  onRefresh?: () => void;
};

export function Screen({ children, header, footer, scroll = true, refreshing = false, onRefresh }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const content = <View style={[styles.column, !scroll && styles.fill]}>{children}</View>;

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.canvas, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {header && <View style={styles.headerWrap}>{header}</View>}
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: footer ? space[6] : insets.bottom + space[8] }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          refreshControl={
            onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} colors={[colors.brand]} /> : undefined
          }
        >
          {content}
        </ScrollView>
      ) : (
        <View style={[styles.scroll, styles.fill]}>{content}</View>
      )}
      {footer && (
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.canvas, borderTopColor: colors.rule, paddingBottom: Math.max(insets.bottom, space[4]) },
          ]}
        >
          <View style={styles.column}>{footer}</View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  headerWrap: { paddingHorizontal: layout.gutter },
  scroll: { paddingHorizontal: layout.gutter, paddingTop: space[4] },
  column: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  footer: {
    paddingHorizontal: layout.gutter,
    paddingTop: space[3],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
