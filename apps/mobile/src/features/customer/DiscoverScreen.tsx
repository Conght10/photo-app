// UI: K1 — Khám phá (T8). Chỉ là trạng thái trống: tìm kiếm/lọc/thẻ thợ làm ở bước P6 (docs/28 §9.2).
import { EmptyState } from '@/ui/EmptyState';
import { CompassIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { color } from '@/ui/tokens';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.discover;

export function DiscoverScreen() {
  return (
    <Screen inTabs eyebrow={s.eyebrow} title={s.title}>
      <EmptyState
        icon={<CompassIcon size={32} color={color.neutral[600]} />}
        text={`${s.emptyTitle} ${s.emptyBody}`}
      />
    </Screen>
  );
}
