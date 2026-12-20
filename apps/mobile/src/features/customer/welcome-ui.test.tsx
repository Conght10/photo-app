import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { getAppMode, resetAppMode } from '@/data/app-mode-store';
import { resetMockAuth } from '@/data/auth';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { SignInScreen } from './SignInScreen';
import { WelcomeScreen } from './WelcomeScreen';

let mockFlag = false;
jest.mock('@/lib/env', () =>
  Object.defineProperty({ ...jest.requireActual('@/lib/env') }, 'customerModeEnabled', {
    get: () => mockFlag,
    enumerable: true,
  }),
);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() },
}));

const NOTE = 'Một tài khoản dùng được cho cả khách và thợ. Đổi chế độ trong Tài khoản / Hồ sơ.';

beforeEach(() => {
  for (const fn of Object.values(router)) if (jest.isMockFunction(fn)) fn.mockClear();
});
afterEach(() => {
  mockFlag = false;
  resetAppMode();
  resetMockAuth();
});

describe('K0 WelcomeScreen', () => {
  it('introduces the app for both sides without mentioning deposits', async () => {
    await render(<WelcomeScreen />);
    expect(screen.getByText('Shotbook')).toBeTruthy();
    expect(screen.getByText('Tìm thợ hợp ý, chốt lịch nhanh gọn.')).toBeTruthy();
    expect(screen.getByText('Bạn cần chụp ảnh')).toBeTruthy();
    expect(screen.getByText('Bạn là thợ chụp ảnh')).toBeTruthy();
    expect(screen.getByText('BẠN ĐẾN ĐỂ LÀM GÌ?')).toBeTruthy();
    expect(screen.queryByText(/cọc|VietQR/i)).toBeNull();
  });

  it('pushes (not replaces) so Back returns to K0', async () => {
    await render(<WelcomeScreen />);
    await fireEvent.press(screen.getByText('Tìm thợ chụp ảnh'));
    expect(getAppMode()).toBe('customer');
    expect(router.push).toHaveBeenCalledWith('/discover');
    await fireEvent.press(screen.getByText('Tôi là nhiếp ảnh gia'));
    expect(getAppMode()).toBe('owner');
    expect(router.push).toHaveBeenCalledWith('/login');
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe('M1 customer link and shared-account note', () => {
  it('hides both when the customer flag is off', async () => {
    await render(<LoginScreen />);
    expect(screen.queryByText('Bạn đang tìm thợ chụp ảnh?')).toBeNull();
    await fireEvent.press(screen.getByText('Dùng thử ngay'));
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  it('shows the link (sets customer mode, replaces to /discover) and the note when on', async () => {
    mockFlag = true;
    await render(<LoginScreen />);
    await fireEvent.press(screen.getByText('Bạn đang tìm thợ chụp ảnh?'));
    expect(getAppMode()).toBe('customer');
    expect(router.replace).toHaveBeenCalledWith('/discover');
    await fireEvent.press(screen.getByText('Dùng thử ngay'));
    expect(screen.getByText(NOTE)).toBeTruthy();
  });
});

describe('K4 SignInScreen', () => {
  it('shows the shared-account note at the email step', async () => {
    await render(<SignInScreen reason="account" returnTo="/" />);
    expect(screen.getByText(NOTE)).toBeTruthy();
  });
});
