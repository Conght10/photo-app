import { matchClient } from './match-client';

const client = { name: 'Trần Bảo', phone: '+84912345678' };

describe('matchClient (M8)', () => {
  it('matches names without diacritics', () => {
    expect(matchClient(client, 'tran')).toBe(true);
    expect(matchClient(client, 'BẢO')).toBe(true);
    expect(matchClient(client, 'minh')).toBe(false);
  });

  it('matches local or international phone digits, needs ≥ 3 digits', () => {
    expect(matchClient(client, '0912')).toBe(true);
    expect(matchClient(client, '84912')).toBe(true);
    expect(matchClient(client, '5678')).toBe(true);
    expect(matchClient(client, '91')).toBe(false);
  });

  it('empty term matches everyone', () => {
    expect(matchClient(client, '  ')).toBe(true);
  });
});
