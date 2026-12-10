import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { commonStrings } from '@/ui/strings';
import { color } from '@/ui/tokens';

const t = commonStrings.tabs;

function icon(glyph: string) {
  return function TabIcon({ color: tint }: { color: ColorValue }) {
    return <Text style={{ color: tint, fontSize: 18 }}>{glyph}</Text>;
  };
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: color.primary,
        tabBarInactiveTintColor: color.neutral[600],
        tabBarLabelStyle: { fontSize: 12 },
      }}
    >
      <Tabs.Screen
        name="today"
        options={{ title: t.today, headerShown: false, tabBarIcon: icon('◉') }}
      />
      <Tabs.Screen name="calendar" options={{ title: t.calendar, tabBarIcon: icon('▦') }} />
      <Tabs.Screen name="clients" options={{ title: t.clients, tabBarIcon: icon('☺') }} />
      <Tabs.Screen name="settings" options={{ title: t.settings, tabBarIcon: icon('⚙') }} />
    </Tabs>
  );
}
