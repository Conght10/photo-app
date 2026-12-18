import { CheckIcon, ClockIcon } from './icons';
import { ListRow } from './ListRow';
import { commonStrings } from './strings';
import { color } from './tokens';

/**
 * Một điều kiện còn thiếu (docs/20 §2.45; M14 "Hiện trên Khám phá"): `ListRow` có leading là `CheckIcon` (đạt,
 * `status.success.fg`) hoặc `ClockIcon` (chưa đạt, muted), nhãn, tiến độ ("4/6 ảnh") ở dòng phụ, chevron khi có `onPress`.
 * Trạng thái đạt/chưa đạt cũng nằm trong nhãn truy cập — không chỉ dựa vào icon/màu.
 */
export function ChecklistRow({
  label,
  done,
  progress,
  onPress,
}: {
  label: string;
  done: boolean;
  progress?: string;
  onPress?: () => void;
}) {
  const state = done ? commonStrings.checklist.done : commonStrings.checklist.todo;
  return (
    <ListRow
      label={label}
      {...(progress ? { value: progress } : {})}
      {...(onPress ? { onPress } : {})}
      accessibilityLabel={[label, state, progress].filter(Boolean).join(', ')}
      leading={
        done ? (
          <CheckIcon size={20} color={color.status.success.fg} />
        ) : (
          <ClockIcon size={20} color={color.neutral[600]} />
        )
      }
    />
  );
}
