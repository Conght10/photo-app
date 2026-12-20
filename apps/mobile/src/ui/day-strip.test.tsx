import { render, screen } from '@testing-library/react-native';
import type { LocalDate } from '@shotbook/shared';
import { DayStrip } from './DayStrip';

const days = ['2026-12-20', '2026-12-21', '2026-12-22'] as LocalDate[];

describe('DayStrip', () => {
  it('đánh dấu ngày được chọn', async () => {
    await render(
      <DayStrip days={days} selected={'2026-12-21' as LocalDate} onSelect={jest.fn()} a11yLabel={(l) => `Ngày ${l}`} />,
    );
    expect(screen.getAllByRole('radio', { selected: true })).toHaveLength(1);
  });

  it('selected = null: chưa chọn, không ô nào được tô', async () => {
    await render(
      <DayStrip days={days} selected={null} onSelect={jest.fn()} a11yLabel={(l) => `Ngày ${l}`} />,
    );
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.queryAllByRole('radio', { selected: true })).toHaveLength(0);
  });
});
