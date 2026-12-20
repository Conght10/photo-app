// Dấu logo "máy ảnh có khoen lịch" (docs/20 §1.9). Hình gốc: scripts/brand/mark.mjs — sửa ở đó trước, giữ khớp.
import Svg, { Circle, G, Rect } from 'react-native-svg';
import { backdrop, color } from './tokens';

/** Ô ink bo góc, hình kem; phần khoét vẽ bằng màu nền (luôn nằm trên ô ink nên không cần mask). */
export function LogoMark({ size = 32 }: { size?: number }) {
  const bg = color.ink;
  const fg = backdrop.cream.solid;
  return (
    <Svg width={size} height={size} viewBox="18 18 72 72" accessible={false}>
      <Rect x={18} y={18} width={72} height={72} rx={16} fill={bg} />
      <G transform="translate(54 54) scale(0.9) translate(-54 -56)">
        <Rect x={24} y={42} width={60} height={37} rx={10} fill={fg} />
        <Rect x={43} y={33} width={22} height={14} rx={4} fill={fg} />
        <Rect x={30.5} y={34} width={6.5} height={14} rx={3.25} fill={fg} stroke={bg} strokeWidth={2.5} />
        <Rect x={71} y={34} width={6.5} height={14} rx={3.25} fill={fg} stroke={bg} strokeWidth={2.5} />
        <Circle cx={54} cy={60} r={14.5} fill={bg} />
        <Circle cx={54} cy={60} r={8.5} fill="none" stroke={fg} strokeWidth={3} />
        <Circle cx={49.5} cy={55.5} r={2} fill={fg} />
      </G>
    </Svg>
  );
}
