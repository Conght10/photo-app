// UI: M1 — header → hero → minh hoạ app → 3 lợi ích một dòng → CTA ghim ở chân (một nút chính duy nhất).
import { StyleSheet, Text, View } from 'react-native';
import { BOTTOM_BAR_CLEARANCE, BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/Text';
import { CalendarIcon, LinkIcon, QrIcon } from '@/ui/icons';
import { color, fonts, radius, spacing, text } from '@/ui/tokens';
import { AppPreview } from './AppPreview';
import { authStrings as s } from './strings';

const BENEFIT_ICON = { fast: LinkIcon, money: QrIcon, calendar: CalendarIcon } as const;

export function IntroScreen({
  onSignUp,
  onSignIn,
}: {
  onSignUp: () => void;
  onSignIn: () => void;
}) {
  return (
    <Screen
      safeTop
      bottomBarClearance={BOTTOM_BAR_CLEARANCE}
      bottomBar={
        <BottomBar>
          <Button size="lg" label={s.signUpCta} onPress={onSignUp} />
        </BottomBar>
      }
    >
      <View style={styles.top}>
        <View style={styles.brand}>
          <View style={styles.mark} aria-hidden>
            <Text style={styles.markText}>S</Text>
          </View>
          <Text style={styles.brandName}>{s.appName}</Text>
        </View>
        <Button compact variant="ghost" label={s.signIn} onPress={onSignIn} />
      </View>

      <View style={styles.hero}>
        <Text style={text.eyebrow}>{s.eyebrow}</Text>
        <Text accessibilityRole="header" style={text.displayLong}>
          {s.heroTitle}
        </Text>
        <Text style={styles.heroBody}>{s.heroBody}</Text>
      </View>

      <AppPreview />

      <View style={styles.group}>
        <SectionHeader>{s.benefitsTitle}</SectionHeader>
        <Card style={styles.list}>
          {s.benefits.map((b) => {
            const Icon = BENEFIT_ICON[b.key];
            return (
              <View key={b.key} style={styles.item}>
                <View style={styles.benefitIcon}>
                  <Icon size={20} color={color.ink} />
                </View>
                <Text style={styles.itemTitle}>{b.title}</Text>
              </View>
            );
          })}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  mark: {
    width: 32,
    height: 32,
    borderRadius: radius.inner,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.ink,
  },
  markText: { ...fonts.display, fontSize: 18, color: color.white },
  brandName: { ...fonts.display, fontSize: 18, color: color.neutral[900] },
  hero: { gap: spacing[2] },
  heroBody: { ...text.body, fontSize: 16, lineHeight: 24, color: color.neutral[600] },
  group: { gap: spacing[2] },
  list: { gap: spacing[4] },
  item: { flexDirection: 'row', gap: spacing[3], alignItems: 'center' },
  benefitIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.inner,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.inkTint,
  },
  itemTitle: { flex: 1, ...fonts.bold, fontSize: 16, color: color.neutral[900] },
});
