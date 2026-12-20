// UI: K0 — chào, giới thiệu & chọn chế độ (Intro, biến thể hai lựa chọn). Không gọi RPC; chỉ lưu `app_mode` cục bộ.
// Dùng `push` (không `replace`) để Back/cử chỉ vuốt quay lại K0 chọn lại.
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { setAppMode } from '@/data/app-mode-store';
import { Brand } from '@/features/auth/Brand';
import { signInHref } from '@/lib/sign-in-gate';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/Text';
import { CalendarIcon, SearchIcon } from '@/ui/icons';
import { color, radius, spacing, text } from '@/ui/tokens';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.welcome;
const SIDE_ICON = { customer: SearchIcon, photographer: CalendarIcon } as const;

export function WelcomeScreen() {
  return (
    <Screen>
      <View style={styles.top}>
        <Brand name={s.brand} />
        <Button
          compact
          variant="ghost"
          label={s.signIn}
          onPress={() => router.push(signInHref('account', '/'))}
        />
      </View>

      <View style={styles.hero}>
        <Text style={text.eyebrow}>{s.eyebrow}</Text>
        <Text accessibilityRole="header" style={text.displayLong}>
          {s.title}
        </Text>
        <Text style={styles.heroBody}>{s.body}</Text>
      </View>

      <Card style={styles.list}>
        {s.sides.map((side) => {
          const Icon = SIDE_ICON[side.key];
          return (
            <View key={side.key} style={styles.item}>
              <View style={styles.icon}>
                <Icon size={20} color={color.ink} />
              </View>
              <View style={styles.itemText}>
                <Text style={text.cardTitle}>{side.title}</Text>
                <Text style={styles.itemBody}>{side.body}</Text>
              </View>
            </View>
          );
        })}
      </Card>

      <View style={styles.choices}>
        <SectionHeader>{s.choiceTitle}</SectionHeader>
        <Button
          size="lg"
          label={s.findPhotographer}
          onPress={() => {
            setAppMode('customer');
            router.push('/discover');
          }}
        />
        <Button
          size="lg"
          variant="secondary"
          label={s.iAmPhotographer}
          onPress={() => {
            setAppMode('owner');
            router.push('/login');
          }}
        />
        <Text style={styles.caption}>{s.changeLater}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hero: { gap: spacing[2] },
  heroBody: { ...text.body, color: color.neutral[600] },
  list: { gap: spacing[3] },
  item: { flexDirection: 'row', gap: spacing[3], alignItems: 'center' },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.inner,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.inkTint,
  },
  itemText: { flex: 1, gap: 2 },
  itemBody: { ...text.secondary },
  choices: { gap: spacing[3] },
  caption: { ...text.caption },
});
