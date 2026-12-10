import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import type { ComponentType } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassSurface } from './GlassSurface';
import { CalendarIcon, ClientsIcon, HomeIcon, PlusIcon, SettingsIcon } from './icons';
import { commonStrings } from './strings';
import { color, fonts, minTouch, spacing } from './tokens';

const ICONS: Record<string, ComponentType<{ color: string; size?: number }>> = {
  today: HomeIcon,
  calendar: CalendarIcon,
  clients: ClientsIcon,
  settings: SettingsIcon,
};

/** Tab bar kính dạng viên thuốc + nút + tròn tách riêng (ADR-016, mẫu "Liquid Glass"). */
export function GlassTabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View
      style={[styles.wrap, { bottom: Math.max(insets.bottom, spacing[2]) + spacing[2] }]}
      pointerEvents="box-none"
    >
      <View style={[styles.shadow, styles.pillShadow]}>
        <GlassSurface style={styles.pill}>
          {state.routes.map((route, index) => {
            const focused = index === state.index;
            const label = descriptors[route.key]?.options.title ?? route.name;
            const Icon = ICONS[route.name] ?? HomeIcon;
            const tint = focused ? color.neutral[900] : color.neutral[600];
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                onPress={() => navigateToTab(route.key)}
                style={[styles.tab, focused && styles.tabActive]}
              >
                <Icon color={tint} />
                <Text
                  style={[styles.label, { color: tint }, focused && styles.labelActive]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </GlassSurface>
      </View>
      <View style={styles.shadow}>
        <GlassSurface style={styles.fab} radius={32} interactive>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={commonStrings.newBookingA11y}
            onPress={() => router.push('/booking/new')}
            style={styles.fabPress}
          >
            <View style={styles.fabCore}>
              <PlusIcon color={color.white} />
            </View>
          </Pressable>
        </GlassSurface>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: spacing[3],
    right: spacing[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  shadow: {
    borderRadius: 32,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  pillShadow: { flex: 1 },
  pill: { flexDirection: 'row', padding: spacing[1], gap: 2 },
  tab: {
    flex: 1,
    minHeight: minTouch + 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: 24,
  },
  tabActive: { backgroundColor: 'rgba(255,255,255,0.85)' },
  label: { ...fonts.medium, fontSize: 11 },
  labelActive: { ...fonts.semibold },
  fab: { width: 64, height: 64 },
  fabPress: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  fabCore: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primary,
  },
});
