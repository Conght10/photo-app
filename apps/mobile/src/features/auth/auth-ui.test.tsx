import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { LoginScreen } from './LoginScreen';
import { formatCooldown } from './use-email-otp';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function toCodeStep() {
  await render(<LoginScreen />);
  await fireEvent.press(screen.getByText('Bắt đầu bằng email'));
  await fireEvent.changeText(screen.getByLabelText('Email'), ' An@Example.com ');
  await fireEvent.press(screen.getByText('Gửi mã'));
}

describe('LoginScreen (M1)', () => {
  it('introduces the app honestly, labelled as an illustration', async () => {
    await render(<LoginScreen />);
    expect(screen.getByText('Cọc qua VietQR')).toBeTruthy();
    expect(screen.getByLabelText(/^Minh hoạ:/)).toBeTruthy();
  });

  it('auto-verifies a full code and goes to setup', async () => {
    await toCodeStep();
    expect(screen.getByText(/đã gửi tới an@example\.com/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Mã xác thực'), '123456');
    expect(router.replace).toHaveBeenCalledWith('/setup');
  });

  it('shows a neutral error and rate-limits resend', async () => {
    await toCodeStep();
    await fireEvent.changeText(screen.getByLabelText('Mã xác thực'), '000000');
    expect(
      screen.getByText('Mã không đúng hoặc đã hết hạn. Thử lại hoặc gửi mã mới.'),
    ).toBeTruthy();
    expect(screen.getByText('Gửi lại mã sau 1:00')).toBeTruthy();
    for (let i = 0; i < 60; i++)
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    expect(screen.getByText('Gửi lại mã')).toBeTruthy();
  });

  it('formats the cooldown', () => {
    expect(formatCooldown(59)).toBe('0:59');
    expect(formatCooldown(60)).toBe('1:00');
  });
});
