// UI: M1 — header → hero → minh hoạ app → 3 lợi ích một dòng → CTA ghim ở chân (một nút chính duy nhất).
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { setAppMode } from '@/data/app-mode-store';
import { customerModeEnabled } from '@/lib/env';
import { BOTTOM_BAR_CLEARANCE, BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/Text';
import { CalendarIcon, LinkIcon, QrIcon } from '@/ui/icons';
import { color, radius, spacing, text } from '@/ui/tokens';
import { AppPreview } from './AppPreview';
import { Brand } from './Brand';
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
        <Brand name={s.appName} />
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

      {customerModeEnabled ? (
        <Button
          compact
          variant="ghost"
          label={s.findPhotographerLink}
          onPress={() => {
            setAppMode('customer');
            router.replace('/discover');
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hero: { gap: spacing[2] },
  heroBody: { ...text.body, color: color.neutral[600] },
  group: { gap: spacing[3] },
  list: { gap: spacing[3] },
  item: { flexDirection: 'row', gap: spacing[3], alignItems: 'center' },
  benefitIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.inner,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.inkTint,
  },
  itemTitle: { flex: 1, ...text.rowPrimary },
});
