import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { backdrop } from './tokens';

const LAYERS = 8;
const LAYER_ALPHA = 0.2;
/** Gradient bán kính trong spec chuyển về trong suốt ở 70% bán kính. */
const FADE_AT = 0.7;

/**
 * Nền "Giờ vàng → Giờ xanh" (ADR-019): gradient dọc + hai vệt màu mềm (xấp xỉ radial-gradient bằng các lớp
 * ellipse đồng tâm mờ, không cần thư viện). Tĩnh, không animation, không bắt chạm.
 */
export function Backdrop() {
  const { width, height } = useWindowDimensions();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
      <LinearGradient colors={[...backdrop.app.base]} style={StyleSheet.absoluteFill} />
      {backdrop.app.blobs.map((blob) =>
        Array.from({ length: LAYERS }, (_, i) => {
          const k = (1 - i / LAYERS) * FADE_AT;
          const rw = blob.w * width * k;
          const rh = blob.h * height * k;
          return (
            <View
              key={`${blob.color}-${i}`}
              style={{
                position: 'absolute',
                left: blob.x * width - rw,
                top: blob.y * height - rh,
                width: rw * 2,
                height: rh * 2,
                borderRadius: 9999,
                backgroundColor: blob.color,
                opacity: LAYER_ALPHA,
              }}
            />
          );
        }),
      )}
    </View>
  );
}
