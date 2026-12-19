import { render, screen } from '@testing-library/react-native';
import { auth, resetMockAuth } from '@/data/auth';
import { customerMe } from '@/data/customer-me-store';
import { createMockCustomerRepository } from '@/data/customer-mock';
import { MOCK_SLUG } from '@/data/customer-mock-data';
import { setCustomerRepository } from '@/data/customer-repository';
import { ToastProvider } from '@/ui/Toast';
import { socialStrings as t } from './social-strings';
import { WriteReviewScreen } from './WriteReviewScreen';

jest.mock('@/lib/env', () => ({ ...jest.requireActual('@/lib/env'), customerModeEnabled: true }));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
}));

const ui = (el: React.ReactElement) => <ToastProvider>{el}</ToastProvider>;

let current = new Date('2026-12-19T03:00:00.000Z');

async function bookingFor(later?: Date) {
  current = new Date('2026-12-19T03:00:00.000Z');
  const mock = createMockCustomerRepository({ now: () => current });
  setCustomerRepository(mock.repo);
  await auth.verifyOtp('khach@example.com', '123456');
  await customerMe.ensure({ displayName: 'Trần Thu Lan', phone: '+84912345678', termsVersion: 't' });
  const r = await mock.repo.createBooking({
    slug: MOCK_SLUG, packageId: 'pk-portrait', startsAt: '2026-12-21T01:00:00.000Z',
    contact: { name: 'Lan', phone: '+84912345678' }, location: '', note: '',
    privacyVersion: 'privacy-2026-12', clientRequestId: 'req-1',
  });
  if (!r.ok) throw new Error('booking');
  if (later) current = later;
  return { mock, id: r.value.bookingId };
}

afterEach(() => {
  resetMockAuth();
  customerMe.clear();
});

describe('K9 follows the server (docs/28 §2.11)', () => {
  it('shows the Vietnamese message for the server reason NOT_COMPLETED', async () => {
    const { id } = await bookingFor();
    await render(ui(<WriteReviewScreen bookingId={id} />));
    expect(await screen.findByText(t.write.ineligible.NOT_COMPLETED)).toBeTruthy();
  });

  it('locks editing once the owner replied (existing.canEdit = false, ownerReplied)', async () => {
    const { mock, id } = await bookingFor(new Date('2026-12-22T05:00:00.000Z'));
    mock.setBookingStatus(id, 'completed');
    const sub = await mock.repo.submitReview({ bookingId: id, rating: 5, body: 'Tốt' });
    if (!sub.ok) throw new Error('submit');
    mock.replyToReview(sub.value.reviewId, 'Cảm ơn');
    await render(ui(<WriteReviewScreen bookingId={id} />));
    expect(await screen.findByText(t.write.editLocked)).toBeTruthy();
  });

  it('offers the form (with the edit deadline) while the server allows editing', async () => {
    const { mock, id } = await bookingFor(new Date('2026-12-22T05:00:00.000Z'));
    mock.setBookingStatus(id, 'completed');
    await mock.repo.submitReview({ bookingId: id, rating: 4, body: 'Ổn' });
    await render(ui(<WriteReviewScreen bookingId={id} />));
    expect(await screen.findByText(t.write.update)).toBeTruthy();
    expect(screen.queryByText(t.write.editLocked)).toBeNull();
  });
});
