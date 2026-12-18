import { describe, expect, it } from 'vitest';
import { cancelNote, resolveRefund } from './cancel-refund';

describe('resolveRefund (BF-08)', () => {
  it('needs no choice when nothing was received', () => {
    expect(resolveRefund(null, 0, null)).toEqual({ ok: true, refundVnd: 0 });
  });

  it('requires a choice once money was received', () => {
    expect(resolveRefund(null, 450000, null)).toEqual({ ok: false, reason: 'CHOICE_REQUIRED' });
  });

  it('full refunds everything received, none refunds 0', () => {
    expect(resolveRefund('full', 450000, null)).toEqual({ ok: true, refundVnd: 450000 });
    expect(resolveRefund('none', 450000, null)).toEqual({ ok: true, refundVnd: 0 });
  });

  it('partial needs an amount in (0, paid]', () => {
    expect(resolveRefund('partial', 450000, null)).toEqual({ ok: false, reason: 'AMOUNT_REQUIRED' });
    expect(resolveRefund('partial', 450000, 0)).toEqual({ ok: false, reason: 'AMOUNT_REQUIRED' });
    expect(resolveRefund('partial', 450000, 1.5)).toEqual({ ok: false, reason: 'AMOUNT_REQUIRED' });
    expect(resolveRefund('partial', 450000, 450001)).toEqual({ ok: false, reason: 'AMOUNT_TOO_HIGH' });
    expect(resolveRefund('partial', 450000, 200000)).toEqual({ ok: true, refundVnd: 200000 });
    expect(resolveRefund('partial', 450000, 450000)).toEqual({ ok: true, refundVnd: 450000 });
  });

  it('builds a note without customer data', () => {
    expect(cancelNote('busy')).toBe('owner:busy');
  });
});
