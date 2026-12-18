import { describe, expect, it } from 'vitest';
import { scrubEvent, scrubString, scrubUrl } from './scrub';

describe('scrubString', () => {
  it.each([
    '0912345678',
    '0912 345 678',
    '0912.345.678',
    '0912-345-678',
    '+84 912 345 678',
    '+84912345678',
    '(+84)912345678',
    '84912345678',
    '0281 234 5678',
  ])('masks Vietnamese phone %s', (phone) => {
    const out = scrubString(`Khach goi ${phone} hom nay`);
    expect(out).toBe('Khach goi [phone] hom nay');
  });

  it.each(['123456', '0123456789012', '9704220012345678', '1234567890123456789'])(
    'masks bank account number %s (6-19 digits)',
    (n) => {
      expect(scrubString(`stk ${n}`)).not.toMatch(/\d{6}/);
    },
  );

  it('keeps short numbers and UUIDs', () => {
    expect(scrubString('line 42 col 7, 12345')).toBe('line 42 col 7, 12345');
    const id = '123e4567-e89b-12d3-a456-426614174000';
    expect(scrubString(`booking ${id}`)).toBe(`booking ${id}`);
  });

  it('masks emails, jwt and bearer tokens', () => {
    expect(scrubString('mail a.b+c@example.com now')).toBe('mail [email] now');
    expect(scrubString('t=eyJhbGciOi.eyJzdWIiOiIx.sig_-x')).toContain('[jwt]');
    expect(scrubString('Authorization: Bearer abc.def-ghi')).not.toContain('abc');
  });

  it('masks /b/<token> path tokens', () => {
    expect(scrubString('GET /b/Zx9-abcDEF_123 failed')).toBe('GET /b/[token] failed');
    expect(scrubString('https://shotbook.app/b/tok123/ics')).toBe(
      'https://shotbook.app/b/[token]/ics',
    );
  });

  it('strips query strings but leaves ordinary question marks', () => {
    expect(scrubString('https://x.app/p?phone=0912345678&a=1 failed')).toBe(
      'https://x.app/p failed',
    );
    expect(scrubString('Sao lai loi?')).toBe('Sao lai loi?');
  });
});

describe('scrubUrl', () => {
  it('drops query and hash, masks token', () => {
    expect(scrubUrl('https://shotbook.app/b/secrettoken?x=1#frag')).toBe(
      'https://shotbook.app/b/[token]',
    );
  });
});

describe('scrubEvent', () => {
  it('redacts request body, headers, query string and user PII', () => {
    const event = {
      message: 'Failed for 0912345678',
      request: {
        url: 'https://shotbook.app/b/abcDEF123?x=1',
        query_string: 'phone=0912345678',
        cookies: { sb: 'x' },
        headers: { Authorization: 'Bearer abc', 'User-Agent': 'jest' },
        data: { phone: '0912345678', bankAccount: '123456789' },
      },
      user: { id: 'u1', email: 'a@b.co', ip_address: '1.2.3.4' },
      breadcrumbs: [{ category: 'navigation', data: { from: '/b/tok1?x=1', to: '/home' } }],
      exception: { values: [{ value: 'bad 970422123456' }] },
    };
    const out = scrubEvent(event);
    const json = JSON.stringify(out);
    expect(json).not.toMatch(/0912345678|123456789|abcDEF123|a@b\.co|1\.2\.3\.4|Bearer abc|x=1/);
    expect(out.request.url).toBe('https://shotbook.app/b/[token]');
    expect(out.request.headers['User-Agent']).toBe('jest');
    expect(out.user.id).toBe('u1');
    expect(out.breadcrumbs[0]?.data.from).toBe('/b/[token]');
    expect(out.breadcrumbs[0]?.data.to).toBe('/home');
  });

  it('does not mutate input and tolerates null/undefined/cycles-free primitives', () => {
    const input = { a: null, b: undefined, c: 3, d: 'ok' };
    expect(scrubEvent(input)).toEqual(input);
  });
});
