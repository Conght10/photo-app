import Svg, { Path } from 'react-native-svg';

/**
 * Ngôi sao có thể tô đặc (docs/20 §2.33, §2.41). `StarIcon` trong icons.tsx chỉ có nét; cùng đường vẽ, nét 1.8.
 * Luôn đi kèm chữ điểm hoặc accessibilityLabel của nơi dùng.
 */
export function StarGlyph({
  size = 16,
  color,
  filled = true,
}: {
  size?: number;
  color: string;
  filled?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path
        d="m12 3.8 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.6-5 2.6.9-5.6-4-4 5.6-.8z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={filled ? color : 'none'}
      />
    </Svg>
  );
}
