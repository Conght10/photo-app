import { StyleSheet, Text, View } from 'react-native';
import { color, fontSize, fonts, radius, spacing } from '@/ui/tokens';
import { authStrings as s } from './strings';

const p = s.preview;

/**
 * Minh hoạ tĩnh hai thành phần thật của app (thẻ cọc ở Hôm nay + hàng lịch) — cho thợ thấy
 * app làm gì trước khi đăng ký. Có nhãn "Minh hoạ"; không phải dữ liệu thật.
 */
export function IntroPreview() {
  return (
    <View
      accessible
      accessibilityLabel={`${p.label}: ${p.claimed} ${p.amount}. ${p.time} ${p.session}, ${p.status}.`}
      style={styles.wrap}
    >
      <Text style={styles.caption}>{p.label}</Text>
      <View style={[styles.card, styles.claim]}>
        <View style={styles.claimTexts}>
          <View style={styles.claimHead}>
            <View style={styles.dot} />
            <Text style={styles.claimLabel}>{p.claimed}</Text>
          </View>
          <Text style={styles.amount}>{p.amount}</Text>
        </View>
        <View style={styles.confirm}>
          <Text style={styles.confirmText}>{p.confirm}</Text>
        </View>
      </View>
      <View style={[styles.card, styles.schedule]}>
        <Text style={styles.time}>{p.time}</Text>
        <View style={styles.rule} />
        <View style={styles.scheduleTexts}>
          <Text style={styles.session}>{p.session}</Text>
          <Text style={styles.client}>{p.client}</Text>
        </View>
        <View style={styles.chip}>
          <Text style={styles.chipText}>{p.status}</Text>
        </View>
      </View>
    </View>
  );
}

const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.08,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 8 },
  elevation: 3,
} as const;

const styles = StyleSheet.create({
  wrap: { gap: spacing[2], paddingVertical: spacing[2] },
  caption: {
    ...fonts.medium,
    alignSelf: 'flex-end',
    fontSize: fontSize.xs,
    color: color.neutral[600],
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    padding: spacing[3],
    paddingLeft: spacing[4],
    borderRadius: 16,
    backgroundColor: color.surface,
    ...shadow,
  },
  claim: { backgroundColor: color.warningBg, marginRight: spacing[6] },
  claimTexts: { flex: 1, gap: 2 },
  claimHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.warning },
  claimLabel: { ...fonts.medium, fontSize: fontSize.xs, color: color.warningFg },
  amount: {
    ...fonts.semibold,
    fontSize: fontSize.base,
    color: color.neutral[900],
    fontVariant: ['tabular-nums'],
  },
  confirm: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.button,
    backgroundColor: color.primary,
  },
  confirmText: { ...fonts.semibold, fontSize: fontSize.sm, color: color.white },
  schedule: { marginLeft: spacing[6] },
  time: {
    ...fonts.semibold,
    fontSize: fontSize.base,
    color: color.neutral[900],
    fontVariant: ['tabular-nums'],
  },
  rule: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: color.neutral[200],
  },
  scheduleTexts: { flex: 1, gap: 2 },
  session: { ...fonts.semibold, fontSize: fontSize.sm, color: color.neutral[900] },
  client: { ...fonts.regular, fontSize: fontSize.xs, color: color.neutral[600] },
  chip: {
    paddingHorizontal: spacing[2],
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: color.successBg,
  },
  chipText: { ...fonts.medium, fontSize: fontSize.xs, color: color.successFg },
});
