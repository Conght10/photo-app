import type { ReactNode } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Button } from './Button';
import { GlassSurface } from './GlassSurface';
import { color, radius, shadows, spacing, text } from './tokens';

type Props = {
  visible: boolean;
  /** Câu hỏi ("Huỷ lịch này?"). */
  title: string;
  /** Một câu nói hậu quả. */
  body?: string;
  /** Nội dung thêm giữa câu và nút (vd. số tiền, ô nhập). */
  children?: ReactNode;
  /** Nhãn nút chính: động từ cụ thể ("Huỷ lịch", "Đã nhận cọc"), không "Có/Không". */
  confirmLabel: string;
  /** Nhãn nút an toàn ("Giữ lịch", "Ở lại"). */
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** `danger` = nút chính đỏ (huỷ/xoá). Mặc định ink. */
  tone?: 'default' | 'danger';
  /** Đang xử lý: nút chính hiện spinner, không bấm được. */
  loading?: boolean;
  /** Vô hiệu nút chính (vd. ô nhập chưa hợp lệ). */
  confirmDisabled?: boolean;
};

/**
 * Hộp xác nhận (docs/20 §2.20, T7): lớp phủ tối nhẹ, viền kính 28, lõi trắng đặc, padding 24.
 * Tiêu đề là câu hỏi → một câu hậu quả → (slot) → nút chính → nút an toàn. Chỉ dùng cho việc tiền / không hoàn tác.
 * Xác nhận cọc = 2 chạm: nút chính ở màn → nút chính trong hộp này (không có bước xem lại thứ ba).
 */
export function ConfirmDialog({
  visible,
  title,
  body,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  tone = 'default',
  loading = false,
  confirmDisabled = false,
}: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.scrim}>
        <GlassSurface radius={radius.glass} style={[styles.glass, shadows.overlay]}>
          <View style={styles.core} accessibilityViewIsModal accessibilityRole="alert">
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            {body ? <Text style={styles.body}>{body}</Text> : null}
            {children}
            <View style={styles.actions}>
              <Button
                label={confirmLabel}
                variant={tone === 'danger' ? 'danger' : 'primary'}
                onPress={onConfirm}
                loading={loading}
                disabled={confirmDisabled}
              />
              <Button label={cancelLabel} variant="secondary" onPress={onCancel} disabled={loading} />
            </View>
          </View>
        </GlassSurface>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing[6],
    backgroundColor: color.scrim,
  },
  glass: { padding: spacing[2] },
  core: {
    gap: spacing[3],
    padding: spacing[6],
    backgroundColor: color.surface,
    borderRadius: radius.glass - spacing[2],
  },
  title: { ...text.cardTitle },
  body: { ...text.body },
  actions: { gap: spacing[2], marginTop: spacing[2] },
});
