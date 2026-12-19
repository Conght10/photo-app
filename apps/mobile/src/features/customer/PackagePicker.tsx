import { formatVnd } from '@shotbook/shared';
import type { PhotographerPage } from '@/data/customer-types';
import { formatDuration } from '@/lib/datetime';
import { ListGroup, ListRow } from '@/ui/ListRow';
import { Sheet } from '@/ui/Sheet';
import { customerScreenStrings } from './strings';

/** Sheet "Đổi gói" của K3 #2: chỉ gói đang nhận. */
export function PackagePicker({
  visible,
  page,
  selectedId,
  onPick,
  onClose,
}: {
  visible: boolean;
  page: PhotographerPage;
  selectedId: string;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet visible={visible} title={customerScreenStrings.booking.package} onClose={onClose}>
      <ListGroup plain>
        {page.packages.map((p) => (
          <ListRow
            key={p.id}
            label={p.name}
            value={`${formatDuration(p.durationMin)} · ${formatVnd(p.priceVnd)}${p.id === selectedId ? ' ✓' : ''}`}
            onPress={() => onPick(p.id)}
          />
        ))}
      </ListGroup>
    </Sheet>
  );
}
