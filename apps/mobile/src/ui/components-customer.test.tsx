import { fireEvent, render, screen } from '@testing-library/react-native';
import { AgendaFreeSlot } from './AgendaFreeSlot';
import { CategoryTile } from './CategoryTile';
import { FilterTileGroup } from './FilterTile';
import { MonthCalendar } from './MonthCalendar';
import { PhotographerCard } from './PhotographerCard';
import { PriceBar } from './PriceBar';
import { RatingInput } from './RatingInput';
import { RatingSummary, formatRatingScore } from './RatingSummary';
import { ReviewCard } from './ReviewCard';
import { StatTileGroup, formatVndShort } from './StatTile';
import { SummaryRow } from './SummaryRow';
import { VerifiedBadge } from './VerifiedBadge';
import { WeekStrip, weekRangeLabel } from './WeekStrip';

const photo = { uri: 'https://example.test/a.jpg' };

describe('RatingSummary (docs/20 §2.33, §3.9)', () => {
  it('formats the score with a decimal comma', () => {
    expect(formatRatingScore(4.87)).toBe('4,9');
  });

  it('shows the full line with a spoken label', async () => {
    await render(<RatingSummary score={4.9} count={32} />);
    expect(screen.getByText('4,9')).toBeTruthy();
    expect(screen.getByText('· 32 đánh giá')).toBeTruthy();
    expect(screen.getByLabelText('4,9 trên 5 sao, 32 đánh giá')).toBeTruthy();
  });

  it('compact variant reads "4,9 (32)"', async () => {
    await render(<RatingSummary score={4.9} count={32} variant="compact" />);
    expect(screen.getByText('4,9 (32)')).toBeTruthy();
  });

  it('hides the average under 3 reviews and says so when there are none', async () => {
    const { rerender } = await render(<RatingSummary score={5} count={2} />);
    expect(screen.getByText('2 đánh giá')).toBeTruthy();
    expect(screen.queryByText('5,0')).toBeNull();
    await rerender(<RatingSummary score={null} count={0} />);
    expect(screen.getByText('Chưa có đánh giá')).toBeTruthy();
  });
});

describe('ReviewCard (docs/20 §2.33)', () => {
  it('shows shot month in Asia/Ho_Chi_Minh, stars and the photographer reply', async () => {
    await render(
      <ReviewCard
        authorName="Lan P."
        shotAt="2026-10-31T18:00:00Z"
        rating={4}
        body="Chụp rất tự nhiên."
        reply="Cảm ơn bạn!"
      />,
    );
    // 18:00Z on 31/10 is already 01/11 in Vietnam.
    expect(screen.getByText('Chụp tháng 11/2026')).toBeTruthy();
    expect(screen.getByLabelText('4 trên 5 sao')).toBeTruthy();
    expect(screen.getByText('Thợ trả lời')).toBeTruthy();
    expect(screen.getByText('Cảm ơn bạn!')).toBeTruthy();
  });
});

describe('PhotographerCard (docs/20 §2.27)', () => {
  const base = {
    name: 'Minh Anh Studio',
    photo,
    categoryLabel: 'Chân dung',
    areaLabel: 'Hà Nội',
    fromPriceVnd: 1_500_000,
  };

  it('formats the from-price with formatVnd and opens on press', async () => {
    const onPress = jest.fn();
    await render(
      <PhotographerCard {...base} onPress={onPress} verified availabilityLabel="Trống T7, CN" />,
    );
    expect(screen.getByText('Từ 1.500.000 ₫')).toBeTruthy();
    expect(screen.getByText('Chân dung · Hà Nội')).toBeTruthy();
    expect(screen.getByText('Đã xác minh')).toBeTruthy();
    expect(screen.getByText('Trống T7, CN')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Minh Anh Studio'));
    expect(onPress).toHaveBeenCalled();
  });

  it('save button toggles independently of the card and reports its state', async () => {
    const onPress = jest.fn();
    const onToggleSave = jest.fn();
    await render(
      <PhotographerCard {...base} onPress={onPress} onToggleSave={onToggleSave} saved />,
    );
    const btn = screen.getByLabelText('Bỏ lưu');
    expect(btn.props.accessibilityState.selected).toBe(true);
    await fireEvent.press(btn);
    expect(onToggleSave).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('omits the price when there is no open package', async () => {
    await render(<PhotographerCard {...base} fromPriceVnd={null} />);
    expect(screen.queryByText(/Từ /)).toBeNull();
  });
});

describe('CategoryTile (docs/20 §2.28)', () => {
  it('exposes selected state and press', async () => {
    const onPress = jest.fn();
    await render(<CategoryTile label="Cưới" photo={photo} selected onPress={onPress} />);
    const tile = screen.getByLabelText('Cưới');
    expect(tile.props.accessibilityState.selected).toBe(true);
    await fireEvent.press(tile);
    expect(onPress).toHaveBeenCalled();
  });
});

describe('FilterTileGroup + StatTileGroup', () => {
  it('filter tiles read "label: value" and press individually', async () => {
    const onArea = jest.fn();
    await render(
      <FilterTileGroup
        items={[
          { key: 'area', label: 'Khu vực', value: 'Hà Nội', active: true, onPress: onArea },
          { key: 'date', label: 'Ngày chụp', value: 'Ngày nào cũng được' },
          { key: 'budget', label: 'Ngân sách', value: 'Mọi mức giá' },
        ]}
      />,
    );
    await fireEvent.press(screen.getByLabelText('Khu vực: Hà Nội'));
    expect(onArea).toHaveBeenCalled();
    expect(screen.getByLabelText('Ngân sách: Mọi mức giá')).toBeTruthy();
  });

  it('formatVndShort uses integer maths and keeps small amounts exact', () => {
    expect(formatVndShort(16_400_000)).toBe('16,4 tr');
    expect(formatVndShort(16_000_000)).toBe('16 tr');
    expect(formatVndShort(16_449_999)).toBe('16,4 tr');
    expect(formatVndShort(16_450_000)).toBe('16,5 tr');
    expect(formatVndShort(950_000)).toBe('950.000 ₫');
  });

  it('stat tiles speak the full amount', async () => {
    await render(
      <StatTileGroup
        items={[
          { key: 'n', value: '5', label: 'buổi chụp' },
          { key: 'v', value: '16,4 tr', label: 'dự kiến thu', spokenValue: '16.400.000 ₫' },
          { key: 'p', value: '2', label: 'chờ xử lý' },
        ]}
      />,
    );
    expect(screen.getByLabelText('16.400.000 ₫ dự kiến thu')).toBeTruthy();
  });
});

describe('VerifiedBadge (docs/20 §2.34)', () => {
  it('is static without onPress and a button with it', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<VerifiedBadge />);
    expect(screen.queryByRole('button')).toBeNull();
    await rerender(<VerifiedBadge onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('SummaryRow + PriceBar', () => {
  it('SummaryRow action carries the row label', async () => {
    const onAction = jest.fn();
    await render(
      <SummaryRow label="Ngày chụp" value="T7 19/12 · 09:00–11:00" numeric onAction={onAction} />,
    );
    await fireEvent.press(screen.getByLabelText('Sửa Ngày chụp'));
    expect(onAction).toHaveBeenCalled();
  });

  it('PriceBar shows formatted money, one primary action and the summary line', async () => {
    const onAction = jest.fn();
    await render(
      <PriceBar
        amountVnd={450_000}
        label="Cọc giữ lịch"
        summary="T7 19/12"
        actionLabel="Giữ lịch"
        onAction={onAction}
      />,
    );
    expect(screen.getByText('450.000 ₫')).toBeTruthy();
    expect(screen.getByText('T7 19/12')).toBeTruthy();
    await fireEvent.press(screen.getByText('Giữ lịch'));
    expect(onAction).toHaveBeenCalled();
  });
});

describe('WeekStrip + AgendaFreeSlot (docs/20 §2.37)', () => {
  it('labels the week range across month boundaries', () => {
    expect(weekRangeLabel('2026-12-14')).toBe('14 – 20/12');
    expect(weekRangeLabel('2026-12-28')).toBe('28/12 – 03/01');
  });

  it('selects days, marks off days, caps dots at 3 and navigates weeks', async () => {
    const onSelect = jest.fn();
    const onNext = jest.fn();
    await render(
      <WeekStrip
        monday="2026-12-14"
        today="2026-12-16"
        selected="2026-12-15"
        onSelect={onSelect}
        onPreviousWeek={jest.fn()}
        onNextWeek={onNext}
        isDayOff={(d) => d === '2026-12-20'}
        dotsOf={(d) =>
          d === '2026-12-17' ? ['warning', 'awaitingDeposit', 'success', 'danger'] : []
        }
      />,
    );
    expect(screen.getByText('Nghỉ')).toBeTruthy();
    expect(screen.getByLabelText('T4 16/12, hôm nay').props.accessibilityState.selected).toBe(
      false,
    );
    expect(screen.getByLabelText('T3 15/12').props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByLabelText('T5 17/12, 4 lịch'));
    expect(onSelect).toHaveBeenCalledWith('2026-12-17');
    await fireEvent.press(screen.getByLabelText('Tuần sau'));
    expect(onNext).toHaveBeenCalled();
  });

  it('AgendaFreeSlot shows duration and range in Asia/Ho_Chi_Minh and creates', async () => {
    const onCreate = jest.fn();
    await render(
      <AgendaFreeSlot
        startIso="2026-12-18T06:00:00Z"
        endIso="2026-12-18T09:00:00Z"
        onCreate={onCreate}
      />,
    );
    expect(screen.getByText('Trống 3 giờ · 13:00–16:00')).toBeTruthy();
    await fireEvent.press(screen.getByText('+ Tạo lịch'));
    expect(onCreate).toHaveBeenCalled();
  });
});

describe('RatingInput (docs/20 §2.41)', () => {
  it('fills up to the chosen star and states the result in words', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(
      <RatingInput value={null} onChange={onChange} accessibilityLabel="Đánh giá" />,
    );
    expect(screen.getByText('Chọn số sao')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('4 sao'));
    expect(onChange).toHaveBeenCalledWith(4);
    await rerender(<RatingInput value={4} onChange={onChange} accessibilityLabel="Đánh giá" />);
    expect(screen.getByText('4 trên 5 sao')).toBeTruthy();
    expect(screen.getByLabelText('4 sao').props.accessibilityState.selected).toBe(true);
    expect(screen.getByLabelText('2 sao').props.accessibilityState.selected).toBe(false);
  });
});

describe('MonthCalendar (docs/20 §2.46)', () => {
  const props = { today: '2026-12-18', onSelect: jest.fn(), onMonthChange: jest.fn() };

  it('starts the week on Monday and disables days outside the booking window', async () => {
    const onSelect = jest.fn();
    await render(
      <MonthCalendar
        {...props}
        onSelect={onSelect}
        month="2026-12-10"
        minDate="2026-12-18"
        maxDate="2026-12-31"
      />,
    );
    expect(screen.getByText('Tháng 12, 2026')).toBeTruthy();
    expect(screen.getByLabelText('T3 01/12').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByLabelText('T6 18/12, hôm nay'));
    expect(onSelect).toHaveBeenCalledWith('2026-12-18');
    await fireEvent.press(screen.getByLabelText('T3 01/12'));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('navigates months, blocking directions outside the window', async () => {
    const onMonthChange = jest.fn();
    await render(
      <MonthCalendar
        {...props}
        onMonthChange={onMonthChange}
        month="2026-12-10"
        minDate="2026-12-18"
      />,
    );
    expect(screen.getByLabelText('Tháng trước').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByLabelText('Tháng sau'));
    expect(onMonthChange).toHaveBeenCalledWith('2027-01-01');
  });

  it('handles a short month (Feb) and year rollover backwards', async () => {
    const onMonthChange = jest.fn();
    await render(<MonthCalendar {...props} onMonthChange={onMonthChange} month="2027-01-05" />);
    await fireEvent.press(screen.getByLabelText('Tháng trước'));
    expect(onMonthChange).toHaveBeenCalledWith('2026-12-01');
    onMonthChange.mockClear();
    await render(<MonthCalendar {...props} onMonthChange={onMonthChange} month="2027-02-05" />);
    expect(screen.getAllByLabelText('Tháng sau').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('T7 27/02')).toBeTruthy();
    expect(screen.queryByLabelText('CN 29/02')).toBeNull();
  });
});
