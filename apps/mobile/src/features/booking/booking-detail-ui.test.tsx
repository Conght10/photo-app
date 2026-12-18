import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { OwnerBooking } from '@/lib/booking-model';
import { mockBookings } from '@/mocks/data';
import { mockData } from '@/data/store';
import { BookingDetailScreen } from './BookingDetailScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
}));

const NOW = Date.parse('2026-12-10T00:00:00Z');
const [template] = mockBookings;
if (!template) throw new Error('mock data missing');

const base: OwnerBooking = {
  ...template,
  id: 'b1',
  clientName: 'Trần Bảo',
  depositVnd: 450000,
  paidVnd: 0,
  totalVnd: 1500000,
  claimedPaidAt: null,
  startsAt: '2026-12-12T02:00:00.000Z',
  endsAt: '2026-12-12T04:00:00.000Z',
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  mockData.reset();
});

async function open(patch: Partial<OwnerBooking>) {
  mockData.replace({ bookings: [{ ...base, ...patch }], events: [] });
  await render(<BookingDetailScreen id="b1" nowMs={NOW} />);
  await act(async () => {
    jest.runAllTimers();
  });
}

describe('BookingDetailScreen (M5, ADR-006)', () => {
  it('hides unfinished actions and says the status once', async () => {
    await open({ status: 'awaiting_deposit' });
    expect(screen.getByText('Dời lịch')).toBeTruthy();
    expect(screen.queryByText('Gửi lại link cọc')).toBeNull();
    expect(screen.queryByText(/nối máy chủ/)).toBeNull();
    expect(screen.getAllByText('Chờ cọc')).toHaveLength(1);
    expect(screen.getByText('Huỷ lịch')).toBeTruthy();
  });

  it('confirms the deposit in two presses (screen button, then dialog button)', async () => {
    await open({ status: 'awaiting_deposit' });
    await fireEvent.press(screen.getByText(/^Đã nhận cọc 450\.000/));
    expect(screen.getByText('Bạn đã thấy tiền vào tài khoản chưa?')).toBeTruthy();
    await fireEvent.press(screen.getByText(/^Đã nhận 450\.000/));
    await act(async () => {});
    expect(mockData.snapshot().bookings.find((b) => b.id === 'b1')?.status).toBe('confirmed');
  });

  it('asks before cancelling and never promises the customer is told', async () => {
    await open({ status: 'awaiting_deposit' });
    await fireEvent.press(screen.getByText('Huỷ lịch'));
    expect(screen.getByText('Huỷ lịch này?')).toBeTruthy();
    expect(screen.getByText('Giữ lịch')).toBeTruthy();
    expect(screen.queryByText(/sẽ được báo/)).toBeNull();
    expect(mockData.snapshot().bookings.find((b) => b.id === 'b1')?.status).toBe('awaiting_deposit');
  });

  it('explains a closed booking instead of showing nothing', async () => {
    await open({ status: 'cancelled' });
    expect(screen.getByText('Lịch này đã huỷ.')).toBeTruthy();
    expect(screen.queryByText('Huỷ lịch')).toBeNull();
  });

  it('shows the customer claim only inside the panel, without saying money arrived', async () => {
    await open({ status: 'awaiting_deposit', claimedPaidAt: '2026-12-09T15:00:00.000Z' });
    expect(screen.getByLabelText('Trạng thái: Chờ bạn xác nhận cọc')).toBeTruthy();
    expect(screen.getByText('Khách báo đã chuyển lúc 22:00')).toBeTruthy();
    expect(screen.getByText('Phần sọc là khách báo, bạn chưa xác nhận.')).toBeTruthy();
    expect(screen.queryByText(/đã thanh toán/i)).toBeNull();
  });
});
