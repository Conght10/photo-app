import { describe, expect, it } from 'vitest';
import { gateRequest, isOpsHost, isOpsPath, normalizeOpsHost } from './host';

describe('normalizeOpsHost', () => {
  it('lowercases a bare host and rejects URLs / junk', () => {
    expect(normalizeOpsHost(' Ops.Example.com ')).toBe('ops.example.com');
    expect(normalizeOpsHost('ops.localhost:3000')).toBe('ops.localhost:3000');
    expect(normalizeOpsHost('https://ops.example.com')).toBeUndefined();
    expect(normalizeOpsHost('')).toBeUndefined();
    expect(normalizeOpsHost(undefined)).toBeUndefined();
  });
});

describe('isOpsHost / isOpsPath', () => {
  it('matches host with or without a port in config', () => {
    expect(isOpsHost('ops.example.com', 'ops.example.com')).toBe(true);
    expect(isOpsHost('OPS.example.com:443', 'ops.example.com')).toBe(true);
    expect(isOpsHost('ops.localhost:3000', 'ops.localhost:3000')).toBe(true);
    expect(isOpsHost('ops.localhost:3001', 'ops.localhost:3000')).toBe(false);
    expect(isOpsHost('example.com', 'ops.example.com')).toBe(false);
    expect(isOpsHost('ops.example.com.evil.test', 'ops.example.com')).toBe(false);
    expect(isOpsHost(null, 'ops.example.com')).toBe(false);
    expect(isOpsHost('ops.example.com', undefined)).toBe(false);
  });

  it('recognises only /ops and /api/ops trees', () => {
    for (const p of ['/ops', '/ops/media', '/api/ops', '/api/ops/media/1/decision'])
      expect(isOpsPath(p)).toBe(true);
    for (const p of ['/opsy', '/api/opsy', '/api/public/x', '/', '/b/ops'])
      expect(isOpsPath(p)).toBe(false);
  });
});

describe('gateRequest (ADR-024 host gating)', () => {
  const opsHost = 'ops.example.com';
  it('disabled when OPS_HOST is unset: ops paths 404 everywhere, main untouched', () => {
    expect(gateRequest({ host: 'example.com', pathname: '/ops', opsHost: undefined })).toBe(
      'not-found',
    );
    expect(
      gateRequest({ host: 'ops.example.com', pathname: '/api/ops/x', opsHost: undefined }),
    ).toBe('not-found');
    expect(gateRequest({ host: 'example.com', pathname: '/dieu-khoan', opsHost: undefined })).toBe(
      'pass-main',
    );
  });

  it('main host: ops paths 404', () => {
    expect(gateRequest({ host: 'example.com', pathname: '/ops/media', opsHost })).toBe('not-found');
    expect(
      gateRequest({ host: 'example.com', pathname: '/api/ops/media/x/preview', opsHost }),
    ).toBe('not-found');
    expect(gateRequest({ host: 'example.com', pathname: '/api/public/slots', opsHost })).toBe(
      'pass-main',
    );
  });

  it('ops host: serves only ops paths and static assets', () => {
    expect(gateRequest({ host: opsHost, pathname: '/ops/media', opsHost })).toBe('pass-ops');
    expect(gateRequest({ host: opsHost, pathname: '/api/ops/audit', opsHost })).toBe('pass-ops');
    expect(gateRequest({ host: opsHost, pathname: '/robots.txt', opsHost })).toBe('pass-ops');
    expect(gateRequest({ host: opsHost, pathname: '/', opsHost })).toBe('redirect-ops-home');
    expect(gateRequest({ host: opsHost, pathname: '/b/abc', opsHost })).toBe('not-found');
    expect(gateRequest({ host: opsHost, pathname: '/api/public/bookings', opsHost })).toBe(
      'not-found',
    );
    expect(gateRequest({ host: opsHost, pathname: '/nguyen-an', opsHost })).toBe('not-found');
  });
});
