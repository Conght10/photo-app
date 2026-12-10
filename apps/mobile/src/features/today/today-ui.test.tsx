import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { MOCK_NOW } from '@/mocks/data';
import { mockStore } from '@/mocks/store';
import { TodayScreen } from './TodayScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  mockStore.reset();
});

async function renderLoaded() {
  await render(<TodayScreen nowMs={MOCK_NOW} />);
  expect(screen.getByLabelText('Đang tải…')).toBeTruthy();
  await act(async () => {
    jest.runAllTimers();
  });
}

describe('TodayScreen (M3)', () => {
  it('lists "Cần xử lý" with the claimed booking first', async () => {
    await renderLoaded();
    expect(screen.getByText('Cần xử lý (4)')).toBeTruthy();
    // Thẻ cọc hiện số cọc + mã nội dung CK để đối chiếu, không hiện tổng tiền (docs/19 §2)
    expect(screen.getByText(/Báo đã chuyển 450\.000.*SBK7M2Q9/)).toBeTruthy();
    expect(screen.getByText('Bật thông báo để không lỡ lịch mới')).toBeTruthy();
  });

  it('confirms a claimed deposit from the card in two steps without opening the detail', async () => {
    await renderLoaded();
    await fireEvent.press(screen.getByLabelText('Xác nhận đã nhận cọc của Trần Bảo'));
    expect(screen.getByText('Bạn đã thấy tiền vào tài khoản với nội dung SBK7M2Q9?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Xác nhận đã nhận'));
    expect(mockStore.getState().bookings.find((b) => b.id === 'k7m2q9')?.status).toBe(
      'awaiting_deposit',
    );
    await fireEvent.press(screen.getByText('Xác nhận đã nhận'));
    const confirmed = mockStore.getState().bookings.find((b) => b.id === 'k7m2q9');
    expect(confirmed?.status).toBe('confirmed');
    expect(confirmed?.paidVnd).toBe(450000);
    expect(screen.getByText('Đã xác nhận cọc của Trần Bảo.')).toBeTruthy();
  });

  it('approves a pending booking in one tap', async () => {
    await renderLoaded();
    await fireEvent.press(screen.getByLabelText('Duyệt lịch của Ngô Hà'));
    expect(mockStore.getState().bookings.find((b) => b.id === 'n2q5t6')?.status).toBe('confirmed');
    expect(screen.getByText('Cần xử lý (3)')).toBeTruthy();
  });

  it('shows the empty state with a share action when there are no bookings', async () => {
    await act(async () => mockStore.replaceBookings([]));
    await renderLoaded();
    expect(screen.queryByText(/Cần xử lý/)).toBeNull();
    expect(screen.getByText('Chưa có lịch nào. Gửi link đặt lịch cho khách nhé.')).toBeTruthy();
    expect(screen.getByText('Chia sẻ link')).toBeTruthy();
  });

  it('warns when the owner has no deposit account yet', async () => {
    await act(async () => mockStore.updateProfile({ bank: null }));
    await renderLoaded();
    expect(screen.getByText('Khách chưa thể cọc — thêm tài khoản nhận cọc')).toBeTruthy();
  });
});
