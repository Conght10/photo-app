import type { BookingStatus } from '@shotbook/shared';
import type { OwnerBooking } from './booking-model';
import { actionsFor } from './booking-actions';
import { computeNeedsAction, EXPIRING_SOON_MS, pickNextUp } from './needs-action';

const NOW = Date.parse('2026-12-10T03:00:00Z');
const HOUR = 3_600_000;

function booking(
  id: string,
  status: BookingStatus,
  over: Partial<OwnerBooking> = {},
): OwnerBooking {
  return {
    id,
    clientId: 'c1',
    clientName: 'Khách',
    clientPhone: '+84912345678',
    packageName: 'Chân dung',
    startsAt: new Date(NOW + 24 * HOUR).toISOString(),
    endsAt: new Date(NOW + 26 * HOUR).toISOString(),
    location: null,
    note: null,
    totalVnd: 1_500_000,
    depositVnd: 450_000,
    paidVnd: 0,
    depositCode: 'SB7K2M9Q',
    publicToken: 'x'.repeat(32),
    status,
    holdExpiresAt: null,
    claimedPaidAt: null,
    ...over,
  };
}

describe('computeNeedsAction (M3)', () => {
  it('orders claimed > pending > expiring > unfinished and skips the rest', () => {
    const items = computeNeedsAction(
      [
        booking('done', 'completed'),
        booking('unfinished', 'confirmed', {
          startsAt: new Date(NOW - 5 * HOUR).toISOString(),
          endsAt: new Date(NOW - 3 * HOUR).toISOString(),
        }),
        booking('future-confirmed', 'confirmed'),
        booking('expiring', 'awaiting_deposit', {
          holdExpiresAt: new Date(NOW + EXPIRING_SOON_MS - 1).toISOString(),
        }),
        booking('fresh-hold', 'awaiting_deposit', {
          holdExpiresAt: new Date(NOW + 20 * HOUR).toISOString(),
        }),
        booking('pending', 'pending_confirmation'),
        booking('claimed', 'awaiting_deposit', {
          holdExpiresAt: new Date(NOW + 20 * HOUR).toISOString(),
          claimedPaidAt: new Date(NOW - HOUR).toISOString(),
        }),
      ],
      NOW,
    );
    expect(items.map((i) => [i.booking.id, i.reason])).toEqual([
      ['claimed', 'claimed'],
      ['pending', 'pending'],
      ['expiring', 'expiring'],
      ['unfinished', 'unfinished'],
    ]);
  });

  it('does not list holds that already expired (system will expire them)', () => {
    const items = computeNeedsAction(
      [booking('gone', 'awaiting_deposit', { holdExpiresAt: new Date(NOW - 1).toISOString() })],
      NOW,
    );
    expect(items).toEqual([]);
  });
});

describe('actionsFor (M5)', () => {
  it('awaiting deposit → confirm deposit first', () => {
    expect(actionsFor(booking('a', 'awaiting_deposit'), NOW)).toEqual({
      primary: 'confirmDeposit',
      secondary: ['sendPaymentLink', 'reschedule', 'cancel'],
    });
  });

  it('confirmed switches from Zalo confirmation to complete once the session started', () => {
    const b = booking('c', 'confirmed');
    expect(actionsFor(b, NOW).primary).toBe('sendZaloConfirmation');
    expect(actionsFor(b, Date.parse(b.startsAt) + 1).primary).toBe('complete');
  });

  it.each(['completed', 'cancelled', 'expired', 'no_show'] as const)(
    '%s has no actions',
    (status) => {
      expect(actionsFor(booking('x', status), NOW)).toEqual({ primary: null, secondary: [] });
    },
  );
});

describe('pickNextUp (M3 điểm nhấn E2)', () => {
  it('picks the earliest unfinished confirmed session not already in needs-action', () => {
    const later = booking('later', 'confirmed', {
      startsAt: new Date(NOW + 30 * HOUR).toISOString(),
      endsAt: new Date(NOW + 31 * HOUR).toISOString(),
    });
    const soon = booking('soon', 'confirmed', {
      startsAt: new Date(NOW + 2 * HOUR).toISOString(),
      endsAt: new Date(NOW + 3 * HOUR).toISOString(),
    });
    const ongoing = booking('ongoing', 'confirmed', {
      startsAt: new Date(NOW - HOUR).toISOString(),
      endsAt: new Date(NOW + HOUR).toISOString(),
    });
    const hold = booking('hold', 'awaiting_deposit', {
      startsAt: new Date(NOW + HOUR).toISOString(),
    });
    expect(pickNextUp([later, soon, hold], NOW, new Set())?.id).toBe('soon');
    expect(pickNextUp([later, soon, ongoing], NOW, new Set())?.id).toBe('ongoing');
    expect(pickNextUp([later, soon], NOW, new Set(['soon']))?.id).toBe('later');
    expect(pickNextUp([hold], NOW, new Set())).toBeNull();
  });
});
