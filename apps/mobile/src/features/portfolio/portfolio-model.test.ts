import { MODERATION_REJECT_CODES } from '@shotbook/shared';
import type { PortfolioItem } from '@/data/portfolio-types';
import {
  describeMediaError,
  isFeatureDisabled,
  describeProfileLimit,
  mediaErrorStrings as m,
} from './error-messages';
import {
  appealStateOf,
  contentStatusOf,
  matchesStatus,
  moveInOrder,
  reasonOf,
} from './portfolio-model';
import { portfolioStrings } from './strings';

const item = (over: Partial<PortfolioItem> = {}): PortfolioItem => ({
  id: 'x',
  kind: 'sample',
  status: 'approved',
  categoryId: null,
  caption: null,
  altText: null,
  sortOrder: 0,
  rejectCode: null,
  hiddenByOwner: false,
  hiddenByOperator: false,
  hasPeople: false,
  width: 2000,
  height: 1500,
  reviewedAt: null,
  createdAt: '2026-12-18T00:00:00Z',
  ...over,
});

describe('moveInOrder (UC-T03 A1)', () => {
  it('swaps with the neighbour and keeps the rest', () => {
    expect(moveInOrder(['a', 'b', 'c'], ['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveInOrder(['a', 'b', 'c'], ['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
  });
  it('uses the neighbour inside the filtered view but returns the full order', () => {
    expect(moveInOrder(['a', 'x', 'b', 'y', 'c'], ['a', 'b', 'c'], 'c', -1)).toEqual([
      'a',
      'x',
      'c',
      'y',
      'b',
    ]);
  });
  it('does nothing at the ends', () => {
    expect(moveInOrder(['a', 'b'], ['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
    expect(moveInOrder(['a', 'b'], ['a', 'b'], 'b', 1)).toEqual(['a', 'b']);
  });
});

describe('status presentation (BR-39: no "approved" before the server says so)', () => {
  it('maps lifecycle to chip', () => {
    expect(contentStatusOf(item({ status: 'uploading' }))).toBe('pending');
    expect(contentStatusOf(item({ status: 'processing' }))).toBe('pending');
    expect(contentStatusOf(item({ status: 'pending_review' }))).toBe('pending');
    expect(contentStatusOf(item({ status: 'approved' }))).toBe('approved');
    expect(contentStatusOf(item({ status: 'approved', hiddenByOwner: true }))).toBe('hidden');
    expect(contentStatusOf(item({ status: 'rejected' }))).toBe('rejected');
  });
  it('filters and reasons', () => {
    expect(matchesStatus(item({ status: 'pending_review' }), 'pending')).toBe(true);
    expect(matchesStatus(item({ status: 'approved' }), 'pending')).toBe(false);
    expect(reasonOf(item({ status: 'processing' }))).toBe(portfolioStrings.reason.processing);
    expect(reasonOf(item({ status: 'rejected', rejectCode: 'P04' }))).toMatch(/chữ/);
  });
  it('every standard reject code and technical code has a reason text', () => {
    for (const c of [...MODERATION_REJECT_CODES, 'PROCESS_FAILED', 'NOT_IMAGE', 'TOO_SMALL']) {
      expect(portfolioStrings.rejectReason(c)).not.toBe('');
    }
  });
});

describe('appealStateOf (BR-59)', () => {
  const now = new Date('2026-12-20T00:00:00Z');
  const rejected = item({
    status: 'rejected',
    rejectCode: 'P05',
    reviewedAt: '2026-12-18T00:00:00Z',
  });
  it('available within 14 days for P0x', () =>
    expect(appealStateOf(rejected, [], now)).toBe('available'));
  it('none for technical codes', () =>
    expect(appealStateOf({ ...rejected, rejectCode: 'PROCESS_FAILED' }, [], now)).toBe('none'));
  it('none after 14 days', () =>
    expect(appealStateOf(rejected, [], new Date('2027-01-05T00:00:00Z'))).toBe('none'));
  it('sent when a notice already carries an appeal', () =>
    expect(
      appealStateOf(
        rejected,
        [
          {
            noticeType: 'media',
            subjectId: 'x',
            kind: '',
            reasonCode: 'P05',
            createdAt: '',
            appealable: false,
            appealDeadline: null,
            appealStatus: 'open',
          },
        ],
        now,
      ),
    ).toBe('sent'));
});

describe('describeMediaError (UC-T02/T03 bảng ngoại lệ)', () => {
  it('flag off is a calm message, not generic', () => {
    expect(describeMediaError({ error: 'FORBIDDEN', detail: 'FEATURE_DISABLED' })).toBe(
      m.featureDisabled,
    );
    expect(isFeatureDisabled({ error: 'FORBIDDEN', detail: 'FEATURE_DISABLED' })).toBe(true);
    expect(isFeatureDisabled({ error: 'FORBIDDEN' })).toBe(false);
  });
  it.each([
    [{ error: 'VALIDATION', detail: 'FILE_TYPE' }, m.fileType],
    [{ error: 'VALIDATION', detail: 'FILE_TOO_LARGE' }, m.fileTooLarge],
    [{ error: 'VALIDATION', detail: 'IMAGE_TOO_SMALL' }, m.imageTooSmall],
    [{ error: 'VALIDATION', detail: 'CONTENT_REJECTED' }, m.contentRejected],
    [{ error: 'VALIDATION', detail: 'REGION_INACTIVE' }, m.inactiveItem],
    [{ error: 'NOT_ELIGIBLE', codes: ['CONSENT_REQUIRED'] }, m.consentRequired],
    [{ error: 'NOT_ELIGIBLE', codes: ['MEDIA_NOT_APPROVED'] }, m.notApproved],
    [{ error: 'LIMIT_REACHED', detail: 'MAX_SAMPLES' }, m.maxSamples],
    [{ error: 'LIMIT_REACHED', detail: 'DAILY_UPLOADS' }, m.dailyUploads],
    [{ error: 'LIMIT_REACHED', detail: 'MAX_PENDING_AVATARS' }, m.maxPendingAvatars],
    [{ error: 'ALREADY_EXISTS' }, m.alreadyExists],
    [{ error: 'WINDOW_CLOSED' }, m.windowClosed],
    [{ error: 'INVALID_TRANSITION' }, m.invalidTransition],
    [{ error: 'NOT_FOUND' }, m.notFound],
    [{ error: 'NETWORK' }, m.network],
  ] as const)('%j', (f, text) =>
    expect(
      describeMediaError({ ...f, codes: 'codes' in f ? [...f.codes] : undefined } as never),
    ).toBe(text),
  );

  it('LIMIT_REACHED without detail uses profile context', () => {
    expect(describeProfileLimit({ error: 'LIMIT_REACHED' }, 'categories')).toBe(m.maxCategories);
    expect(describeProfileLimit({ error: 'LIMIT_REACHED' }, 'regions')).toBe(m.maxRegions);
  });
});
