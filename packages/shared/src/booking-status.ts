/** Trạng thái booking & chuyển hợp lệ — phải khớp docs/03-data-model.md và RPC owner_set_booking_status. */
export const BOOKING_STATUSES = [
  'awaiting_deposit',
  'pending_confirmation',
  'confirmed',
  'completed',
  'cancelled',
  'expired',
  'no_show',
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Trạng thái chiếm giờ (exclusion constraint). */
export const OCCUPYING_STATUSES: readonly BookingStatus[] = [
  'awaiting_deposit',
  'pending_confirmation',
  'confirmed',
];

export type TransitionActor = 'owner' | 'system';

type Transition = { from: BookingStatus; to: BookingStatus; actor: TransitionActor };

export const ALLOWED_TRANSITIONS: readonly Transition[] = [
  { from: 'awaiting_deposit', to: 'confirmed', actor: 'owner' },
  { from: 'awaiting_deposit', to: 'expired', actor: 'system' },
  { from: 'awaiting_deposit', to: 'cancelled', actor: 'owner' },
  { from: 'pending_confirmation', to: 'confirmed', actor: 'owner' },
  { from: 'pending_confirmation', to: 'cancelled', actor: 'owner' },
  { from: 'confirmed', to: 'completed', actor: 'owner' },
  { from: 'confirmed', to: 'cancelled', actor: 'owner' },
  { from: 'confirmed', to: 'no_show', actor: 'owner' },
];

export function canTransition(
  from: BookingStatus,
  to: BookingStatus,
  actor: TransitionActor,
): boolean {
  return ALLOWED_TRANSITIONS.some((t) => t.from === from && t.to === to && t.actor === actor);
}

export function isOccupying(status: BookingStatus): boolean {
  return OCCUPYING_STATUSES.includes(status);
}
