import { describe, expect, it } from 'vitest';
import { countActiveBookings, validateClientEdit } from './client-edit';

describe('validateClientEdit (M8)', () => {
  it('normalizes phone, trims text and turns an empty note into null', () => {
    expect(validateClientEdit({ name: '  Trần Bảo ', phone: '0912 345 678', note: '  ' })).toEqual({
      ok: true,
      value: { name: 'Trần Bảo', phone: '+84912345678', note: null },
    });
  });

  it('reports each invalid field', () => {
    const r = validateClientEdit({ name: ' ', phone: '123', note: 'x'.repeat(1001) });
    expect(r).toEqual({
      ok: false,
      errors: { name: 'REQUIRED', phone: 'INVALID', note: 'TOO_LONG' },
    });
    expect(validateClientEdit({ name: 'a'.repeat(81), phone: '', note: '' })).toEqual({
      ok: false,
      errors: { name: 'TOO_LONG', phone: 'REQUIRED' },
    });
  });
});

describe('countActiveBookings', () => {
  it('counts only bookings that still occupy time', () => {
    expect(
      countActiveBookings([
        { status: 'confirmed' },
        { status: 'awaiting_deposit' },
        { status: 'completed' },
        { status: 'cancelled' },
      ]),
    ).toBe(2);
  });
});
