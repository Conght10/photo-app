import { StyleSheet, Text, View } from 'react-native';
import { Choice } from './Choice';
import { commonStrings } from './strings';
import { color, spacing, text } from './tokens';

export type TimeSlot = { time: string; disabled?: boolean };

const GROUPS = [
  { key: 'morning', from: 0, to: 12 },
  { key: 'afternoon', from: 12, to: 18 },
  { key: 'evening', from: 18, to: 24 },
] as const;

/**
 * Lưới giờ (docs/20 §2.4): nhóm Sáng (<12h) / Chiều (12–17h) / Tối (≥18h) bằng các `Choice`; nhóm rỗng không hiện.
 * `time` dạng "HH:MM" (24h). Ô vô hiệu = đã có lịch/hết giờ. `value` = giờ đang chọn hoặc null.
 */
export function TimeSlotGrid({
  slots,
  value,
  onChange,
  label,
}: {
  slots: readonly TimeSlot[];
  value: string | null;
  onChange: (time: string) => void;
  /** Nhãn truy cập của cả lưới (vd. "Giờ còn trống"). */
  label: string;
}) {
  return (
    <View accessibilityLabel={label} style={styles.wrap}>
      {GROUPS.map((g) => {
        const inGroup = slots.filter((s) => {
          const hour = Number(s.time.slice(0, 2));
          return hour >= g.from && hour < g.to;
        });
        if (inGroup.length === 0) return null;
        const groupLabel = commonStrings.timeGroups[g.key];
        return (
          <View key={g.key} style={styles.group}>
            <Text style={styles.groupLabel}>{groupLabel}</Text>
            <Choice
              label={`${label} — ${groupLabel}`}
              options={inGroup.map((s) => ({
                value: s.time,
                label: s.time,
                ...(s.disabled ? { disabled: true } : {}),
              }))}
              value={inGroup.some((s) => s.time === value) ? value : null}
              onChange={onChange}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing[3] },
  group: { gap: spacing[2] },
  groupLabel: { ...text.caption, color: color.neutral[600] },
});
