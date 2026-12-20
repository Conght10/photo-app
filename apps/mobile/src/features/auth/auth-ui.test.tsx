import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { resetMockAuth } from '@/data/auth';
import { LoginScreen } from './LoginScreen';
import { formatCooldown } from './use-email-otp';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canDismiss: jest.fn(() => false),
    dismissAll: jest.fn(),
  },
}));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  resetMockAuth();
});

async function toCodeStep() {
  await render(<LoginScreen />);
  await fireEvent.press(screen.getByText('Dùng thử ngay'));
  await fireEvent.changeText(screen.getByLabelText('Email'), ' An@Example.com ');
  await fireEvent.press(screen.getByText('Gửi mã'));
  await screen.findByLabelText('Mã 6 số trong email');
}

describe('LoginScreen (M1)', () => {
  it('explains who it is for and what it gives, with a labelled illustration', async () => {
    await render(<LoginScreen />);
    expect(screen.getByText('Dành cho nhiếp ảnh gia tự do')).toBeTruthy();
    expect(screen.getByText('Tiền vào thẳng tài khoản của bạn')).toBeTruthy();
    expect(screen.queryByText('Bắt đầu trong 3 bước')).toBeNull();
    expect(screen.getByLabelText(/^Minh hoạ màn Hôm nay/)).toBeTruthy();
    // Chưa chốt giá → không hứa "miễn phí" (CLAUDE.md §3)
    expect(screen.queryByText(/miễn phí/i)).toBeNull();
  });

  it('separates sign-up from sign-in and lets the user switch', async () => {
    await render(<LoginScreen />);
    const [signIn] = screen.getAllByText('Đăng nhập');
    if (!signIn) throw new Error('missing sign-in link');
    await fireEvent.press(signIn);
    expect(screen.getByText(/Nhập email bạn đã đăng ký/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Tạo tài khoản'));
    expect(screen.getByText(/thiết lập trang đặt lịch trong 3 bước/)).toBeTruthy();
  });

  it('auto-verifies a full code and goes to setup', async () => {
    await toCodeStep();
    expect(screen.getByText(/đã gửi mã tới an@example\.com/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Mã 6 số trong email'), '123456');
    await act(async () => {});
    expect(router.replace).toHaveBeenCalledWith('/setup');
  });

  it('shows a neutral error and rate-limits resend', async () => {
    await toCodeStep();
    await fireEvent.changeText(screen.getByLabelText('Mã 6 số trong email'), '000000');
    expect(
      await screen.findByText('Mã không đúng hoặc đã hết hạn. Thử lại hoặc gửi mã mới.'),
    ).toBeTruthy();
    expect(screen.getByText('Gửi lại mã sau 1:00')).toBeTruthy();
    for (let i = 0; i < 60; i++)
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    expect(screen.getByText('Gửi lại mã')).toBeTruthy();
  });

  it('hides "Tiếp tục với Google" until Google sign-in is configured', async () => {
    await render(<LoginScreen />);
    await fireEvent.press(screen.getByText('Dùng thử ngay'));
    expect(screen.queryByText('Tiếp tục với Google')).toBeNull();
  });

  it('formats the cooldown', () => {
    expect(formatCooldown(59)).toBe('0:59');
    expect(formatCooldown(60)).toBe('1:00');
  });
});
