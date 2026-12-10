import { act, render, screen } from '@testing-library/react-native';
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
    expect(screen.getByText('Khách báo đã chuyển — kiểm tra tài khoản')).toBeTruthy();
    expect(screen.getByText('Bật thông báo để không lỡ lịch mới')).toBeTruthy();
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
    expect(screen.getByText('Khách chưa thể cọc — thêm tài khoản')).toBeTruthy();
  });
});
