import { router } from 'expo-router';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { resetAppMode, setAppMode } from '@/data/app-mode-store';
import { auth, resetMockAuth } from '@/data/auth';
import { customerMe } from '@/data/customer-me-store';
import { createMockCustomerRepository } from '@/data/customer-mock';
import { setCustomerRepository } from '@/data/customer-repository';
import Index from '../../../app/index';
import { SettingsScreen } from '@/features/settings/SettingsScreen';
import { bookingDraftStore } from '@/lib/sign-in-gate';
import { StatusChip } from '@/ui/StatusChip';
import { ToastProvider } from '@/ui/Toast';
import { AppointmentsScreen } from './AppointmentsScreen';
import { BookingScreen } from './BookingScreen';
import { ModeRow } from './ModeRow';
import { customerScreenStrings as s } from './strings';

let mockFlag = false;
jest.mock('@/lib/env', () =>
  Object.defineProperty({ ...jest.requireActual('@/lib/env') }, 'customerModeEnabled', {
    get: () => mockFlag,
    enumerable: true,
  }),
);
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native') as typeof import('react-native');
  return {
    router: {
      back: jest.fn(),
      push: jest.fn(),
      replace: jest.fn(),
      navigate: jest.fn(),
      canGoBack: () => true,
    },
    Redirect: ({ href }: { href: string }) => <Text>{`redirect:${href}`}</Text>,
  };
});

// T7 19/12/2026 10:00 giờ VN: giờ trống đầu tiên là T2 21/12 08:00.
const NOW = new Date('2026-12-19T03:00:00.000Z');

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(NOW.getTime());
  setCustomerRepository(createMockCustomerRepository({ now: () => NOW }).repo);
  for (const fn of Object.values(router)) if (jest.isMockFunction(fn)) fn.mockClear();
});
afterEach(() => {
  jest.restoreAllMocks();
  mockFlag = false;
  resetAppMode();
  resetMockAuth();
  customerMe.clear();
  bookingDraftStore.clear();
});

describe('cờ EXPO_PUBLIC_CUSTOMER_MODE tắt (app chỉ-thợ, như trước)', () => {
  it('cổng vào vẫn chuyển thẳng tới M1 (/login) và bỏ qua chế độ đã lưu', async () => {
    setAppMode('customer');
    await render(<Index />);
    expect(screen.getByText('redirect:/login')).toBeTruthy();
    expect(screen.queryByText('redirect:/welcome')).toBeNull();
    expect(screen.queryByText('redirect:/discover')).toBeNull();
  });

  it('không có hàng "Chuyển sang chế độ khách" ở Hồ sơ thợ khi cờ tắt', async () => {
    await render(
      <ToastProvider>
        <SettingsScreen />
      </ToastProvider>,
    );
    expect(screen.queryByText(s.mode.rowToCustomer)).toBeNull();
  });
});

describe('cờ bật', () => {
  it('lần đầu mở app chưa đăng nhập → K0', async () => {
    mockFlag = true;
    await render(<Index />);
    expect(await screen.findByText('redirect:/welcome')).toBeTruthy();
  });

  it('đã chọn chế độ khách → Khám phá', async () => {
    mockFlag = true;
    setAppMode('customer');
    await render(<Index />);
    expect(await screen.findByText('redirect:/discover')).toBeTruthy();
  });

  it('hàng chuyển chế độ ở Hồ sơ thợ hiện khi cờ bật', async () => {
    mockFlag = true;
    await render(
      <ToastProvider>
        <SettingsScreen />
      </ToastProvider>,
    );
    expect(screen.getByText(s.mode.rowToCustomer)).toBeTruthy();
  });

  it('M17: lần đầu hiện hộp giải thích, "Sang chế độ khách" đổi chế độ và về Khám phá', async () => {
    await render(
      <ToastProvider>
        <ModeRow />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByText(s.mode.rowToCustomer));
    expect(screen.getByText(s.mode.toCustomerTitle)).toBeTruthy();
    await fireEvent.press(screen.getByText(s.mode.toCustomerYes));
    await act(async () => {});
    expect(jest.mocked(router.replace)).toHaveBeenCalledWith('/discover');
  });
});

describe('nhãn ngôi khách (docs/20 §3.3)', () => {
  it.each([
    ['awaiting_deposit', false, 'Chờ bạn chuyển cọc'],
    ['awaiting_deposit', true, 'Chờ thợ xác nhận cọc'],
    ['pending_confirmation', false, 'Chờ thợ duyệt'],
    ['no_show', false, 'Không đến buổi chụp'],
  ] as const)('%s claimed=%s → %s', async (status, claimed, label) => {
    await render(<StatusChip status={status} claimed={claimed} audience="customer" />);
    expect(screen.getByText(label)).toBeTruthy();
  });

  it('không bao giờ nói "đã thanh toán" khi khách mới báo chuyển (ADR-006)', async () => {
    await render(<StatusChip status="awaiting_deposit" claimed audience="customer" />);
    expect(screen.queryByText(/thanh toán|đã nhận/i)).toBeNull();
  });
});

describe('K7 khi chưa đăng nhập', () => {
  it('hiện trạng thái riêng và nút Đăng nhập mở K4 với returnTo là chính tab', async () => {
    await render(<AppointmentsScreen />);
    expect(screen.getByText(s.appointments.signedOut)).toBeTruthy();
    await fireEvent.press(screen.getByText(s.generic.signIn));
    expect(jest.mocked(router.push)).toHaveBeenCalledWith(
      '/sign-in?reason=appointments&returnTo=%2Fappointments',
    );
  });

  it('có phiên nhưng chưa có hồ sơ khách (tài khoản thợ) → vẫn là trạng thái đăng nhập', async () => {
    await act(async () => {
      await auth.verifyOtp('tho@example.com', '123456');
    });
    await render(<AppointmentsScreen />);
    expect(await screen.findByText(s.appointments.signedOut)).toBeTruthy();
  });

  it('đã đăng nhập, chưa có lịch → câu trống + "Khám phá thợ"', async () => {
    await act(async () => {
      await auth.verifyOtp('khach@example.com', '123456');
      await customerMe.ensure({ displayName: 'Lan', phone: null, termsVersion: 't' });
    });
    await render(<AppointmentsScreen />);
    expect(await screen.findByText(s.appointments.emptyUpcoming)).toBeTruthy();
  });
});

describe('K3 đặt lịch khi chưa đăng nhập (cổng đăng nhập, docs/25 §1.4)', () => {
  it('chọn giờ + nhập liên hệ rồi "Giữ lịch" → lưu bản nháp và mở K4 reason=hold', async () => {
    await render(
      <ToastProvider>
        <BookingScreen slug="minh-anh" packageId="pk-portrait" />
      </ToastProvider>,
    );
    await fireEvent.press(await screen.findByText('08:00'));
    // Chưa có SĐT → thanh giá nói còn thiếu
    expect(screen.getByText(s.booking.needPhone)).toBeTruthy();

    await fireEvent.press(screen.getByText(s.booking.contactEdit));
    await fireEvent.changeText(screen.getByLabelText(s.booking.name), 'Trần Thu Lan');
    await fireEvent.changeText(screen.getByLabelText(s.booking.phone), '0912 345 678');
    await fireEvent.press(screen.getByText(s.booking.saveContact));

    await fireEvent.press(screen.getByText(s.booking.hold));
    expect(jest.mocked(router.push)).toHaveBeenCalledWith(
      '/sign-in?reason=hold&returnTo=%2Fbook%2Fminh-anh%3Fpackage%3Dpk-portrait',
    );
    const draft = bookingDraftStore.get();
    expect(draft?.slug).toBe('minh-anh');
    expect(draft?.packageId).toBe('pk-portrait');
    expect(draft?.startsAt).toBe('2026-12-21T01:00:00.000Z');
    expect(draft?.phone).toBe('+84912345678');
  });

  it('SĐT sai → lỗi dưới ô, không lưu liên hệ', async () => {
    await render(
      <ToastProvider>
        <BookingScreen slug="minh-anh" packageId="pk-portrait" />
      </ToastProvider>,
    );
    await fireEvent.press(await screen.findByText(s.booking.contactEdit));
    await fireEvent.changeText(screen.getByLabelText(s.booking.name), 'Lan');
    await fireEvent.changeText(screen.getByLabelText(s.booking.phone), '123');
    await fireEvent.press(screen.getByText(s.booking.saveContact));
    expect(screen.getByText(s.booking.phoneInvalid)).toBeTruthy();
  });

  it('thợ không có trang → "Trang đặt lịch hiện không khả dụng."', async () => {
    await render(
      <ToastProvider>
        <BookingScreen slug="khong-co" packageId={null} />
      </ToastProvider>,
    );
    expect(await screen.findByText(s.booking.unavailable)).toBeTruthy();
  });
});
