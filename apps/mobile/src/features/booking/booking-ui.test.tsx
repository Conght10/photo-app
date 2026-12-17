import { fireEvent, render, screen } from '@testing-library/react-native';
import { ConfirmDepositDialog } from './ConfirmDepositDialog';
import { StatusChip } from './StatusChip';

describe('StatusChip', () => {
  it('shows the documented label with an accessible status', async () => {
    await render(<StatusChip status="awaiting_deposit" />);
    expect(screen.getByText('Chờ cọc')).toBeTruthy();
    expect(screen.getByLabelText('Trạng thái: Chờ cọc')).toBeTruthy();
  });

  it('marks a claimed hold without claiming it is paid (ADR-006)', async () => {
    await render(<StatusChip status="awaiting_deposit" claimed />);
    expect(screen.getByLabelText('Trạng thái: Chờ bạn xác nhận cọc')).toBeTruthy();
    expect(screen.queryByText(/thanh toán thành công/i)).toBeNull();
  });
});

describe('ConfirmDepositDialog (M6)', () => {
  it('needs two presses and reports the amount actually received', async () => {
    const onConfirm = jest.fn();
    await render(
      <ConfirmDepositDialog
        visible
        depositCode="SB7K2M9Q"
        defaultAmountVnd={450000}
        onCancel={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    expect(screen.getByText('Bạn đã thấy tiền vào tài khoản với nội dung SB7K2M9Q?')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Số tiền thực nhận'), '400.000');
    await fireEvent.press(screen.getByText('Xác nhận đã nhận'));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText(/Ghi nhận đã nhận 400\.000/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Xác nhận đã nhận'));
    expect(onConfirm).toHaveBeenCalledWith(400000);
  });

  it('rejects an empty amount', async () => {
    const onConfirm = jest.fn();
    await render(
      <ConfirmDepositDialog
        visible
        depositCode="SB7K2M9Q"
        defaultAmountVnd={450000}
        onCancel={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    await fireEvent.changeText(screen.getByLabelText('Số tiền thực nhận'), '0');
    await fireEvent.press(screen.getByText('Xác nhận đã nhận'));
    expect(screen.getByText('Nhập số tiền lớn hơn 0.')).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
