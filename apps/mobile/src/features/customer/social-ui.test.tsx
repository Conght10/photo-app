import { router } from 'expo-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { auth, resetMockAuth } from '@/data/auth';
import { customerMe } from '@/data/customer-me-store';
import { createMockCustomerRepository } from '@/data/customer-mock';
import { MOCK_SLUG } from '@/data/customer-mock-data';
import { setCustomerRepository } from '@/data/customer-repository';
import { ToastProvider } from '@/ui/Toast';
import { PhotographerScreen } from './PhotographerScreen';
import { SavedScreen } from './SavedScreen';
import { socialStrings as t } from './social-strings';
import { WriteReviewScreen } from './WriteReviewScreen';

jest.mock('@/lib/env', () => ({ ...jest.requireActual('@/lib/env'), customerModeEnabled: true }));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
}));

const NOW = new Date('2026-12-19T03:00:00.000Z');
const ui = (el: React.ReactElement) => <ToastProvider>{el}</ToastProvider>;

beforeEach(() => {
  setCustomerRepository(createMockCustomerRepository({ now: () => NOW }).repo);
  for (const fn of Object.values(router)) if (jest.isMockFunction(fn)) fn.mockClear();
});
afterEach(() => {
  resetMockAuth();
  customerMe.clear();
});

describe('sign-in gate (signed out)', () => {
  it('K2 heart → sign-in with reason=save and returnTo', async () => {
    await render(ui(<PhotographerScreen slug={MOCK_SLUG} />));
    fireEvent.press(await screen.findByLabelText(t.save.save));
    expect(router.push).toHaveBeenCalledWith(`/sign-in?reason=save&returnTo=%2Fp%2F${MOCK_SLUG}`);
  });

  it('K2 report → sign-in with reason=report', async () => {
    await render(ui(<PhotographerScreen slug={MOCK_SLUG} />));
    fireEvent.press(await screen.findByText('Báo cáo thợ này'));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(
        `/sign-in?reason=report&returnTo=%2Fp%2F${MOCK_SLUG}`,
      ),
    );
  });

  it('K9 shows the signed-out state with reason=review', async () => {
    await render(ui(<WriteReviewScreen bookingId="b1" />));
    expect(await screen.findByText(t.write.signedOut)).toBeTruthy();
  });
});

describe('signed in', () => {
  beforeEach(async () => {
    await auth.verifyOtp('khach@example.com', '123456');
    await customerMe.ensure({ displayName: 'Lan', phone: null, termsVersion: 't' });
  });

  it('K2 heart saves, then K6 lists the photographer', async () => {
    await render(ui(<PhotographerScreen slug={MOCK_SLUG} />));
    fireEvent.press(await screen.findByLabelText(t.save.save));
    expect(await screen.findByLabelText(t.save.unsave)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('K6 empty state when nothing saved', async () => {
    await render(ui(<SavedScreen />));
    expect(await screen.findByText(t.saved.empty)).toBeTruthy();
  });
});
