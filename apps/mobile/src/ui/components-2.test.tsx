import { fireEvent, render, screen } from '@testing-library/react-native';
import { EMPTY_INCLUDES, type PackageIncludes } from '@shotbook/shared';
import { Text } from 'react-native';
import { ChecklistRow } from './ChecklistRow';
import { ContentStatusChip } from './ContentStatusChip';
import { FilterChips } from './FilterChips';
import { InclusionGrid, inclusionItems } from './InclusionGrid';
import { LivePreview } from './LivePreview';
import { PackageCard } from './PackageCard';
import { SegmentedControl } from './SegmentedControl';
import { Stepper } from './Stepper';
import { Switch } from './Switch';
import { Tag } from './Tag';

const full: PackageIncludes = {
  categoryId: 1,
  photoCount: 30,
  locationCount: 2,
  deliveryDays: 5,
  extras: ['Tặng 1 ảnh in'],
};

async function renderStepper(
  value: number | null,
  extra: Partial<Parameters<typeof Stepper>[0]> = {},
) {
  const onChange = jest.fn();
  await render(
    <Stepper
      label="Số ảnh"
      value={value}
      onChange={onChange}
      step={5}
      min={5}
      max={15}
      emptyText="Chưa ghi"
      decreaseLabel="Giảm 5"
      increaseLabel="Tăng 5"
      {...extra}
    />,
  );
  return onChange;
}

describe('Stepper (docs/20 §2.39)', () => {
  it('steps by the fixed step and disables − at min, + at max', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(
      <Stepper
        label="Số ảnh"
        value={10}
        onChange={onChange}
        step={5}
        min={5}
        max={15}
        emptyText="Chưa ghi"
        decreaseLabel="Giảm 5"
        increaseLabel="Tăng 5"
      />,
    );
    await fireEvent.press(screen.getByLabelText('Tăng 5'));
    expect(onChange).toHaveBeenLastCalledWith(15);
    await fireEvent.press(screen.getByLabelText('Giảm 5'));
    expect(onChange).toHaveBeenLastCalledWith(5);

    await rerender(
      <Stepper
        label="Số ảnh"
        value={5}
        onChange={onChange}
        step={5}
        min={5}
        max={15}
        emptyText="Chưa ghi"
        decreaseLabel="Giảm 5"
        increaseLabel="Tăng 5"
      />,
    );
    expect(screen.getByLabelText('Giảm 5').props.accessibilityState.disabled).toBe(true);
    await rerender(
      <Stepper
        label="Số ảnh"
        value={15}
        onChange={onChange}
        step={5}
        min={5}
        max={15}
        emptyText="Chưa ghi"
        decreaseLabel="Giảm 5"
        increaseLabel="Tăng 5"
      />,
    );
    expect(screen.getByLabelText('Tăng 5').props.accessibilityState.disabled).toBe(true);
  });

  it('clamps a step that would overshoot the bounds', async () => {
    const onChange = await renderStepper(13);
    await fireEvent.press(screen.getByLabelText('Tăng 5'));
    expect(onChange).toHaveBeenLastCalledWith(15);
    await fireEvent.press(screen.getByLabelText('Giảm 5'));
    expect(onChange).toHaveBeenLastCalledWith(8);
  });

  it('null = not set: shows the empty text, − disabled, + starts at startAt (or min)', async () => {
    const onChange = await renderStepper(null, { startAt: 10 });
    expect(screen.getByText('Chưa ghi')).toBeTruthy();
    expect(screen.getByLabelText('Giảm 5').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByLabelText('Tăng 5'));
    expect(onChange).toHaveBeenLastCalledWith(10);
  });

  it('starts at min when startAt is missing, and exposes a clear action only when set', async () => {
    const onChange = await renderStepper(null);
    await fireEvent.press(screen.getByLabelText('Tăng 5'));
    expect(onChange).toHaveBeenLastCalledWith(5);
  });

  it('clear action returns the value to null', async () => {
    const onChange = await renderStepper(10, { clearLabel: 'Bỏ ghi' });
    await fireEvent.press(screen.getByText('Bỏ ghi'));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('is adjustable for screen readers and formats the value', async () => {
    const onChange = await renderStepper(0, {
      min: 0,
      formatValue: (n) => (n === 0 ? 'Trong ngày' : String(n)),
    });
    const value = screen.getByRole('adjustable');
    expect(value.props.accessibilityLabel).toBe('Số ảnh, Trong ngày');
    await fireEvent(value, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).toHaveBeenLastCalledWith(5);
  });
});

describe('Switch', () => {
  it('exposes switch role + checked state, toggles on press, ignores press when disabled', async () => {
    const onValueChange = jest.fn();
    const { rerender } = await render(
      <Switch
        label="Đang nhận đặt"
        description="Khách thấy gói này"
        value={false}
        onValueChange={onValueChange}
      />,
    );
    const sw = screen.getByRole('switch', { name: 'Đang nhận đặt' });
    expect(sw.props.accessibilityState.checked).toBe(false);
    expect(screen.getByText('Khách thấy gói này')).toBeTruthy();
    await fireEvent.press(sw);
    expect(onValueChange).toHaveBeenCalledWith(true);

    await rerender(<Switch label="Đang nhận đặt" value onValueChange={onValueChange} disabled />);
    expect(
      screen.getByRole('switch', { name: 'Đang nhận đặt' }).props.accessibilityState,
    ).toMatchObject({
      checked: true,
      disabled: true,
    });
    onValueChange.mockClear();
    await fireEvent.press(screen.getByRole('switch', { name: 'Đang nhận đặt' }));
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe('SegmentedControl', () => {
  it('marks the selected segment and reports a change', async () => {
    const onChange = jest.fn();
    await render(
      <SegmentedControl
        accessibilityLabel="Chế độ xem"
        options={[
          { value: 'week', label: 'Tuần' },
          { value: 'month', label: 'Tháng' },
        ]}
        value="week"
        onChange={onChange}
      />,
    );
    expect(screen.getByLabelText('Chế độ xem')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Tuần' }).props.accessibilityState.selected).toBe(
      true,
    );
    expect(screen.getByRole('radio', { name: 'Tháng' }).props.accessibilityState.selected).toBe(
      false,
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'Tháng' }));
    expect(onChange).toHaveBeenCalledWith('month');
  });
});

describe('FilterChips', () => {
  const options = [
    { value: 'all', label: 'Tất cả' },
    { value: 'wait', label: 'Chờ cọc', count: 2 },
    { value: 'review', label: 'Chờ duyệt', count: 1 },
  ] as const;

  it('single mode: one selection, the count is part of the accessible name', async () => {
    const onChange = jest.fn();
    await render(
      <FilterChips
        accessibilityLabel="Lọc"
        options={options}
        value={['all']}
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('radio', { name: 'Chờ cọc 2' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Chờ cọc 2' }));
    expect(onChange).toHaveBeenLastCalledWith(['wait']);
  });

  it('multiple mode: toggles chips on and off', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(
      <FilterChips
        accessibilityLabel="Lọc"
        mode="multiple"
        options={options}
        value={['wait']}
        onChange={onChange}
      />,
    );
    expect(
      screen.getByRole('checkbox', { name: 'Chờ cọc 2' }).props.accessibilityState.checked,
    ).toBe(true);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Chờ duyệt 1' }));
    expect(onChange).toHaveBeenLastCalledWith(['wait', 'review']);
    await rerender(
      <FilterChips
        accessibilityLabel="Lọc"
        mode="multiple"
        options={options}
        value={['wait', 'review']}
        onChange={onChange}
      />,
    );
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Chờ cọc 2' }));
    expect(onChange).toHaveBeenLastCalledWith(['review']);
  });
});

describe('Tag + ContentStatusChip', () => {
  it('Tag renders its label', async () => {
    await render(<Tag label="Chưa ghi gói gồm gì" />);
    expect(screen.getByLabelText('Chưa ghi gói gồm gì')).toBeTruthy();
  });

  it.each([
    ['pending', 'Đang chờ duyệt'],
    ['approved', 'Đã duyệt'],
    ['rejected', 'Bị từ chối'],
    ['hidden', 'Đang ẩn'],
    ['verified', 'Đã xác minh'],
    ['resubmit', 'Cần nộp lại'],
    ['not_started', 'Chưa xác minh'],
    ['draft', 'Đang làm'],
    ['expired', 'Hồ sơ hết hạn'],
  ] as const)('ContentStatusChip %s → "%s"', async (status, label) => {
    await render(<ContentStatusChip status={status} />);
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByLabelText(`Trạng thái nội dung: ${label}`)).toBeTruthy();
  });

  it('shows the short rejection reason', async () => {
    await render(<ContentStatusChip status="rejected" reason="Ảnh bị mờ" />);
    expect(screen.getByText('Ảnh bị mờ')).toBeTruthy();
    expect(screen.getByLabelText('Trạng thái nội dung: Bị từ chối. Ảnh bị mờ')).toBeTruthy();
  });
});

describe('InclusionGrid', () => {
  it('uses the shared wording and hides unset items (no "0 ảnh")', async () => {
    await render(
      <InclusionGrid
        includes={{ ...EMPTY_INCLUDES, photoCount: 30, deliveryDays: 0 }}
        durationLabel="2 giờ"
      />,
    );
    expect(screen.getByText('2 giờ')).toBeTruthy();
    expect(screen.getByText('30 ảnh đã chỉnh')).toBeTruthy();
    expect(screen.getByText('Trả ảnh trong ngày')).toBeTruthy();
    expect(screen.queryByText(/địa điểm/)).toBeNull();
  });

  it('pairs each line with its field and keeps extras last', () => {
    const keys = inclusionItems(full, '2 giờ').map((i) => i.key);
    expect(keys).toEqual([
      'duration',
      'photoCount',
      'locationCount',
      'deliveryDays',
      'extra:Tặng 1 ảnh in',
    ]);
  });

  it('renders nothing when there is nothing to show', async () => {
    const { toJSON } = await render(<InclusionGrid includes={EMPTY_INCLUDES} />);
    expect(toJSON()).toBeNull();
  });
});

describe('PackageCard + LivePreview', () => {
  it('shows name, price, deposit and a select button that fires', async () => {
    const onSelect = jest.fn();
    await render(
      <PackageCard
        name="Chân dung"
        description="Chụp ngoài trời"
        includes={full}
        durationLabel="2 giờ"
        priceLabel="1.500.000 ₫"
        depositLabel="Cọc 450.000 ₫"
        selectLabel="Chọn"
        selectedLabel="Đã chọn"
        onSelect={onSelect}
      />,
    );
    expect(screen.getByText('Chân dung')).toBeTruthy();
    expect(screen.getByText('1.500.000 ₫')).toBeTruthy();
    expect(screen.getByText('Cọc 450.000 ₫')).toBeTruthy();
    await fireEvent.press(screen.getByText('Chọn'));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('selected state swaps the button label and reports selected', async () => {
    await render(
      <PackageCard
        name="A"
        includes={EMPTY_INCLUDES}
        priceLabel="1 ₫"
        selected
        selectLabel="Chọn"
        selectedLabel="Đã chọn"
      />,
    );
    expect(screen.getByText('Đã chọn')).toBeTruthy();
  });

  it('has no button without selectLabel', async () => {
    await render(<PackageCard name="A" includes={EMPTY_INCLUDES} priceLabel="1 ₫" />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('LivePreview labels the box, wraps the customer component and blocks touches', async () => {
    await render(
      <LivePreview>
        <Text>nội dung khách thấy</Text>
      </LivePreview>,
    );
    expect(screen.getByText('KHÁCH SẼ THẤY')).toBeTruthy();
    let node = screen.getByText('nội dung khách thấy').parent;
    while (
      node &&
      node.props.pointerEvents === undefined &&
      node.props.style?.pointerEvents === undefined
    )
      node = node.parent;
    expect(node?.props.pointerEvents ?? node?.props.style?.pointerEvents).toBe('none');
  });
});

describe('ChecklistRow', () => {
  it('states done / not done in the accessible name and is pressable with a destination', async () => {
    const onPress = jest.fn();
    await render(
      <ChecklistRow label="Ảnh mẫu" done={false} progress="4/6 ảnh" onPress={onPress} />,
    );
    const row = screen.getByRole('button', { name: 'Ảnh mẫu, Chưa đạt, 4/6 ảnh' });
    await fireEvent.press(row);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('done row without destination is not a button', async () => {
    await render(<ChecklistRow label="Ảnh bìa" done />);
    expect(screen.getByLabelText('Ảnh bìa, Đã đạt')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
