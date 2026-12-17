import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import { LinkIcon } from '@/ui/icons';
import { backdrop, color, fonts, radius, spacing, surface, text } from '@/ui/tokens';
import { authStrings as s } from './strings';

const p = s.preview;
const CHIP = [color.status.success, color.status.warning] as const;

/**
 * Khung điện thoại minh hoạ màn Hôm nay (M3, ADR-019): nền gradient, thẻ khách báo đã chuyển cọc (ấm),
 * lịch trong ngày trong một thẻ, nút chia sẻ link. Dựng tĩnh bằng token thật; tên/giá là ví dụ, nhãn truy cập nói rõ là minh hoạ.
 */
export function AppPreview() {
  return (
    <View style={styles.wrap}>
      <View accessible accessibilityLabel={p.a11y} style={styles.phone}>
        <View style={styles.notch} />
        <LinearGradient colors={[...backdrop.app.linear3]} style={styles.screen}>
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
            {p.sessions.map((x, i) => {
              const tone = CHIP[i === 0 ? 0 : 1];
              return (
                <View key={x.time} style={[styles.row, i > 0 && styles.rowBorder]}>
                  <Text style={styles.time}>{x.time}</Text>
                  <View style={styles.rowTexts}>
                    <Text style={styles.title}>{x.title}</Text>
                    <Text style={styles.client}>{x.client}</Text>
                  </View>
                  <View style={[styles.chip, { backgroundColor: tone.bg }]}>
                    <Text style={[styles.chipText, { color: tone.fg }]}>{x.status}</Text>
                  </View>
                </View>
              );
            })}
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
        </LinearGradient>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing[2] },
  phone: {
    width: '88%',
    maxWidth: 320,
    padding: 8,
    paddingTop: 10,
    borderRadius: 36,
    backgroundColor: color.phoneFrame,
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
    overflow: 'hidden',
  },
  date: { ...text.eyebrow, fontSize: 10, lineHeight: 14 },
  today: { ...text.display, marginTop: -spacing[2], fontSize: 24, lineHeight: 30 },
  claim: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    padding: spacing[3],
    borderRadius: radius.inner,
    backgroundColor: color.claimedCard.bg,
    borderWidth: 1,
    borderColor: color.claimedCard.border,
  },
  claimTexts: { flex: 1, gap: 2 },
  claimLabel: { ...fonts.semibold, fontSize: 11, color: color.warm.label },
  amount: { ...text.numeric, ...fonts.bold, fontSize: 15, color: color.neutral[900] },
  confirm: {
    paddingHorizontal: spacing[3],
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: color.ink,
  },
  confirmText: { ...fonts.bold, fontSize: 12, color: color.white },
  // Nền đặc: trên Android bóng elevation lộ xuyên qua nền trong mờ thành một khối sáng thụt vào sau các hàng.
  list: { ...surface.cardSolid, borderRadius: radius.inner },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], padding: spacing[3] },
  rowBorder: { borderTopWidth: 1, borderTopColor: color.divider },
  time: { ...text.numeric, width: 42, fontSize: 14, color: color.neutral[900] },
  rowTexts: { flex: 1 },
  title: { ...fonts.semibold, fontSize: 12, color: color.neutral[900] },
  client: { ...fonts.medium, fontSize: 11, color: color.neutral[600] },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  chipText: { ...fonts.bold, fontSize: 10 },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    padding: spacing[2],
    paddingLeft: spacing[3],
    borderRadius: radius.pill,
    backgroundColor: color.card.bg,
    borderWidth: 1,
    borderColor: color.card.border,
  },
  link: { ...fonts.medium, flex: 1, fontSize: 11, color: color.neutral[800] },
  shareBtn: {
    paddingHorizontal: spacing[3],
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: color.secondary,
  },
  shareText: { ...fonts.semibold, fontSize: 11, color: color.neutral[900] },
});
