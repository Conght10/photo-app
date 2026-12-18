import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { auth, resetMockAuth } from '@/data/auth';
import { authStrings } from '@/features/auth/strings';
import { mockData } from '@/data/store';
import { BANKS } from '@shotbook/shared';
import { BankAccountScreen } from './BankAccountScreen';
import { validateBankForm } from './BankForm';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { router } = require('expo-router') as { router: { back: jest.Mock } };

beforeEach(async () => {
  router.back.mockClear();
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

describe('BankAccountScreen › server đòi xác nhận lại (BR-12)', () => {
  it('asks again, then retries the same save without retyping', async () => {
    const bank = BANKS[0];
    if (!bank) throw new Error('banks missing');
    await render(<BankAccountScreen />);
    await fireEvent.press(screen.getByText(authStrings.sendCode));
    await fireEvent.changeText(await screen.findByLabelText(authStrings.code), '123456');
    await fireEvent.press(screen.getByText(authStrings.verify));
    await fireEvent.press(await screen.findByLabelText('Ngân hàng'));
    await fireEvent.press(screen.getByText(bank.shortName));
    await fireEvent.changeText(screen.getByLabelText('Số tài khoản'), '0123456700');
    await fireEvent.changeText(screen.getByLabelText('Tên chủ tài khoản'), 'Nguyen An');
    await fireEvent.press(screen.getByText('Xem lại thông tin'));

    mockData.setReauthRequired(true);
    await fireEvent.press(screen.getByText('Lưu tài khoản'));
    await act(async () => {});
    expect(screen.getByText('Nhập mã gửi qua email để xác nhận đây là bạn.')).toBeTruthy();
    expect(mockData.snapshot().profile.bank?.accountLast4).toBe('6789');
    expect(screen.queryByLabelText('Số tài khoản')).toBeNull();

    mockData.setReauthRequired(false);
    await fireEvent.press(screen.getByText(authStrings.sendCode));
    await fireEvent.changeText(await screen.findByLabelText(authStrings.code), '123456');
    await fireEvent.press(screen.getByText(authStrings.verify));
    await act(async () => {});
    expect(mockData.snapshot().profile.bank).toMatchObject({ bin: bank.bin, accountLast4: '6700' });
    expect(router.back).toHaveBeenCalled();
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
