import type { PublicProfile } from '@/data/public-profile-types';
import { isDirty, toForm, toSave, toggleRegion, validateForm } from './profile-form';

const profile = (over: Partial<PublicProfile> = {}): PublicProfile => ({
  displayName: 'A',
  bio: '',
  tagline: '',
  yearsExperience: null,
  styleSlugs: [],
  categoryIds: [],
  regionIds: [],
  primaryRegionId: null,
  coverMediaId: null,
  avatarMediaId: null,
  ...over,
});

describe('profile form (BR-40, UC-T02)', () => {
  it('counts only real changes as dirty', () => {
    const base = toForm(profile({ categoryIds: [1, 2] }));
    expect(isDirty(base, { ...base, categoryIds: [2, 1] })).toBe(false);
    expect(isDirty(base, { ...base, bio: 'x' })).toBe(true);
  });

  it('validates lengths and counts before calling the server', () => {
    const base = toForm(profile());
    const e = validateForm(
      {
        ...base,
        bio: 'x'.repeat(501),
        tagline: 'y'.repeat(81),
        years: '61',
        styleSlugs: ['a', 'b', 'c', 'd'],
        categoryIds: [1, 2, 3, 4, 5],
        regionIds: [1, 2, 3, 4, 5, 6],
      },
      base,
    );
    expect(Object.keys(e).sort()).toEqual([
      'bio',
      'categories',
      'regions',
      'styles',
      'tagline',
      'years',
    ]);
  });

  it('cannot empty categories/regions once chosen (A3) but may leave them empty if never chosen', () => {
    const chosen = toForm(profile({ categoryIds: [1], regionIds: [1], primaryRegionId: 1 }));
    const e = validateForm(
      { ...chosen, categoryIds: [], regionIds: [], primaryRegionId: null },
      chosen,
    );
    expect(e.categories).toBeDefined();
    expect(e.regions).toBeDefined();
    const empty = toForm(profile());
    expect(validateForm({ ...empty, bio: 'hi' }, empty)).toEqual({});
  });

  it('keeps a valid primary region as regions are toggled', () => {
    let f = toForm(profile());
    f = toggleRegion(f, 3);
    expect(f.primaryRegionId).toBe(3);
    f = toggleRegion(f, 5);
    expect(f.primaryRegionId).toBe(3);
    f = toggleRegion(f, 3);
    expect(f).toMatchObject({ regionIds: [5], primaryRegionId: 5 });
  });

  it('only sends categories/regions when they changed', () => {
    const base = toForm(profile({ categoryIds: [1], regionIds: [2], primaryRegionId: 2 }));
    expect(toSave({ ...base, bio: 'n' }, base)).toMatchObject({ categoryIds: null, regions: null });
    expect(toSave({ ...base, categoryIds: [1, 3] }, base).categoryIds).toEqual([1, 3]);
    expect(toSave({ ...base, regionIds: [2, 4], primaryRegionId: 4 }, base).regions).toEqual({
      ids: [2, 4],
      primaryId: 4,
    });
    expect(toSave({ ...base, years: '' }, base).yearsExperience).toBeNull();
  });
});
