import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { OwnerBooking } from '@/lib/booking-model';
import { mockBookings } from '@/mocks/data';
import { mockData } from '@/data/store';
import { RescheduleScreen } from './RescheduleScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { router } = require('expo-router') as { router: { back: jest.Mock } };

// T5 10/12/2026 07:00 giờ VN. Lịch b1: T7 12/12 09:00–11:00; lịch khác: T7 12/12 14:00–16:00.
const NOW = Date.parse('2026-12-10T00:00:00Z');
const [template] = mockBookings;
if (!template) throw new Error('mock data missing');
const base: OwnerBooking = {
  ...template,
  id: 'b1',
  clientName: 'Trần Bảo',
  status: 'confirmed',
  paidVnd: 450000,
  startsAt: '2026-12-12T02:00:00.000Z',
  endsAt: '2026-12-12T04:00:00.000Z',
};
const other: OwnerBooking = {
  ...base,
  id: 'b2',
  clientName: 'Lê Minh',
  startsAt: '2026-12-12T07:00:00.000Z',
  endsAt: '2026-12-12T09:00:00.000Z',
};

beforeEach(() => {
  jest.useFakeTimers();
  router.back.mockClear();
  mockData.replace({ bookings: [base, other], events: [] });
});
afterEach(() => {
  jest.useRealTimers();
  mockData.reset();
});

async function open(id = 'b1') {
  await render(<RescheduleScreen id={id} nowMs={NOW} />);
  await act(async () => {
    jest.runAllTimers();
  });
}
const pressSave = () => fireEvent.press(screen.getAllByText('Dời lịch').at(-1) as never);

describe('RescheduleScreen (BF-07)', () => {
  it('moves the booking, keeps the duration and records the event', async () => {
    await open();
    await fireEvent.press(screen.getByText('16:00'));
    expect(screen.getByText('T7 12/12 · 16:00–18:00 · Chân dung ngoài trời')).toBeTruthy();
    await pressSave();
    await act(async () => {});
    const moved = mockData.snapshot().bookings.find((b) => b.id === 'b1');
    expect(moved).toMatchObject({
      startsAt: '2026-12-12T09:00:00.000Z',
      endsAt: '2026-12-12T11:00:00.000Z',
      paidVnd: 450000,
      status: 'confirmed',
    });
    expect(mockData.snapshot().events.at(-1)).toMatchObject({
      bookingId: 'b1',
      kind: 'rescheduled',
    });
    expect(router.back).toHaveBeenCalled();
  });

  it('says so in Vietnamese when the server reports a clash', async () => {
    await open();
    await fireEvent.press(screen.getByText('Giờ khác'));
    await fireEvent.changeText(screen.getByLabelText('Giờ bắt đầu'), '15:00');
    await pressSave();
    await act(async () => {});
    expect(screen.getByText('Giờ này vừa có lịch khác. Chọn giờ khác nhé.')).toBeTruthy();
    expect(mockData.snapshot().bookings.find((b) => b.id === 'b1')?.startsAt).toBe(base.startsAt);
    expect(router.back).not.toHaveBeenCalled();
  });

  it('does not allow moving to the same time', async () => {
    await open();
    await fireEvent.press(screen.getByText('09:00'));
    expect(screen.getByText('Đây vẫn là giờ hiện tại. Chọn giờ khác để dời.')).toBeTruthy();
    await pressSave();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('refuses bookings that are already closed', async () => {
    mockData.replace({ bookings: [{ ...base, status: 'completed' }] });
    await open();
    expect(screen.getByText('Lịch này không dời được nữa.')).toBeTruthy();
  });
});
