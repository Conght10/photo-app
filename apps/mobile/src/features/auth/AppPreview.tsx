import { StyleSheet, Text, View } from 'react-native';
import { LinkIcon } from '@/ui/icons';
import { color, fontSize, fonts, radius, spacing } from '@/ui/tokens';
import { authStrings as s } from './strings';

const p = s.preview;

/**
 * Khung điện thoại minh hoạ màn Hôm nay (M3): lịch trong ngày, thẻ khách báo đã chuyển cọc,
 * nút chia sẻ link. Dựng tĩnh bằng token thật; tên/giá là ví dụ, có chú thích "Minh hoạ".
 */
export function AppPreview() {
  return (
    <View style={styles.wrap}>
      <View accessible accessibilityLabel={p.a11y} style={styles.phone}>
        <View style={styles.notch} />
        <View style={styles.screen}>
          <Text style={styles.date}>{p.date}</Text>
          <Text style={styles.today}>{p.today}</Text>

          <View style={styles.claim}>
            <View style={styles.claimTexts}>
              <Text style={styles.claimLabel}>{p.claimed}</Text>
              <Text style={styles.amount}>{p.amount}</Text>
            </View>
            <View style={styles.confirm}>
              <Text style={styles.confirmText}>{p.confirm}</Text>
            </View>
          </View>

          <View style={styles.list}>
            {p.sessions.map((x, i) => (
              <View key={x.time} style={[styles.row, i > 0 && styles.rowBorder]}>
                <Text style={styles.time}>{x.time}</Text>
                <View style={styles.rowTexts}>
                  <Text style={styles.title}>{x.title}</Text>
                  <Text style={styles.client}>{x.client}</Text>
                </View>
                <View style={[styles.chip, i === 0 ? styles.chipOk : styles.chipWait]}>
                  <Text style={[styles.chipText, i === 0 ? styles.okText : styles.waitText]}>
                    {x.status}
                  </Text>
                </View>
              </View>
            ))}
          </View>

          <View style={styles.share}>
            <LinkIcon size={16} color={color.neutral[600]} />
            <Text style={styles.link} numberOfLines={1}>
              {p.link}
            </Text>
            <View style={styles.shareBtn}>
              <Text style={styles.shareText}>{p.share}</Text>
            </View>
          </View>
        </View>
      </View>
      <Text style={styles.caption}>{p.caption}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing[2], marginTop: spacing[4] },
  phone: {
    width: '86%',
    maxWidth: 320,
    padding: 8,
    paddingTop: 10,
    borderRadius: 36,
    backgroundColor: color.neutral[900],
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 6,
  },
  notch: {
    alignSelf: 'center',
    width: 72,
    height: 6,
    marginBottom: 8,
    borderRadius: 3,
    backgroundColor: color.neutral[800],
  },
  screen: {
    gap: spacing[3],
    padding: spacing[3],
    paddingTop: spacing[4],
    borderRadius: 28,
    backgroundColor: color.neutral[50],
  },
  date: { ...fonts.medium, fontSize: 11, color: color.neutral[600] },
  today: {
    ...fonts.display,
    marginTop: -spacing[2],
    fontSize: fontSize.xl,
    color: color.neutral[900],
  },
  claim: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    padding: spacing[3],
    borderRadius: radius.card,
    backgroundColor: color.warningBg,
    borderWidth: 1,
    borderColor: color.warning,
  },
  claimTexts: { flex: 1, gap: 2 },
  claimLabel: { ...fonts.medium, fontSize: 11, color: color.warningFg },
  amount: {
    ...fonts.semibold,
    fontSize: fontSize.sm,
    color: color.neutral[900],
    fontVariant: ['tabular-nums'],
  },
  confirm: {
    paddingHorizontal: spacing[3],
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: color.primary,
  },
  confirmText: { ...fonts.semibold, fontSize: fontSize.xs, color: color.white },
  list: {
    borderRadius: radius.card,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.neutral[200],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], padding: spacing[3] },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.neutral[200] },
  time: {
    ...fonts.semibold,
    width: 40,
    fontSize: fontSize.sm,
    color: color.neutral[900],
    fontVariant: ['tabular-nums'],
  },
  rowTexts: { flex: 1 },
  title: { ...fonts.semibold, fontSize: fontSize.xs, color: color.neutral[900] },
  client: { ...fonts.regular, fontSize: 11, color: color.neutral[600] },
  chip: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.pill },
  chipOk: { backgroundColor: color.successBg },
  chipWait: { backgroundColor: color.neutral[100] },
  chipText: { ...fonts.medium, fontSize: 10 },
  okText: { color: color.successFg },
  waitText: { color: color.neutral[800] },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    padding: spacing[2],
    paddingLeft: spacing[3],
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.neutral[200],
  },
  link: { ...fonts.medium, flex: 1, fontSize: 11, color: color.neutral[800] },
  shareBtn: {
    paddingHorizontal: spacing[3],
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: color.neutral[100],
  },
  shareText: { ...fonts.semibold, fontSize: 11, color: color.neutral[900] },
  caption: { ...fonts.regular, fontSize: fontSize.xs, color: color.neutral[600] },
});
