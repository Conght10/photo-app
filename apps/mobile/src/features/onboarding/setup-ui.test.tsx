import { fireEvent, render, screen } from '@testing-library/react-native';
import { SetupScreen } from './SetupScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));

describe('SetupScreen (M2)', () => {
  it('previews the booking link live and flags a taken slug', async () => {
    await render(<SetupScreen />);
    await fireEvent.changeText(screen.getByLabelText('Tên hiển thị'), 'Nguyễn An');
    expect(screen.getByText(/Link này đã có người dùng/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Tên hiển thị'), 'Nguyễn An Studio');
    expect(screen.getByText(/Link còn trống/)).toBeTruthy();
  });

  it('requires terms, then shows the deposit customers will see on step 2', async () => {
    await render(<SetupScreen />);
    await fireEvent.changeText(screen.getByLabelText('Tên hiển thị'), 'Hà Linh');
    await fireEvent.press(screen.getByText('Tiếp tục'));
    expect(screen.getByText('Bạn cần đồng ý điều khoản để tiếp tục.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/Tôi đồng ý Điều khoản/));
    await fireEvent.press(screen.getByText('Tiếp tục'));
    expect(screen.getByText('Bước 2/3')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Giá (₫)'), '1.500.000');
    expect(screen.getByText(/Khách thấy 1\.500\.000.*cọc 30% = 450\.000/)).toBeTruthy();
  });
});
