import { Pressable, StyleSheet, Text } from 'react-native';
import { color, fonts, minTouch, radius, spacing, text } from './tokens';

type Tone = 'warning' | 'danger' | 'neutral' | 'info';

const PAIR: Record<Tone, { bg: string; fg: string }> = {
  warning: color.status.warning,
  danger: color.status.danger,
  neutral: color.status.neutral,
  info: { bg: color.secondary, fg: color.accent },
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
  const { bg, fg } = PAIR[tone];
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      onPress={onPress}
      disabled={!onPress}
      style={[styles.box, { backgroundColor: bg }]}
    >
      <Text style={[styles.text, { color: fg }]}>{text}</Text>
      {onPress ? <Text style={[styles.chevron, { color: fg }]}>›</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: radius.inner,
  },
  text: { ...text.chip, flex: 1 },
  chevron: { ...fonts.regular, fontSize: 20, lineHeight: 24 },
});
