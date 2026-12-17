import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { color, progress, radius } from './tokens';

const STRIPES = 24;
/** Sọc chéo (xấp xỉ repeating-linear-gradient) bằng các điểm dừng cứng. */
const STRIPE_COLORS = Array.from({ length: STRIPES * 2 }, (_, i) =>
  Math.floor(i / 2) % 2 === 0 ? color.warm.stripeA : color.warm.stripeB,
) as unknown as [string, string, ...string[]];
const STRIPE_STOPS = Array.from({ length: STRIPES * 2 }, (_, i) =>
  i % 2 === 0 ? Math.floor(i / 2) / STRIPES : (Math.floor(i / 2) + 1) / STRIPES,
) as unknown as [number, number, ...number[]];

type Props = {
  /** `step`: thanh bước thiết lập (cao 8, fill ink). `deposit`: thanh cọc (cao 12, fill success; sọc hổ phách nếu `striped`). */
  variant?: 'step' | 'deposit';
  /** 0–100. */
  percent: number;
  /** Chỉ cho `deposit`: khách báo đã chuyển nhưng thợ chưa xác nhận → sọc (ADR-006: không để trông như đã nhận). */
  striped?: boolean;
  accessibilityLabel: string;
};

/** Thanh tiến độ pill (docs/20 §2.14). `accessibilityRole="progressbar"` + giá trị 0–100. */
export function ProgressBar({ variant = 'step', percent, striped = false, accessibilityLabel }: Props) {
  const height = progress[variant];
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      style={[styles.track, { height }]}
    >
      {pct > 0 ? (
        variant === 'deposit' && striped ? (
          <LinearGradient
            colors={STRIPE_COLORS}
            locations={STRIPE_STOPS}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ width: `${pct}%`, height }}
          />
        ) : (
          <View
            style={{
              width: `${pct}%`,
              height,
              backgroundColor: variant === 'deposit' ? color.status.success.fg : color.ink,
            }}
          />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: radius.pill, overflow: 'hidden', backgroundColor: color.divider },
});
