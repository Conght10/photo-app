import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { mockData, ownerStore } from '@/data/store';
import { ClientDetailScreen } from './ClientDetailScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { router } = require('expo-router') as { router: { replace: jest.Mock } };

beforeEach(() => router.replace.mockClear());
afterEach(() => mockData.reset());

async function openEdit(id = 'c1') {
  await render(<ClientDetailScreen id={id} />);
  await fireEvent.press(screen.getByText('Sửa'));
}

describe('ClientDetailScreen › sửa khách (M8)', () => {
  it('saves a new name, phone and note', async () => {
    await openEdit();
    await fireEvent.changeText(screen.getByLabelText('Tên khách'), 'Trần Bảo Anh');
    await fireEvent.changeText(screen.getByLabelText('Số điện thoại'), '0988 111 222');
    await fireEvent.changeText(screen.getByLabelText('Ghi chú riêng'), '');
    await fireEvent.press(screen.getByText('Lưu thay đổi'));
    await act(async () => {});
    expect(mockData.snapshot().clients.find((c) => c.id === 'c1')).toMatchObject({
      name: 'Trần Bảo Anh',
      phone: '+84988111222',
      privateNote: null,
    });
    // quay lại màn chi tiết
    expect(screen.getByText('Lịch sử buổi chụp')).toBeTruthy();
  });

  it('validates before saving and keeps what was typed', async () => {
    await openEdit();
    await fireEvent.changeText(screen.getByLabelText('Tên khách'), '  ');
    await fireEvent.changeText(screen.getByLabelText('Số điện thoại'), '123');
    await fireEvent.press(screen.getByText('Lưu thay đổi'));
    expect(screen.getByText('Nhập tên khách.')).toBeTruthy();
    expect(screen.getByText('Số điện thoại chưa đúng.')).toBeTruthy();
    expect(mockData.snapshot().clients.find((c) => c.id === 'c1')?.name).toBe('Trần Bảo');
  });

  it('refuses a phone that belongs to another client', async () => {
    await openEdit();
    await fireEvent.changeText(screen.getByLabelText('Số điện thoại'), '0987654321');
    await fireEvent.press(screen.getByText('Lưu thay đổi'));
    await act(async () => {});
    expect(
      screen.getByText('Số điện thoại này đang là của một khách khác trong danh sách của bạn.'),
    ).toBeTruthy();
  });

  it('explains a phone that belongs to a deleted client (distinct from another live client)', async () => {
    mockData.replace({ bookings: [] });
    await act(async () => {
      await ownerStore.deleteClient('c3');
    });
    await openEdit();
    await fireEvent.changeText(screen.getByLabelText('Số điện thoại'), '0909123456');
    await fireEvent.press(screen.getByText('Lưu thay đổi'));
    await act(async () => {});
    expect(screen.getByText(/thuộc một khách bạn đã xoá trước đó/)).toBeTruthy();
    expect(mockData.snapshot().clients.find((c) => c.id === 'c1')?.phone).toBe('+84912345678');
  });

  it('blocks deleting a client who still has unfinished bookings', async () => {
    await openEdit();
    expect(screen.getByText(/còn \d+ lịch chưa kết thúc/)).toBeTruthy();
    expect(screen.queryByText('Xoá khách')).toBeNull();
  });

  it('soft-deletes after a confirmation', async () => {
    mockData.replace({ bookings: [] });
    await openEdit();
    await fireEvent.press(screen.getByText('Xoá khách'));
    expect(screen.getByText('Xoá khách này?')).toBeTruthy();
    expect(mockData.snapshot().clients.some((c) => c.id === 'c1')).toBe(true);
    await fireEvent.press(screen.getAllByText('Xoá khách').at(-1) as never);
    await act(async () => {});
    expect(mockData.snapshot().clients.some((c) => c.id === 'c1')).toBe(false);
    expect(router.replace).toHaveBeenCalledWith('/clients');
  });
});
