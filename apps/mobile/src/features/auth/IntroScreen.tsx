// UI: M1 — header → hero → minh hoạ app → 3 lợi ích → 3 bước → CTA ghim ở chân (một nút chính duy nhất).
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { CalendarIcon, LinkIcon, QrIcon } from '@/ui/icons';
import { color, fontSize, fonts, spacing } from '@/ui/tokens';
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
      backdrop
      footer={
        <>
          <Button label={s.signUpCta} onPress={onSignUp} />
          <Text style={styles.trust}>{s.trustLine}</Text>
        </>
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

      <Text style={styles.eyebrow}>{s.eyebrow}</Text>
      <Text accessibilityRole="header" style={styles.hero}>
        {s.heroTitle}
      </Text>
      <Text style={styles.heroBody}>{s.heroBody}</Text>

      <AppPreview />

      <Text accessibilityRole="header" style={styles.section}>
        {s.benefitsTitle}
      </Text>
      <View style={styles.benefits}>
        {s.benefits.map((b) => {
          const Icon = BENEFIT_ICON[b.key];
          return (
            <View key={b.key} style={styles.benefit}>
              <View style={styles.benefitIcon}>
                <Icon size={20} color={color.neutral[900]} />
              </View>
              <View style={styles.stepTexts}>
                <Text style={styles.stepTitle}>{b.title}</Text>
                <Text style={styles.stepBody}>{b.body}</Text>
              </View>
            </View>
          );
        })}
      </View>

      <Text accessibilityRole="header" style={styles.section}>
        {s.howTitle}
      </Text>
      <View style={styles.steps}>
        {s.steps.map((step, i) => (
          <View key={step.title} style={styles.step}>
            <View style={styles.stepNo}>
              <Text style={styles.stepNoText}>{i + 1}</Text>
            </View>
            <View style={styles.stepTexts}>
              <Text style={styles.stepTitle}>{step.title}</Text>
              <Text style={styles.stepBody}>{step.body}</Text>
            </View>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  trust: {
    ...fonts.regular,
    textAlign: 'center',
    fontSize: fontSize.xs,
    color: color.neutral[600],
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  mark: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primary,
  },
  markText: { ...fonts.display, fontSize: fontSize.base, color: color.white },
  brandName: { ...fonts.semibold, fontSize: fontSize.base, color: color.neutral[900] },
  eyebrow: {
    ...fonts.semibold,
    marginTop: spacing[4],
    fontSize: fontSize.xs,
    color: color.neutral[600],
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  hero: { ...fonts.display, fontSize: 32, lineHeight: 40, color: color.neutral[900] },
  heroBody: {
    ...fonts.regular,
    fontSize: fontSize.base,
    lineHeight: 24,
    color: color.neutral[600],
  },
  section: {
    ...fonts.display,
    marginTop: spacing[6],
    fontSize: fontSize.xl,
    color: color.neutral[900],
  },
  benefits: { gap: spacing[4] },
  benefit: { flexDirection: 'row', gap: spacing[3], alignItems: 'flex-start' },
  benefitIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.neutral[200],
  },
  steps: { gap: spacing[4] },
  step: { flexDirection: 'row', gap: spacing[3], alignItems: 'flex-start' },
  stepNo: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primary,
  },
  stepNoText: {
    ...fonts.semibold,
    fontSize: fontSize.sm,
    color: color.white,
    fontVariant: ['tabular-nums'],
  },
  stepTexts: { flex: 1, gap: 2 },
  stepTitle: { ...fonts.semibold, fontSize: fontSize.base, color: color.neutral[900] },
  stepBody: { ...fonts.regular, fontSize: fontSize.sm, lineHeight: 20, color: color.neutral[600] },
});
