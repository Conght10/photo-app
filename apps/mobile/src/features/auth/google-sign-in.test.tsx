import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { auth, resetMockAuth } from '@/data/auth';
import { LoginScreen } from './LoginScreen';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canDismiss: jest.fn(() => false),
    dismissAll: jest.fn(),
  },
}));
jest.mock('@/lib/env', () => ({
  ...jest.requireActual<object>('@/lib/env'),
  googleAuthEnabled: true,
}));

afterEach(() => resetMockAuth());

describe('Google sign-in (ADR-018)', () => {
  it('offers Google above the email form, separated by "hoặc"', async () => {
    await render(<LoginScreen />);
    await fireEvent.press(screen.getByText('Dùng thử ngay'));
    expect(screen.getByText('Tiếp tục với Google')).toBeTruthy();
    // Đường kẻ "hoặc" chỉ để nhìn, ẩn với trình đọc màn hình.
    expect(screen.getByText('hoặc', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText('Email')).toBeTruthy();
  });

  it('signs in with Google and continues to setup with the Google name available', async () => {
    await render(<LoginScreen />);
    await fireEvent.press(screen.getByText('Dùng thử ngay'));
    await fireEvent.press(screen.getByText('Tiếp tục với Google'));
    await act(async () => {});
    expect(router.replace).toHaveBeenCalledWith('/setup');
    expect(auth.getState().user?.fullName).toBe('Nguyễn An');
  });

  it('BR-12: re-auth that lands on a different account signs out instead of continuing', async () => {
    await auth.signInWithGoogle();
    const r = await auth.signInWithGoogle({ expectUserId: 'someone-else' });
    expect(r).toEqual({ ok: false, error: 'WRONG_ACCOUNT' });
    expect(auth.getState().status).toBe('signedOut');
  });
});
