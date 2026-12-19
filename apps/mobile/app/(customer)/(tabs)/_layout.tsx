import { Tabs } from 'expo-router';
import { customerScreenStrings } from '@/features/customer/strings';
import { CUSTOMER_TAB_ICONS, GlassTabBar } from '@/ui/GlassTabBar';

const t = customerScreenStrings.tabs;

export default function CustomerTabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <GlassTabBar {...props} icons={CUSTOMER_TAB_ICONS} fab={false} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="discover" options={{ title: t.discover }} />
      <Tabs.Screen name="saved" options={{ title: t.saved }} />
      <Tabs.Screen name="appointments" options={{ title: t.appointments }} />
      <Tabs.Screen name="account" options={{ title: t.account }} />
    </Tabs>
  );
}
