import { opsStrings as s } from '../../strings/ops';
import { formatAge } from '../../ops/format';
import { FLAGGED_FOR_BATCH, type QueueItem } from '../../ops/media-types';
import { FlagChip, StatusChip } from './StatusChip';

export const isFlagged = (item: QueueItem): boolean =>
  item.flags.some((f) => (FLAGGED_FOR_BATCH as readonly string[]).includes(f));

type Props = {
  items: QueueItem[];
  categories: Map<number, string>;
  selectedId: string | null;
  checked: Set<string>;
  now: number;
  onSelect: (item: QueueItem) => void;
  onToggle: (item: QueueItem) => void;
};

/** Bảng hàng chờ: DUP_OTHER_OWNER trước (priority của RPC), rồi cũ nhất trước. */
export function MediaQueueTable({
  items,
  categories,
  selectedId,
  checked,
  now,
  onSelect,
  onToggle,
}: Props) {
  const c = s.media.columns;
  return (
    <table className="w-full border-collapse text-left text-sm">
      <thead>
        <tr className="text-section-label">
          <th className="w-8 p-2" />
          <th className="p-2">{c.kind}</th>
          <th className="p-2">{c.category}</th>
          <th className="p-2">{c.age}</th>
          <th className="p-2">{c.status}</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => {
          const selected = item.subjectId === selectedId;
          const catId = item.media?.categoryId;
          return (
            <tr
              key={item.itemId}
              aria-selected={selected}
              className={`border-t border-divider ${selected ? 'bg-secondary' : ''}`}
            >
              <td className="p-2">
                <input
                  type="checkbox"
                  aria-label={s.media.selected(1)}
                  checked={checked.has(item.subjectId)}
                  disabled={isFlagged(item) || item.status !== 'pending'}
                  onChange={() => onToggle(item)}
                  className="h-5 w-5"
                />
              </td>
              <td className="p-0">
                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className="block min-h-touch w-full p-2 text-left font-bold text-accent"
                >
                  {s.media.kind[item.media?.kind ?? 'sample']}
                  {item.flags.length > 0 && (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {item.flags.map((f) => (
                        <FlagChip key={f} flag={f} />
                      ))}
                    </span>
                  )}
                </button>
              </td>
              <td className="p-2">{catId != null ? (categories.get(catId) ?? '—') : '—'}</td>
              <td className="p-2">{formatAge(item.createdAt, now)}</td>
              <td className="p-2">
                <StatusChip status={item.status} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
