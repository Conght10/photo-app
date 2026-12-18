import { opsStrings } from '../../strings/ops';

const TONE: Record<string, string> = {
  pending: 'bg-status-pending-bg text-status-pending-fg',
  claimed: 'bg-status-claimed-bg text-status-claimed-fg',
  approved: 'bg-status-success-bg text-status-success-fg',
  rejected: 'bg-status-danger-bg text-status-danger-fg',
  neutral: 'bg-status-neutral-bg text-status-neutral-fg',
};

/** ContentStatusChip (docs/20 §2.42) bản web: chữ + màu, không chỉ màu. */
export function StatusChip({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-pill px-3 py-1 text-xs font-bold ${TONE[status] ?? TONE['neutral']}`}
    >
      {opsStrings.media.status[status] ?? status}
    </span>
  );
}

export function FlagChip({ flag }: { flag: string }) {
  return (
    <span className="inline-flex rounded-pill bg-status-warning-bg px-3 py-1 text-xs font-bold text-status-warning-fg">
      {opsStrings.media.flags[flag] ?? flag}
    </span>
  );
}
