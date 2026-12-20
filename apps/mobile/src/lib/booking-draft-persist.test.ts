import { emptyDraft } from '@/features/customer/booking-form';
import { createDraftPersist, DRAFT_KEY, DRAFT_TTL_MS, type DraftBackend } from './booking-draft-persist';

function memory(): DraftBackend & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => void map.set(k, v),
    remove: async (k) => void map.delete(k),
  };
}

const T0 = Date.parse('2026-12-21T03:00:00Z');
const FUTURE = '2026-12-25T02:00:00.000Z';
const filled = {
  ...emptyDraft('minh-anh', 'pk1'),
  date: '2026-12-25' as const,
  startsAt: FUTURE,
  name: 'Lan',
  phone: '0901234567',
  zalo: '0901234567',
  location: 'Hồ Tây',
  note: 'mang váy',
};

describe('persisted booking draft (K3)', () => {
  it('stores only package, date/time and slug — never phone, name, location or note', async () => {
    const b = memory();
    await createDraftPersist(b, () => T0).save(filled);
    const raw = b.map.get(DRAFT_KEY) ?? '';
    for (const secret of ['0901234567', 'Lan', 'Hồ Tây', 'mang váy']) expect(raw).not.toContain(secret);
    expect(JSON.parse(raw)).toMatchObject({ slug: 'minh-anh', packageId: 'pk1', date: '2026-12-25', startsAt: FUTURE });
  });

  it('restores for the same photographer within 24h, contact fields empty', async () => {
    const b = memory();
    await createDraftPersist(b, () => T0).save(filled);
    const r = await createDraftPersist(b, () => T0 + DRAFT_TTL_MS - 1000).restore('minh-anh');
    expect(r).toMatchObject({ slug: 'minh-anh', packageId: 'pk1', date: '2026-12-25', startsAt: FUTURE, phone: '', note: '', location: '' });
  });

  it('expires after 24h and cleans up', async () => {
    const b = memory();
    await createDraftPersist(b, () => T0).save(filled);
    expect(await createDraftPersist(b, () => T0 + DRAFT_TTL_MS + 1).restore('minh-anh')).toBeNull();
    expect(b.map.has(DRAFT_KEY)).toBe(false);
  });

  it('other photographer → null but keeps the draft; past time is dropped', async () => {
    const b = memory();
    await createDraftPersist(b, () => T0).save(filled);
    const p = createDraftPersist(b, () => T0 + 1000);
    expect(await p.restore('khac')).toBeNull();
    expect(b.map.has(DRAFT_KEY)).toBe(true);
    const later = createDraftPersist(b, () => Date.parse('2026-12-26T00:00:00Z') ).restore('minh-anh');
    // quá 24h → hết hạn; dùng bản lưu mới để kiểm giờ đã qua
    expect(await later).toBeNull();
    const c = memory();
    const past = { ...filled, startsAt: '2026-12-21T04:00:00.000Z' };
    await createDraftPersist(c, () => T0).save(past);
    const r = await createDraftPersist(c, () => Date.parse('2026-12-21T05:00:00Z')).restore('minh-anh');
    expect(r).toMatchObject({ packageId: 'pk1', startsAt: null, date: null });
  });

  it('garbage / backend errors → null, clear removes', async () => {
    const b = memory();
    b.map.set(DRAFT_KEY, '{oops');
    expect(await createDraftPersist(b, () => T0).restore('minh-anh')).toBeNull();
    const broken: DraftBackend = { get: async () => { throw new Error('x'); }, set: async () => { throw new Error('x'); }, remove: async () => { throw new Error('x'); } };
    const p = createDraftPersist(broken, () => T0);
    await expect(p.save(filled)).resolves.toBeUndefined();
    expect(await p.restore('minh-anh')).toBeNull();
    const c = memory();
    await createDraftPersist(c, () => T0).save(filled);
    await createDraftPersist(c, () => T0).clear();
    expect(c.map.size).toBe(0);
  });
});
