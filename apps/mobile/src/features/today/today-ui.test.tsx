import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { formatVnd } from '@shotbook/shared';
import { router } from 'expo-router';
import { bookingStrings } from '@/features/booking/strings';
import { MOCK_NOW } from '@/mocks/data';
import { mockData } from '@/data/store';
import { ToastProvider } from '@/ui/Toast';
import { TodayScreen } from './TodayScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  mockData.reset();
});

async function renderLoaded() {
  await render(
    <ToastProvider>
      <TodayScreen nowMs={MOCK_NOW} />
    </ToastProvider>,
  );
  await act(async () => {
    jest.runAllTimers();
  });
}

describe('TodayScreen (M3)', () => {
  it('lists "Cần xử lý" with the claimed booking first', async () => {
    await renderLoaded();
    expect(screen.getByText('Cần xử lý (4)')).toBeTruthy();
    // Thẻ E1 hiện số cọc + mã nội dung CK để đối chiếu, không hiện tổng tiền (docs/19 §2)
    expect(screen.getByText('450.000 ₫')).toBeTruthy();
    expect(screen.getByText('SBK7M2Q9')).toBeTruthy();
    expect(screen.getByText('Chờ bạn xác nhận cọc')).toBeTruthy();
    expect(screen.getByText(/Nội dung chuyển khoản/)).toBeTruthy();
    expect(screen.getByText('Bật thông báo để không lỡ lịch mới')).toBeTruthy();
  });

  it('confirms a claimed deposit from the card in two taps without opening the detail', async () => {
    await renderLoaded();
    await fireEvent.press(screen.getByLabelText('Xác nhận đã nhận cọc của Trần Bảo'));
    expect(screen.getByText(bookingStrings.depositTitle)).toBeTruthy();
    // Chưa chạm nút trong hộp thì chưa ghi nhận (ADR-006: cọc do thợ bấm tay)
    expect(mockData.snapshot().bookings.find((b) => b.id === 'k7m2q9')?.status).toBe(
      'awaiting_deposit',
    );
    await fireEvent.press(screen.getByText(bookingStrings.depositConfirm(formatVnd(450000))));
    const confirmed = mockData.snapshot().bookings.find((b) => b.id === 'k7m2q9');
    expect(confirmed?.status).toBe('confirmed');
    expect(confirmed?.paidVnd).toBe(450000);
    expect(await screen.findByText('Đã xác nhận cọc của Trần Bảo.')).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('approves a pending booking in one tap', async () => {
    await renderLoaded();
    await fireEvent.press(screen.getByLabelText('Duyệt lịch của Ngô Hà'));
    expect(await screen.findByText('Cần xử lý (3)')).toBeTruthy();
    expect(mockData.snapshot().bookings.find((b) => b.id === 'n2q5t6')?.status).toBe('confirmed');
  });

  it('shows the empty state with a share action when there are no bookings', async () => {
    await act(async () => mockData.replace({ bookings: [] }));
    await renderLoaded();
    expect(screen.queryByText(/Cần xử lý/)).toBeNull();
    expect(screen.getByText('Chưa có lịch nào. Gửi link đặt lịch cho khách nhé.')).toBeTruthy();
    expect(screen.getByText('Chia sẻ link')).toBeTruthy();
  });

  it('warns when the owner has no deposit account yet', async () => {
    await act(async () => mockData.patchProfile({ bank: null }));
    await renderLoaded();
    expect(screen.getByText('Khách chưa thể cọc — thêm tài khoản nhận cọc')).toBeTruthy();
  });
});
