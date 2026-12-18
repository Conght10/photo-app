import { describe, expect, it } from 'vitest';
import { formatViDate } from '../lib/format-date';
import { deleteAccountContent } from './delete-account';
import { landingContent } from './landing';
import { privacyDoc } from './privacy';
import { fillPlaceholders, legalVersion, PLACEHOLDER, siteConfig } from './site';
import { termsDoc } from './terms';

describe('static content', () => {
  it('fills placeholders from config, falling back to visible placeholders', () => {
    const out = fillPlaceholders('{{operator}} / {{email}}');
    expect(out).toContain(siteConfig.operatorName || PLACEHOLDER.operator);
    expect(out).toContain(siteConfig.contactEmail || PLACEHOLDER.email);
    expect(out).not.toContain('{{');
  });

  it('has unique section ids and a single version source', () => {
    for (const doc of [termsDoc, privacyDoc]) {
      const ids = doc.sections.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(legalVersion.effectiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(formatViDate('2026-12-18')).toBe('18/12/2026');
  });

  it('states the no-custody rule and mentions the processors and regions', () => {
    const terms = JSON.stringify(termsDoc);
    expect(terms).toMatch(/không giữ tiền/);
    const privacy = JSON.stringify(privacyDoc);
    for (const w of ['Supabase', 'Singapore', 'Cloudflare', 'Expo']) expect(privacy).toContain(w);
  });

  it('keeps landing copy free of invented claims', () => {
    const text = JSON.stringify(landingContent);
    expect(text).not.toMatch(/\d+\s*(thợ|nhiếp ảnh gia) (tin dùng|đang dùng)|miễn phí|★/i);
  });

  it('delete page documents the in-app path and re-authentication', () => {
    const t = JSON.stringify(deleteAccountContent);
    expect(t).toContain('Hồ sơ → Xoá tài khoản');
    expect(t).toMatch(/xác thực lại/);
  });
});
