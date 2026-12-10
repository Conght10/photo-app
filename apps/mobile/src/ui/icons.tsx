import Svg, { Circle, Path, Rect } from 'react-native-svg';

type IconProps = { size?: number; color: string };

const stroke = (color: string) => ({
  stroke: color,
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  fill: 'none',
});

/** Icon nét mảnh tự vẽ (không thêm thư viện icon). Luôn đi kèm nhãn chữ hoặc accessibilityLabel. */
export function HomeIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path
        d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"
        {...stroke(color)}
      />
    </Svg>
  );
}

export function CalendarIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Rect x={4} y={5.5} width={16} height={14.5} rx={2.5} {...stroke(color)} />
      <Path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" {...stroke(color)} />
    </Svg>
  );
}

export function ClientsIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Circle cx={9} cy={8.5} r={3.5} {...stroke(color)} />
      <Path
        d="M3 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5M15.5 5.2a3.3 3.3 0 0 1 0 6.6M17.5 14.8c1.8.6 3 2.2 3.5 4.7"
        {...stroke(color)}
      />
    </Svg>
  );
}

export function SettingsIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Circle cx={12} cy={12} r={3} {...stroke(color)} />
      <Path
        d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6"
        {...stroke(color)}
      />
    </Svg>
  );
}

export function PlusIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M12 5v14M5 12h14" {...stroke(color)} strokeWidth={2.2} />
    </Svg>
  );
}

export function LinkIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path
        d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"
        {...stroke(color)}
      />
    </Svg>
  );
}

export function QrIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Rect x={4} y={4} width={6} height={6} rx={1.2} {...stroke(color)} />
      <Rect x={14} y={4} width={6} height={6} rx={1.2} {...stroke(color)} />
      <Rect x={4} y={14} width={6} height={6} rx={1.2} {...stroke(color)} />
      <Path d="M14 14h2.5v2.5M20 14v.01M14 20h.01M17 20h3v-3" {...stroke(color)} />
    </Svg>
  );
}

export function BellIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path
        d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2.2 2.2 0 0 0 4 0"
        {...stroke(color)}
      />
    </Svg>
  );
}
