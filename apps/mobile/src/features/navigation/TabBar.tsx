import type { ComponentType } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import * as Haptics from 'expo-haptics';
import { ChatCircle, House, ListBullets, Package, Plus, type IconProps } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, radius, space } from '@/theme/tokens';
import { Icon, Text } from '@/ui';

const tabs: Record<string, { label: string; icon: ComponentType<IconProps> }> = {
  index: { label: 'Home', icon: House },
  activity: { label: 'Activity', icon: ListBullets },
  stock: { label: 'Stock', icon: Package },
  assistant: { label: 'Ask Clario', icon: ChatCircle },
};

// Four tabs with a + in the middle that opens "record a sale" from anywhere.
export function TabBar({ state, navigation, insets }: BottomTabBarProps) {
  const { colors } = useTheme();

  const item = (routeIndex: number) => {
    const route = state.routes[routeIndex];
    const tab = tabs[route.name];
    if (!tab) return null;
    const focused = state.index === routeIndex;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={tab.label}
        onPress={() => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            Haptics.selectionAsync().catch(() => {});
            navigation.navigate(route.name);
          }
        }}
        style={styles.tab}
      >
        <Icon as={tab.icon} size={24} color={focused ? 'brand' : 'inkMuted'} weight={focused ? 'fill' : 'regular'} />
        <Text variant="micro" tone={focused ? 'brand' : 'muted'} numberOfLines={1}>
          {tab.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.rule, paddingBottom: Math.max(insets.bottom, space[2]) }]}>
      {item(0)}
      {item(1)}
      <View style={styles.plusSlot}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
            router.push('/new');
          }}
          accessibilityRole="button"
          accessibilityLabel="Record something"
          style={({ pressed }) => [
            styles.plus,
            { backgroundColor: colors.brand, shadowColor: colors.shadow },
            pressed && { transform: [{ scale: 0.95 }] },
          ]}
        >
          <Icon as={Plus} size={28} color="onBrand" weight="bold" />
        </Pressable>
      </View>
      {item(2)}
      {item(3)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-start', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space[2], minHeight: layout.tabBarHeight },
  tab: { flex: 1, alignItems: 'center', gap: 3, minHeight: layout.minTouch, justifyContent: 'center' },
  plusSlot: { flex: 1, alignItems: 'center' },
  plus: {
    width: 56,
    height: 56,
    borderRadius: radius.action,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
    shadowOpacity: 1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
