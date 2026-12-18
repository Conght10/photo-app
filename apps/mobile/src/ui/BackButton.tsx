import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { ChevronLeftIcon } from './icons';
import { commonStrings } from './strings';
import { color, layout, minTouch } from './tokens';

const ICON = 22;

/** Quay lại màn trước; không còn gì để quay (mở thẳng vào màn này) → về Hôm nay. */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/today');
}

/**
 * Nút quay lại DUY NHẤT của app (docs/19 §4): chỉ icon chevron, vùng chạm 44×44, mép icon thẳng hàng với lề nội dung 24px.
 * Không có chữ bên cạnh; nhãn đọc màn hình đi qua `accessibilityLabel` (vd. "Đổi email" ở bước nhập mã).
 */
export function BackButton({
  onPress = goBack,
  label = commonStrings.back,
}: {
  onPress?: () => void;
  label?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
    >
      <ChevronLeftIcon size={ICON} color={color.accent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Icon căn giữa trong 44px → lùi (44-22)/2 để nét icon nằm đúng lề nội dung.
  btn: {
    width: minTouch,
    height: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -(minTouch - ICON) / 2,
  },
  pressed: { opacity: 0.5 },
});

/** Lề ngang của thanh trên cùng = lề nội dung. */
export const TOP_BAR_PADDING_X = layout.screenPaddingX;
