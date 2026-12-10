/**
 * Chọn cách vẽ lớp kính theo nền tảng (ADR-016):
 * - liquid: iOS 26+ có Liquid Glass của hệ điều hành (expo-glass-effect)
 * - blur:   iOS cũ hơn và web (expo-blur; web dùng CSS backdrop-filter)
 * - tint:   Android — nền trắng gần đặc + viền sáng; blur thật tốn pin/giật trên máy tầm trung
 * - solid:  người dùng bật "Giảm độ trong suốt" → nền đặc hoàn toàn
 */
export type GlassMode = 'liquid' | 'blur' | 'tint' | 'solid';

export function resolveGlassMode(input: {
  os: string;
  liquidGlassAvailable: boolean;
  reduceTransparency: boolean;
}): GlassMode {
  if (input.reduceTransparency) return 'solid';
  if (input.os === 'ios') return input.liquidGlassAvailable ? 'liquid' : 'blur';
  if (input.os === 'web') return 'blur';
  return 'tint';
}
