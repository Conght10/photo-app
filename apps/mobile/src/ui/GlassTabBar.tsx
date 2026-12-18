import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import type { ComponentType } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassSurface } from './GlassSurface';
import { CalendarIcon, ClientsIcon, HomeIcon, PlusIcon, SettingsIcon } from './icons';
import { commonStrings } from './strings';
import { color, fonts, layout, radius, shadows, spacing, text } from './tokens';

const ICONS: Record<string, ComponentType<{ color: string; size?: number }>> = {
  today: HomeIcon,
  calendar: CalendarIcon,
  clients: ClientsIcon,
  settings: SettingsIcon,
};

const BAR_HEIGHT = 64;
const FAB_SIZE = 56;
/** Khe giữa nút + và tab bar. */
const FAB_GAP = 16;
/** Khoảng hở tối thiểu giữa nội dung cuộn cuối cùng và nút + (định nghĩa cục bộ, chưa có token). */
const CONTENT_GAP = 16;

/** Khoảng từ đáy màn tới đáy tab bar (tính cả safe-area dưới). */
export function tabBarBottom(insetBottom: number) {
  return Math.max(insetBottom, spacing[2]) + spacing[2];
}

/** Chỗ chừa dưới nội dung màn tab: đáy bar + bar 64 + khe 16 + nút + 56 + hở 16 (= 160 + max(inset dưới, 8); tối thiểu 168). */
export function tabContentClearance(insetBottom: number) {
  return tabBarBottom(insetBottom) + BAR_HEIGHT + FAB_GAP + FAB_SIZE + CONTENT_GAP;
}

/** Tab bar kính dạng viên thuốc dài hết chiều ngang (64) + nút + tròn 56 màu ink nổi phía trên, góc phải (ADR-016/019). */
export function GlassTabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View style={[styles.wrap, { bottom: tabBarBottom(insets.bottom) }]} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={commonStrings.newBookingA11y}
        onPress={() => router.push('/booking/new')}
        style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
      >
        <PlusIcon color={color.white} size={26} />
      </Pressable>
      <View style={[styles.pillShadow, shadows.glass]}>
        <GlassSurface style={styles.pill} radius={radius.pill}>
          {state.routes.map((route, index) => {
            const focused = index === state.index;
            const label = descriptors[route.key]?.options.title ?? route.name;
            const Icon = ICONS[route.name] ?? HomeIcon;
            const tint = focused ? color.accent : color.neutral[600];
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                onPress={() => navigateToTab(route.key)}
                style={styles.tab}
              >
                <Icon color={tint} size={24} />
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
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: layout.screenPaddingX,
    right: layout.screenPaddingX,
    alignItems: 'flex-end',
    gap: FAB_GAP,
  },
  pillShadow: { alignSelf: 'stretch', borderRadius: radius.pill },
  pill: { flexDirection: 'row', height: BAR_HEIGHT, paddingHorizontal: 6, alignItems: 'center' },
  tab: {
    flex: 1,
    height: BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  label: { ...text.tabLabel },
  labelActive: { ...fonts.bold },
  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.ink,
    ...Platform.select({
      android: { elevation: 6 },
      default: {
        shadowColor: color.ink,
        shadowOpacity: 0.3,
        shadowRadius: 15,
        shadowOffset: { width: 0, height: 10 },
      },
    }),
  },
  fabPressed: { backgroundColor: color.inkPressed },
});
