import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { statusLabel } from '@/features/booking/strings';
import { Choice } from './Choice';
import { ConfirmDialog } from './ConfirmDialog';
import { EmptyState } from './EmptyState';
import { tabContentClearance } from './GlassTabBar';
import * as Icons from './icons';
import { ListRow } from './ListRow';
import { MoneyField } from './MoneyField';
import { MoneyRow } from './MoneyRow';
import { ProgressBar } from './ProgressBar';
import { Sheet } from './Sheet';
import { StatusChip } from './StatusChip';
import { TimeSlotGrid } from './TimeSlotGrid';
import { TOAST_DURATION_MS, ToastProvider, useToast } from './Toast';

describe('StatusChip (reads the single status map)', () => {
  it.each(Object.entries(statusLabel))('shows the mapped label for %s', async (status, label) => {
    await render(<StatusChip status={status as keyof typeof statusLabel} />);
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByLabelText(`Trạng thái: ${label}`)).toBeTruthy();
  });

  it('says "Chờ bạn xác nhận cọc" for a claimed hold and never "đã nhận" (ADR-006)', async () => {
    await render(<StatusChip status="awaiting_deposit" claimed icon={false} />);
    expect(screen.getByText('Chờ bạn xác nhận cọc')).toBeTruthy();
    expect(screen.queryByText(/đã nhận|đã cọc/i)).toBeNull();
  });

  it('ignores the claimed flag for other statuses', async () => {
    await render(<StatusChip status="confirmed" claimed />);
    expect(screen.getByText('Đã xác nhận')).toBeTruthy();
  });
});

describe('ConfirmDialog', () => {
  it('shows a question, optional slot, and calls primary / safe actions', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await render(
      <ConfirmDialog
        visible
        title="Huỷ lịch này?"
        body="Bạn nhớ báo khách."
        confirmLabel="Huỷ lịch"
        cancelLabel="Giữ lịch"
        tone="danger"
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        <Text>450.000 ₫</Text>
      </ConfirmDialog>,
    );
    expect(screen.getByText('Huỷ lịch này?')).toBeTruthy();
    expect(screen.getByText('450.000 ₫')).toBeTruthy();
    await fireEvent.press(screen.getByText('Huỷ lịch'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('Giữ lịch'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when not visible', async () => {
    await render(
      <ConfirmDialog
        visible={false}
        title="Hidden?"
        confirmLabel="OK"
        cancelLabel="Thôi"
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />,
    );
    expect(screen.queryByText('Hidden?')).toBeNull();
  });
});

describe('Toast', () => {
  function Trigger({ onUndo }: { onUndo: () => void }) {
    const toast = useToast();
    return (
      <Text
        onPress={() => toast.show('Đã duyệt lịch', { actionLabel: 'Hoàn tác', onAction: onUndo })}
      >
        go
      </Text>
    );
  }

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('appears, runs its action, and auto-hides after ~3 seconds', async () => {
    const onUndo = jest.fn();
    await render(
      <ToastProvider>
        <Trigger onUndo={onUndo} />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByText('go'));
    expect(screen.getByText('Đã duyệt lịch')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(TOAST_DURATION_MS + 50);
    });
    expect(screen.queryByText('Đã duyệt lịch')).toBeNull();

    await fireEvent.press(screen.getByText('go'));
    await fireEvent.press(screen.getByText('Hoàn tác'));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Đã duyệt lịch')).toBeNull();
  });

  it('is a harmless no-op without a provider', async () => {
    await render(<Trigger onUndo={jest.fn()} />);
    await fireEvent.press(screen.getByText('go'));
    expect(screen.queryByText('Đã duyệt lịch')).toBeNull();
  });
});

describe('EmptyState', () => {
  it('shows one sentence and an optional action', async () => {
    await render(<EmptyState text="Chưa có khách nào." action={<Text>Tạo lịch</Text>} />);
    expect(screen.getByText('Chưa có khách nào.')).toBeTruthy();
    expect(screen.getByText('Tạo lịch')).toBeTruthy();
  });
});

describe('MoneyField', () => {
  it('groups thousands, shows the ₫ suffix, and reports the VND integer', async () => {
    const onChangeValue = jest.fn();
    await render(
      <MoneyField label="Giá (₫)" value="" onChangeValue={onChangeValue} hint="Khách thấy giá" />,
    );
    expect(screen.getByText('₫')).toBeTruthy();
    expect(screen.getByText('Khách thấy giá')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Giá (₫)'), '1500000');
    expect(onChangeValue).toHaveBeenLastCalledWith('1.500.000', 1_500_000);
    await fireEvent.changeText(screen.getByLabelText('Giá (₫)'), '0');
    expect(onChangeValue).toHaveBeenLastCalledWith('0', null);
  });
});

describe('TimeSlotGrid', () => {
  it('groups by Sáng/Chiều/Tối, hides empty groups, and blocks disabled slots', async () => {
    const onChange = jest.fn();
    await render(
      <TimeSlotGrid
        label="Giờ còn trống"
        value="14:00"
        onChange={onChange}
        slots={[
          { time: '09:00' },
          { time: '10:00', disabled: true },
          { time: '14:00' },
        ]}
      />,
    );
    expect(screen.getByText('Sáng')).toBeTruthy();
    expect(screen.getByText('Chiều')).toBeTruthy();
    expect(screen.queryByText('Tối')).toBeNull();
    await fireEvent.press(screen.getByText('09:00'));
    expect(onChange).toHaveBeenCalledWith('09:00');
    await fireEvent.press(screen.getByText('10:00'));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('Choice disabled', () => {
  it('does not fire onChange when the whole group is disabled', async () => {
    const onChange = jest.fn();
    await render(
      <Choice
        label="Thời lượng"
        disabled
        value={null}
        onChange={onChange}
        options={[{ value: '60', label: '1 giờ' }]}
      />,
    );
    await fireEvent.press(screen.getByText('1 giờ'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('ProgressBar', () => {
  it('exposes progressbar semantics and clamps the value', async () => {
    await render(<ProgressBar variant="step" percent={140} accessibilityLabel="Bước 2/3" />);
    expect(screen.getByRole('progressbar', { name: 'Bước 2/3' })).toBeTruthy();
    expect(screen.getByLabelText('Bước 2/3').props.accessibilityValue).toEqual({
      min: 0,
      max: 100,
      now: 100,
    });
  });

  it('renders the striped deposit variant without crashing', async () => {
    await render(<ProgressBar variant="deposit" percent={30} striped accessibilityLabel="Cọc" />);
    expect(screen.getByLabelText('Cọc')).toBeTruthy();
  });
});

describe('MoneyRow', () => {
  it('shows label, value and optional caption', async () => {
    await render(<MoneyRow label="Cọc" value="450.000 ₫" caption="Khách báo đã chuyển" tone="claimed" />);
    expect(screen.getByText('Cọc')).toBeTruthy();
    expect(screen.getByText('450.000 ₫')).toBeTruthy();
    expect(screen.getByText('Khách báo đã chuyển')).toBeTruthy();
  });
});

describe('Sheet', () => {
  it('shows title and content only when visible, and closes via the scrim', async () => {
    const onClose = jest.fn();
    await render(
      <Sheet visible title="Chọn ngân hàng" onClose={onClose}>
        <Text>Vietcombank</Text>
      </Sheet>,
    );
    expect(screen.getByText('Chọn ngân hàng')).toBeTruthy();
    expect(screen.getByText('Vietcombank')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Đóng'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('ListRow states', () => {
  it('switch row toggles; disabled row does not navigate; loading row is inert', async () => {
    const onSwitch = jest.fn();
    const onPress = jest.fn();
    await render(
      <>
        <ListRow label="Thông báo" switchValue={false} onSwitchChange={onSwitch} />
        <ListRow label="Bảo mật" onPress={onPress} disabled />
        <ListRow label="Gói chụp" onPress={onPress} loading />
        <ListRow label="Giờ rảnh" onPress={onPress} />
      </>,
    );
    await fireEvent.press(screen.getByText('Thông báo'));
    expect(onSwitch).toHaveBeenCalledWith(true);
    await fireEvent.press(screen.getByText('Bảo mật'));
    await fireEvent.press(screen.getByText('Gói chụp'));
    expect(onPress).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Giờ rảnh'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('icons (docs/20 §1.6)', () => {
  const names = [
    'CompassIcon', 'HeartIcon', 'CalendarCheckIcon', 'UserIcon', 'ShareIcon', 'StarIcon',
    'ShieldCheckIcon', 'ImageIcon', 'FilterIcon', 'FlagIcon', 'SendIcon', 'MinusIcon',
  ] as const;

  it.each(names)('%s renders', async (name) => {
    const Icon = Icons[name];
    await render(<Icon color="#000000" />);
  });

  it('HeartIcon renders filled and outline variants', async () => {
    await render(<Icons.HeartIcon color="#000000" filled />);
  });
});

describe('tabContentClearance', () => {
  it('owner mode (with +) keeps 160 + max(inset, 8)', () => {
    expect(tabContentClearance(0)).toBe(168);
    expect(tabContentClearance(34)).toBe(194);
  });

  it('customer mode (no +) is 96 + max(inset, 8)', () => {
    expect(tabContentClearance(0, false)).toBe(104);
    expect(tabContentClearance(34, false)).toBe(130);
  });
});
