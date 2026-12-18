import { Tabs } from 'expo-router';
import { GlassTabBar, OWNER_TAB_ICONS } from '@/ui/GlassTabBar';
import { commonStrings } from '@/ui/strings';

const t = commonStrings.tabs;

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <GlassTabBar {...props} icons={OWNER_TAB_ICONS} fab />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="today" options={{ title: t.today }} />
      <Tabs.Screen name="calendar" options={{ title: t.calendar }} />
      <Tabs.Screen name="clients" options={{ title: t.clients }} />
      <Tabs.Screen name="settings" options={{ title: t.settings }} />
    </Tabs>
  );
}
