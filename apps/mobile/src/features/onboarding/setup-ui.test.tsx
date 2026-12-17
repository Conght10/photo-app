import { Alert } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { mockData } from '@/data/store';
import { SetupScreen } from './SetupScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));

afterEach(() => mockData.reset());

describe('SetupScreen (M2)', () => {
  it('previews the booking link live and flags a taken slug', async () => {
    await render(<SetupScreen />);
    // "demo-photographer" là slug của người khác trong dữ liệu mẫu
    await fireEvent.changeText(screen.getByLabelText('Tên hiển thị'), 'Demo Photographer');
    expect(await screen.findByText(/Link này đã có người dùng/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Tên hiển thị'), 'Demo Photographer HN');
    expect(await screen.findByText(/Link còn trống/)).toBeTruthy();
  });

  it('requires terms, then shows the deposit customers will see on step 2', async () => {
    await render(<SetupScreen />);
    await fireEvent.changeText(screen.getByLabelText('Tên hiển thị'), 'Hà Linh');
    await fireEvent.press(screen.getByText('Tiếp tục'));
    expect(screen.getByText('Bạn cần đồng ý điều khoản để tiếp tục.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/Tôi đồng ý Điều khoản/));
    await fireEvent.press(screen.getByText('Tiếp tục'));
    expect(await screen.findByText('Bước 2/3')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Giá (₫)'), '1.500.000');
    expect(screen.getByText(/Khách thấy 1\.500\.000.*cọc 30% = 450\.000/)).toBeTruthy();
  });

  it('BF-01: saves the profile and the first package before moving on', async () => {
    await render(<SetupScreen />);
    await fireEvent.changeText(screen.getByLabelText('Tên hiển thị'), 'Hà Linh');
    await fireEvent.press(screen.getByLabelText(/Tôi đồng ý Điều khoản/));
    await fireEvent.press(screen.getByText('Tiếp tục'));
    await screen.findByText('Bước 2/3');
    expect(mockData.snapshot().profile).toMatchObject({ displayName: 'Hà Linh', slug: 'ha-linh' });
    expect(
      screen.getByText('Giờ rảnh mặc định: T2–T7, 09:00–18:00. Sửa sau trong Cài đặt.'),
    ).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Tên gói'), 'Ảnh thẻ');
    await fireEvent.changeText(screen.getByLabelText('Giá (₫)'), '300.000');
    await fireEvent.press(screen.getByText('Tiếp tục'));
    expect(await screen.findByText('Bước 3/3')).toBeTruthy();
    expect(mockData.snapshot().packages.at(-1)).toMatchObject({
      name: 'Ảnh thẻ',
      priceVnd: 300_000,
      durationMin: 120,
      depositPercent: 30,
    });
  });
});

describe('SetupScreen back navigation', () => {
  it('step 1 back asks before leaving setup', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await render(<SetupScreen />);
    await fireEvent.press(screen.getByLabelText('Thoát thiết lập'));
    expect(alert).toHaveBeenCalledWith(
      'Thoát thiết lập?',
      expect.any(String),
      expect.arrayContaining([expect.objectContaining({ text: 'Thoát' })]),
    );
    alert.mockRestore();
  });

  it('step 3 back returns to step 2 and keeps the package (no duplicate)', async () => {
    await render(<SetupScreen />);
    await fireEvent.changeText(screen.getByLabelText('Tên hiển thị'), 'Hà Linh');
    await fireEvent.press(screen.getByLabelText(/Tôi đồng ý Điều khoản/));
    await fireEvent.press(screen.getByText('Tiếp tục'));
    await screen.findByText('Bước 2/3');
    await fireEvent.changeText(screen.getByLabelText('Tên gói'), 'Ảnh thẻ');
    await fireEvent.changeText(screen.getByLabelText('Giá (₫)'), '300.000');
    await fireEvent.press(screen.getByText('Tiếp tục'));
    await screen.findByText('Bước 3/3');
    const count = mockData.snapshot().packages.length;
    await fireEvent.press(screen.getByLabelText('Quay lại'));
    await screen.findByText('Bước 2/3');
    expect(screen.getByDisplayValue('Ảnh thẻ')).toBeTruthy();
    await fireEvent.press(screen.getByText('Tiếp tục'));
    await screen.findByText('Bước 3/3');
    expect(mockData.snapshot().packages.length).toBe(count);
  });
});
