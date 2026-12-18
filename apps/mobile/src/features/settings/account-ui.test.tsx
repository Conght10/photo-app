import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { auth, resetMockAuth } from '@/data/auth';
import { authStrings } from '@/features/auth/strings';
import { mockData } from '@/data/store';
import { ChangeSlugScreen } from './ChangeSlugScreen';
import { DeleteAccountScreen } from './DeleteAccountScreen';
import { SettingsScreen } from './SettingsScreen';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { router } = require('expo-router') as {
  router: { back: jest.Mock; push: jest.Mock; replace: jest.Mock };
};

const NOW = Date.parse('2026-12-18T00:00:00Z');

beforeEach(async () => {
  jest.useFakeTimers();
  router.back.mockClear();
  router.push.mockClear();
  router.replace.mockClear();
  await act(async () => {
    await auth.verifyOtp('ban@example.com', '123456');
  });
});
afterEach(() => {
  jest.useRealTimers();
  mockData.reset();
  resetMockAuth();
});

async function settle() {
  await act(async () => {
    jest.advanceTimersByTime(500);
  });
}

describe('ChangeSlugScreen (BF-12)', () => {
  it('checks the new link live, asks once, then saves', async () => {
    await render(<ChangeSlugScreen nowMs={NOW} />);
    await fireEvent.changeText(screen.getByLabelText('Link mới'), 'admin');
    await settle();
    expect(screen.getByText(/Link này đã có người dùng/)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Link mới'), 'an-chup-anh');
    await settle();
    expect(screen.getByText('✓ Link còn trống')).toBeTruthy();
    await fireEvent.press(screen.getAllByText('Đổi link').at(-1) as never);
    expect(screen.getByText('Đổi link đặt lịch?')).toBeTruthy();
    expect(mockData.snapshot().profile.slug).toBe('nguyen-an');
    // Nút trong hộp xác nhận nằm trước nút ở thanh đáy trong cây hiển thị.
    await fireEvent.press(screen.getAllByText('Đổi link').at(0) as never);
    await act(async () => {});
    expect(mockData.snapshot().profile.slug).toBe('an-chup-anh');
    expect(router.back).toHaveBeenCalled();
  });

  it('shows the 30-day wait and locks the field', async () => {
    mockData.patchProfile({ slugChangedAt: new Date(NOW - 8 * 24 * 3600 * 1000).toISOString() });
    await render(<ChangeSlugScreen nowMs={NOW} />);
    expect(screen.getByText('Bạn vừa đổi link. Đổi lại được sau 22 ngày nữa.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Link mới'), 'an-chup-anh');
    await settle();
    await fireEvent.press(screen.getAllByText('Đổi link').at(-1) as never);
    expect(screen.queryByText('Đổi link đặt lịch?')).toBeNull();
  });
});

describe('DeleteAccountScreen (BF-13, BR-12)', () => {
  const reauth = async () => {
    await fireEvent.press(screen.getByText(authStrings.sendCode));
    await fireEvent.changeText(await screen.findByLabelText(authStrings.code), '123456');
    await fireEvent.press(screen.getByText(authStrings.verify));
    await act(async () => {});
  };

  it('needs the word XOA, a fresh confirmation and a final dialog before deleting', async () => {
    await render(<DeleteAccountScreen nowMs={NOW} />);
    await fireEvent.press(screen.getByText('Tiếp tục'));
    expect(screen.queryByText(authStrings.sendCode)).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Gõ XOA để tiếp tục'), 'xoa');
    await fireEvent.press(screen.getByText('Tiếp tục'));

    await reauth();
    expect(screen.getByText('Xoá tài khoản này?')).toBeTruthy();
    expect(auth.getState().status).toBe('signedIn');
    await fireEvent.press(screen.getAllByText('Xoá tài khoản').at(-1) as never);
    await act(async () => {});
    expect(auth.getState().status).toBe('signedOut');
    expect(router.replace).toHaveBeenCalledWith('/login');
  });

  it('asks again when the server says the confirmation is too old', async () => {
    mockData.setReauthRequired(true);
    await render(<DeleteAccountScreen nowMs={NOW} />);
    await fireEvent.changeText(screen.getByLabelText('Gõ XOA để tiếp tục'), 'XOA');
    await fireEvent.press(screen.getByText('Tiếp tục'));
    await reauth();
    await fireEvent.press(screen.getAllByText('Xoá tài khoản').at(-1) as never);
    await act(async () => {});
    expect(screen.getByText('Nhập mã gửi qua email để xác nhận đây là bạn.')).toBeTruthy();
    expect(screen.getByText(authStrings.sendCode)).toBeTruthy();
    expect(auth.getState().status).toBe('signedIn');
  });

  it('warns about upcoming bookings', async () => {
    await render(<DeleteAccountScreen nowMs={Date.parse('2026-01-01T00:00:00Z')} />);
    expect(screen.getByText(/Bạn còn \d+ lịch sắp tới/)).toBeTruthy();
  });
});

describe('SettingsScreen › Bảo mật', () => {
  it('signs out of every device after a confirmation', async () => {
    await render(<SettingsScreen />);
    await fireEvent.press(screen.getByText('Đăng xuất mọi máy'));
    expect(screen.getByText('Đăng xuất khỏi mọi máy?')).toBeTruthy();
    expect(auth.getState().status).toBe('signedIn');
    await fireEvent.press(screen.getAllByText('Đăng xuất mọi máy').at(-1) as never);
    await act(async () => {});
    expect(auth.getState().status).toBe('signedOut');
    expect(router.replace).toHaveBeenCalledWith('/login');
  });

  it('opens the delete-account and change-link screens', async () => {
    await render(<SettingsScreen />);
    await fireEvent.press(screen.getByText('Xoá tài khoản'));
    expect(router.push).toHaveBeenCalledWith('/delete-account');
    await fireEvent.press(screen.getByText('Link đặt lịch'));
    expect(router.push).toHaveBeenCalledWith('/change-slug');
  });
});
