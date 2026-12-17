import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { auth, resetMockAuth } from '@/data/auth';
import { authStrings } from '@/features/auth/strings';
import { mockData } from '@/data/store';
import { BankAccountScreen } from './BankAccountScreen';
import { validateBankForm } from './BankForm';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}));

beforeEach(async () => {
  // Xác thực lại cần biết người đang đăng nhập (email + id) — đăng nhập giả trước.
  await act(async () => {
    await auth.verifyOtp('ban@example.com', '123456');
  });
});
afterEach(() => {
  mockData.reset();
  resetMockAuth();
});

describe('BankAccountScreen (BF-11)', () => {
  it('BR-12: hides the bank form until the owner re-authenticates', async () => {
    await render(<BankAccountScreen />);
    expect(screen.queryByLabelText('Số tài khoản')).toBeNull();

    await fireEvent.press(screen.getByText(authStrings.sendCode));
    await fireEvent.changeText(await screen.findByLabelText(authStrings.code), '000000');
    await fireEvent.press(screen.getByText(authStrings.verify));
    expect(
      await screen.findByText('Mã không đúng hoặc đã hết hạn. Thử lại hoặc gửi mã mới.'),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Số tài khoản')).toBeNull();

    await fireEvent.changeText(screen.getByLabelText(authStrings.code), '123456');
    await fireEvent.press(screen.getByText(authStrings.verify));
    expect(await screen.findByLabelText('Số tài khoản')).toBeTruthy();
  });
});

describe('validateBankForm', () => {
  it('normalizes holder name and strips spaces in account number', () => {
    expect(
      validateBankForm({ bin: '970436', accountNo: '0123 4567 89', accountName: 'Nguyễn An' }),
    ).toEqual({
      ok: true,
      value: { bin: '970436', accountNo: '0123456789', accountName: 'NGUYEN AN' },
    });
  });

  it('reports each invalid field', () => {
    const r = validateBankForm({ bin: null, accountNo: '12', accountName: '!!' });
    expect(r.ok).toBe(false);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(['accountName', 'accountNo', 'bin']);
  });
});
