import * as Clipboard from 'expo-clipboard';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, minTouch, spacing, text } from '@/ui/tokens';
import { customerScreenStrings } from './strings';

/** Hàng "nhãn + giá trị + Sao chép" của K5 #3. Chữ luôn có (không chỉ QR) để đọc cho người dùng màn hình. */
export function CopyRow({
  label,
  value,
  copyValue,
  onCopied,
}: {
  label: string;
  value: string;
  /** Giá trị chép vào bộ nhớ tạm (mặc định = `value`; số tiền chép số trần). */
  copyValue?: string;
  onCopied: () => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.texts}>
        <Text style={text.caption}>{label}</Text>
        <Text selectable style={[text.rowPrimary, text.numeric]}>
          {value}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={customerScreenStrings.pay.copy(label.toLowerCase())}
        onPress={() => void Clipboard.setStringAsync(copyValue ?? value).then(onCopied)}
        style={({ pressed }) => [styles.copy, pressed && styles.pressed]}
      >
        <Text style={styles.copyText}>{customerScreenStrings.pay.copyShort}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: minTouch },
  texts: { flex: 1, gap: 2 },
  copy: { minHeight: minTouch, justifyContent: 'center', paddingHorizontal: spacing[2] },
  pressed: { opacity: 0.5 },
  copyText: { ...text.chip, color: color.accent },
});
