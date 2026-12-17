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
  it('confirms in one press and reports the amount actually received', async () => {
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
    expect(screen.getByText('Bạn đã thấy tiền vào tài khoản chưa?')).toBeTruthy();
    expect(screen.getByText(/SB7K2M9Q/)).toBeTruthy();
    expect(screen.getByLabelText('Số tiền thực nhận').props.value).toBe('450.000');
    await fireEvent.changeText(screen.getByLabelText('Số tiền thực nhận'), '400000');
    await fireEvent.press(screen.getByText(/^Đã nhận 400\.000/));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith(400000);
  });

  it('lets the owner back out without confirming', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await render(
      <ConfirmDepositDialog
        visible
        depositCode="SB7K2M9Q"
        defaultAmountVnd={450000}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );
    await fireEvent.press(screen.getByText('Chưa nhận'));
    expect(onCancel).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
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
    await fireEvent.press(screen.getByText('Đã nhận cọc'));
    expect(screen.getByText('Nhập số tiền lớn hơn 0 ₫.')).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
