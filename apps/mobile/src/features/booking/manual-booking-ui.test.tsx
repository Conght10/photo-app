import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { mockBookings, mockClients } from '@/mocks/data';
import { mockData } from '@/data/store';
import { ManualBookingScreen } from './ManualBookingScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));

// T5 10/12/2026 07:00 giờ VN; lịch có sẵn 09:00–11:00 cùng ngày.
const NOW = Date.parse('2026-12-10T00:00:00Z');
const [client] = mockClients;
const [template] = mockBookings;
if (!client || !template) throw new Error('mock data missing');

beforeEach(() => {
  jest.useFakeTimers();
  mockData.replace({
    bookings: [
      {
        ...template,
        id: 'taken1',
        clientName: 'Lê Minh',
        status: 'confirmed',
        startsAt: '2026-12-10T02:00:00.000Z',
        endsAt: '2026-12-10T04:00:00.000Z',
      },
    ],
  });
});
afterEach(() => {
  jest.useRealTimers();
  mockData.reset();
});

async function renderLoaded(nowMs = NOW) {
  await render(<ManualBookingScreen nowMs={nowMs} />);
  await act(async () => {
    jest.runAllTimers();
  });
}

describe('ManualBookingScreen (M7, BF-06)', () => {
  it('offers only free times and saves with one tap per field', async () => {
    await renderLoaded();
    expect(screen.queryByText('09:00')).toBeNull();
    await fireEvent.press(screen.getByText(client.name));
    await fireEvent.press(screen.getByText('14:00'));
    expect(screen.getByText('T5 10/12 · 14:00–16:00 · Chân dung ngoài trời')).toBeTruthy();
    await fireEvent.press(screen.getByText('Lưu lịch'));
    await act(async () => {});
    const added = mockData.snapshot().bookings.find((b) => b.id !== 'taken1');
    expect(added?.startsAt).toBe('2026-12-10T07:00:00.000Z');
    expect(added?.clientName).toBe(client.name);
  });

  it('blocks a typed time that overlaps another booking', async () => {
    await renderLoaded();
    await fireEvent.press(screen.getByText(client.name));
    await fireEvent.press(screen.getByText('Giờ khác'));
    await fireEvent.changeText(screen.getByLabelText('Giờ bắt đầu'), '10:00');
    await fireEvent.press(screen.getByText('Lưu lịch'));
    expect(screen.getByText('Trùng với lịch của Lê Minh (09:00–11:00).')).toBeTruthy();
    expect(mockData.snapshot().bookings).toHaveLength(1);
  });

  it('prefills the received deposit with the package deposit', async () => {
    await renderLoaded();
    await fireEvent.press(screen.getByText('Khách đã cọc rồi'));
    expect(screen.getByLabelText('Số tiền đã nhận (₫)').props.value).toBe('450.000');
  });

  it('opens on the next day with free time when today is over', async () => {
    await renderLoaded(Date.parse('2026-12-10T15:00:00Z')); // 22:00 giờ VN
    expect(screen.getByLabelText('Chọn ngày T6 11/12').props.accessibilityState).toEqual({
      selected: true,
    });
    expect(screen.getByText('08:00')).toBeTruthy();
  });
});
