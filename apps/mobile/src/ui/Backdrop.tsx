import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import { backdrop } from './tokens';

/**
 * Nền kem chung cho mọi màn cả hai chế độ (ADR-022, giá trị ADR-023): gradient dọc rất nhẹ, không vệt màu.
 * Tĩnh, không animation, không bắt chạm.
 */
export function Backdrop() {
  return (
    <LinearGradient
      colors={[...backdrop.cream.base]}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      aria-hidden
    />
  );
}
