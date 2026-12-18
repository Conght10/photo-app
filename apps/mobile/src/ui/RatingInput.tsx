import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StarIcon } from './icons';
import { customerStrings } from './customer-strings';
import { color, minTouch, spacing, text } from './tokens';

type Props = {
  /** 0 hoặc `null` = chưa chọn. Bắt buộc chọn trước khi gửi (nơi gọi vô hiệu nút Gửi). */
  value: number | null;
  onChange: (value: number) => void;
  /** Nhãn nhóm cho trình đọc màn hình ("Đánh giá buổi chụp"). */
  accessibilityLabel: string;
};

const STARS = [1, 2, 3, 4, 5] as const;

/** Chọn số sao (docs/20 §2.41): 5 nút 44×44, chưa chọn = viền, đã chọn = tô đặc (không vàng) + chữ kết quả bên dưới. */
export function RatingInput({ value, onChange, accessibilityLabel }: Props) {
  const s = customerStrings.rating.input;
  const current = value ?? 0;
  return (
    <View style={styles.wrap}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={accessibilityLabel}
        style={styles.row}
      >
        {STARS.map((n) => (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityLabel={s.starA11y(n)}
            accessibilityState={{ selected: n === current }}
            onPress={() => onChange(n)}
            style={({ pressed }) => [styles.star, pressed && styles.pressed]}
          >
            <StarIcon size={32} color={color.neutral[900]} filled={n <= current} />
          </Pressable>
        ))}
      </View>
      <Text style={text.secondary}>{current > 0 ? s.result(current) : s.hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing[2] },
  row: { flexDirection: 'row', gap: spacing[1] },
  star: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
