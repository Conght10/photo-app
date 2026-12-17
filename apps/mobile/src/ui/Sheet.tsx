import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GlassSurface } from './GlassSurface';
import { commonStrings } from './strings';
import { color, radius, shadows, spacing, text } from './tokens';
import { useReduceMotion } from './useReduceMotion';

/**
 * Tấm trượt từ đáy cho danh sách dài (ngân hàng, khách) hoặc form phụ ngắn (docs/20 §2.21).
 * Viền kính 28, lõi trắng đặc, tay nắm, tiêu đề + nội dung cuộn. Chạm lớp phủ hoặc nút Back để đóng.
 * Không dùng cho xác nhận tiền (dùng `ConfirmDialog`). Giảm chuyển động → hiện ngay, không trượt.
 */
export function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const reduceMotion = useReduceMotion();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={onClose}
    >
      <View style={styles.scrim}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={commonStrings.close}
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <GlassSurface radius={radius.glass} style={[styles.glass, shadows.overlay]}>
          <View style={styles.core} accessibilityViewIsModal>
            <View style={styles.handle} accessibilityLabel={commonStrings.sheetHandleA11y} />
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          </View>
        </GlassSurface>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: color.scrim },
  glass: { margin: spacing[2], padding: spacing[2], maxHeight: '75%' },
  core: {
    gap: spacing[3],
    padding: spacing[4],
    backgroundColor: color.surface,
    borderRadius: radius.glass - spacing[2],
  },
  handle: {
    alignSelf: 'center',
    width: spacing[10],
    height: spacing[1],
    borderRadius: radius.pill,
    backgroundColor: color.divider,
  },
  title: { ...text.cardTitle },
  scroll: { flexGrow: 0 },
});
