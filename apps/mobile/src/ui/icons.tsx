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

export function PhoneIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path
        d="M5 4.5h3.5l1.5 4-2 1.3a10 10 0 0 0 6.2 6.2l1.3-2 4 1.5V19a1.5 1.5 0 0 1-1.6 1.5A15.5 15.5 0 0 1 3.5 6.1 1.5 1.5 0 0 1 5 4.5z"
        {...stroke(color)}
      />
    </Svg>
  );
}

export function ChatIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path
        d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.5V16A2.5 2.5 0 0 1 4 13.5z"
        {...stroke(color)}
      />
    </Svg>
  );
}

export function PinIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M12 20.5s6.5-5.6 6.5-10.5a6.5 6.5 0 0 0-13 0c0 4.9 6.5 10.5 6.5 10.5z" {...stroke(color)} />
      <Circle cx={12} cy={10} r={2.4} {...stroke(color)} />
    </Svg>
  );
}

export function SearchIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Circle cx={11} cy={11} r={6.5} {...stroke(color)} />
      <Path d="m16 16 4 4" {...stroke(color)} />
    </Svg>
  );
}

/** Mũi tên quay lại (chevron trái) — dùng trong `BackButton`. */
export function ChevronLeftIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M15 5l-7 7 7 7" {...stroke(color)} strokeWidth={2} />
    </Svg>
  );
}

export function ChevronRightIcon({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M9 5l7 7-7 7" {...stroke(color)} strokeWidth={2} />
    </Svg>
  );
}

/** Chờ cọc, hết hạn giữ chỗ. */
export function ClockIcon({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Circle cx={12} cy={12} r={8.5} {...stroke(color)} />
      <Path d="M12 7.5V12l3 2" {...stroke(color)} />
    </Svg>
  );
}

/** Đã xác nhận, đã chụp xong, ô được chọn. */
export function CheckIcon({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M5 12.5l4.5 4.5L19 7.5" {...stroke(color)} strokeWidth={2} />
    </Svg>
  );
}

/** Đóng, huỷ. */
export function CloseIcon({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M6 6l12 12M18 6L6 18" {...stroke(color)} strokeWidth={2} />
    </Svg>
  );
}

/** Chờ bạn duyệt. */
export function HourglassIcon({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M7 4h10M7 20h10M8 4v3.5a4 4 0 0 0 1.6 3.2L12 12l2.4-1.3A4 4 0 0 0 16 7.5V4M8 20v-3.5a4 4 0 0 1 1.6-3.2L12 12l2.4 1.3A4 4 0 0 1 16 16.5V20" {...stroke(color)} />
    </Svg>
  );
}

/** Khách không đến. */
export function UserOffIcon({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Circle cx={10} cy={8.5} r={3.5} {...stroke(color)} />
      <Path d="M3.5 19.5c.6-3.2 3-5 6.5-5 1 0 1.9.15 2.7.45M16 16l5 5M21 16l-5 5" {...stroke(color)} />
    </Svg>
  );
}

/** Cảnh báo, lỗi. */
export function AlertIcon({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M12 4.5 3.5 19h17zM12 10v4M12 16.8v.01" {...stroke(color)} />
    </Svg>
  );
}

/** Trạng thái trống. */
export function InboxIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M4 13.5 6.5 5.5h11L20 13.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18zM4 13.5h4.5a3.5 3.5 0 0 0 7 0H20" {...stroke(color)} />
    </Svg>
  );
}

/** Tab Khám phá. */
export function CompassIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Circle cx={12} cy={12} r={8.5} {...stroke(color)} />
      <Path d="m15.5 8.5-2 5-5 2 2-5z" {...stroke(color)} />
    </Svg>
  );
}

/** Lưu thợ, tab Đã lưu. `filled` = đã lưu (tô đặc bằng màu truyền vào). */
export function HeartIcon({ size = 24, color, filled = false }: IconProps & { filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path
        d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z"
        {...stroke(color)}
        fill={filled ? color : 'none'}
      />
    </Svg>
  );
}

/** Tab Lịch hẹn. */
export function CalendarCheckIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Rect x={4} y={5.5} width={16} height={14.5} rx={2.5} {...stroke(color)} />
      <Path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M9 14.8l2.1 2.1 3.9-3.9" {...stroke(color)} />
    </Svg>
  );
}

/** Tab Hồ sơ (thợ) / Tài khoản (khách). */
export function UserIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Circle cx={12} cy={8.5} r={3.8} {...stroke(color)} />
      <Path d="M4.5 20c.7-3.7 3.7-5.8 7.5-5.8s6.8 2.1 7.5 5.8" {...stroke(color)} />
    </Svg>
  );
}

/** Chia sẻ. */
export function ShareIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M12 15V4M8 7.5 12 3.5l4 4M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12" {...stroke(color)} />
    </Svg>
  );
}

/** Điểm đánh giá (chỉ đi cùng số điểm và số đánh giá). */
export function StarIcon({ size = 16, color, filled = false }: IconProps & { filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path
        d="m12 3.8 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.6-5 2.6.9-5.6-4-4 5.6-.8z"
        {...stroke(color)}
        fill={filled ? color : 'none'}
      />
    </Svg>
  );
}

/** Đã xác minh. */
export function ShieldCheckIcon({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M12 3.5 5 6v5.5c0 4.2 2.9 7.3 7 9 4.1-1.7 7-4.8 7-9V6zM8.8 12l2.4 2.4 4-4.4" {...stroke(color)} />
    </Svg>
  );
}

/** Số ảnh. */
export function ImageIcon({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Rect x={4} y={4.5} width={16} height={15} rx={2.5} {...stroke(color)} />
      <Circle cx={9} cy={9.5} r={1.5} {...stroke(color)} />
      <Path d="m4.5 17 4.5-4.5 3.5 3.5 3-3 4 4" {...stroke(color)} />
    </Svg>
  );
}

/** Bộ lọc. */
export function FilterIcon({ size = 20, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M4 7h16M7 12h10M10 17h4" {...stroke(color)} />
    </Svg>
  );
}

/** Báo cáo. */
export function FlagIcon({ size = 20, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M5.5 20.5V4M5.5 5h11l-2 3.5 2 3.5h-11" {...stroke(color)} />
    </Svg>
  );
}

/** Trả ảnh sau N ngày. */
export function SendIcon({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M20.5 3.5 10.5 13.5M20.5 3.5l-6.5 17-3.5-7-7-3.5z" {...stroke(color)} />
    </Svg>
  );
}

/** Giảm (stepper). */
export function MinusIcon({ size = 20, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M5.5 12h13" {...stroke(color)} />
    </Svg>
  );
}
