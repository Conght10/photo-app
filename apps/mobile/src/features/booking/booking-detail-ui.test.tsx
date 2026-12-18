import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Share } from 'react-native';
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
  it('shows the actions of a waiting booking and says the status once', async () => {
    await open({ status: 'awaiting_deposit' });
    expect(screen.getByText('Dời lịch')).toBeTruthy();
    expect(screen.getByText('Gửi lại link cọc')).toBeTruthy();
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

  // BF-08: huỷ khi đã nhận tiền
  const cancelRow = () => mockData.snapshot().bookings.find((b) => b.id === 'b1');
  const pressCancelInDialog = async () => {
    const buttons = screen.getAllByText('Huỷ lịch');
    await fireEvent.press(buttons.at(-1) as (typeof buttons)[number]);
    await act(async () => {});
  };

  it('BF-08: cancels an unpaid booking after choosing a reason, with no refund question', async () => {
    await open({ status: 'awaiting_deposit' });
    await fireEvent.press(screen.getByText('Huỷ lịch'));
    expect(screen.queryByText('Hoàn toàn bộ')).toBeNull();
    await fireEvent.press(screen.getByText('Thợ bận'));
    await pressCancelInDialog();
    expect(cancelRow()?.status).toBe('cancelled');
  });

  it('BF-08: requires a refund choice once a deposit was received, and says the owner refunds outside the app', async () => {
    await open({ status: 'confirmed', paidVnd: 450000 });
    await fireEvent.press(screen.getByText('Huỷ lịch'));
    expect(screen.getByText(/tự chuyển tiền hoàn cho khách/)).toBeTruthy();
    expect(screen.queryByText(/đã hoàn tiền/i)).toBeNull();
    await fireEvent.press(screen.getByText('Khách huỷ'));
    await pressCancelInDialog();
    expect(screen.getByText('Chọn hoàn tiền hay không hoàn.')).toBeTruthy();
    expect(cancelRow()?.status).toBe('confirmed');
  });

  it('BF-08: full refund records the whole amount', async () => {
    await open({ status: 'confirmed', paidVnd: 450000 });
    await fireEvent.press(screen.getByText('Huỷ lịch'));
    await fireEvent.press(screen.getByText('Khách huỷ'));
    await fireEvent.press(screen.getByText('Hoàn toàn bộ'));
    expect(screen.getByText(/bạn hoàn 450\.000.* cho khách \(bạn tự chuyển\)/)).toBeTruthy();
    await pressCancelInDialog();
    expect(cancelRow()?.status).toBe('cancelled');
    expect(cancelRow()?.paidVnd).toBe(0);
  });

  it('BF-08: partial refund must be above 0 and not above what was received', async () => {
    await open({ status: 'confirmed', paidVnd: 450000 });
    await fireEvent.press(screen.getByText('Huỷ lịch'));
    await fireEvent.press(screen.getByText('Thợ bận'));
    await fireEvent.press(screen.getByText('Hoàn một phần'));
    await pressCancelInDialog();
    expect(screen.getByText('Nhập số tiền hoàn lớn hơn 0 ₫.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Số tiền hoàn'), '500000');
    await pressCancelInDialog();
    expect(screen.getByText(/không được lớn hơn số đã nhận/)).toBeTruthy();
    expect(cancelRow()?.status).toBe('confirmed');
    await fireEvent.changeText(screen.getByLabelText('Số tiền hoàn'), '200000');
    await pressCancelInDialog();
    expect(cancelRow()?.status).toBe('cancelled');
    expect(cancelRow()?.paidVnd).toBe(250000);
  });

  it('BF-08: "Không hoàn" cancels and keeps the received amount on record', async () => {
    await open({ status: 'confirmed', paidVnd: 450000 });
    await fireEvent.press(screen.getByText('Huỷ lịch'));
    await fireEvent.press(screen.getByText('Lý do khác'));
    await fireEvent.press(screen.getByText('Không hoàn'));
    await pressCancelInDialog();
    expect(cancelRow()?.status).toBe('cancelled');
    expect(cancelRow()?.paidVnd).toBe(450000);
  });

  // BF-04: gửi lại link cọc
  it('BF-04: warns the old link stops working, then shares the new link', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await open({ status: 'awaiting_deposit' });
    const oldToken = cancelRow()?.publicToken;
    await fireEvent.press(screen.getByText('Gửi lại link cọc'));
    expect(screen.getByText(/Link cũ khách đang giữ sẽ không mở được nữa/)).toBeTruthy();
    expect(share).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Tạo link và gửi'));
    await act(async () => {});
    const newToken = cancelRow()?.publicToken;
    expect(newToken).not.toBe(oldToken);
    expect(share).toHaveBeenCalledTimes(1);
    expect(share.mock.calls[0]?.[0].message).toContain(`/b/${newToken}`);
    expect(share.mock.calls[0]?.[0].message).not.toContain(oldToken ?? 'x');
    share.mockRestore();
  });

  it('BF-04: keeps the old link when the owner backs out', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await open({ status: 'awaiting_deposit' });
    const oldToken = cancelRow()?.publicToken;
    await fireEvent.press(screen.getByText('Gửi lại link cọc'));
    await fireEvent.press(screen.getByText('Để link cũ'));
    expect(cancelRow()?.publicToken).toBe(oldToken);
    expect(share).not.toHaveBeenCalled();
    share.mockRestore();
  });

  it('BF-04: no resend where paying makes no sense', async () => {
    await open({ status: 'confirmed' });
    expect(screen.queryByText('Gửi lại link cọc')).toBeNull();
  });
});
