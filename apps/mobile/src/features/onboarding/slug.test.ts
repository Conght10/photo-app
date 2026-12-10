import { checkSlug, suggestSlug } from './slug';

describe('slug (M2)', () => {
  it('suggests a Vietnamese-free kebab slug', () => {
    expect(suggestSlug('Nguyễn Văn Đức')).toBe('nguyen-van-duc');
    expect(suggestSlug('  An  Studio!! ')).toBe('an-studio');
  });

  it('caps length without trailing dash', () => {
    const slug = suggestSlug('a'.repeat(29) + ' b');
    expect(slug.length).toBeLessThanOrEqual(30);
    expect(slug.endsWith('-')).toBe(false);
  });

  it('flags invalid and taken slugs', () => {
    const taken = new Set(['admin']);
    expect(checkSlug('admin', taken)).toBe('taken');
    expect(checkSlug('ab', taken)).toBe('invalid');
    expect(checkSlug('Có-Dấu', taken)).toBe('invalid');
    expect(checkSlug('nguyen-an-2', taken)).toBe('ok');
  });
});
