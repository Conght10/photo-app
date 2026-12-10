import { Pressable, StyleSheet, Text } from 'react-native';
import { color, fontSize, minTouch, radius, spacing, fonts } from './tokens';

type Tone = 'warning' | 'danger' | 'neutral' | 'info';

const BG: Record<Tone, string> = {
  warning: color.warningBg,
  danger: color.dangerBg,
  neutral: color.neutral[100],
  info: color.infoBg,
};
const FG: Record<Tone, string> = {
  warning: color.neutral[900],
  danger: color.dangerFg,
  neutral: color.neutral[800],
  info: color.neutral[900],
};

export function Banner({
  text,
  tone = 'warning',
  onPress,
}: {
  text: string;
  tone?: Tone;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      onPress={onPress}
      disabled={!onPress}
      style={[styles.box, { backgroundColor: BG[tone] }]}
    >
      <Text style={[styles.text, { color: FG[tone] }]}>{text}</Text>
      {onPress ? <Text style={[styles.chevron, { color: FG[tone] }]}>›</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.card,
  },
  text: { ...fonts.semibold, flex: 1, fontSize: fontSize.sm },
  chevron: { ...fonts.regular, fontSize: fontSize.lg },
});
