import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { mockPortfolio } from '@/data/media-services';
import { PortfolioScreen } from './PortfolioScreen';
import { portfolioStrings as s } from './strings';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('./prepare-photo', () => ({
  pickPhotos: jest.fn(),
  preparePhoto: jest.fn(),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const prep = require('./prepare-photo') as { pickPhotos: jest.Mock; preparePhoto: jest.Mock };

const prepared = (sha: string) => ({
  uri: 'file:///x.jpg',
  mime: 'image/jpeg',
  width: 2560,
  height: 1707,
  byteLength: 500_000,
  sha256: sha,
  data: new ArrayBuffer(4),
});

beforeEach(() => {
  mockPortfolio.reset();
  prep.pickPhotos.mockReset().mockResolvedValue([]);
  prep.preparePhoto.mockReset();
});

const chip = (label: string) => new RegExp('^Trạng thái nội dung: ' + label);
const settle = () => act(async () => {});

describe('M12 PortfolioScreen', () => {
  it('shows pending photo with "Đang chờ duyệt" and approved with "Đã duyệt" (BR-39)', async () => {
    await render(<PortfolioScreen />);
    await settle();
    expect(screen.getAllByLabelText(chip('Đang chờ duyệt'))).toHaveLength(1);
    expect(screen.getAllByLabelText(chip('Đã duyệt'))).toHaveLength(1);
  });

  it('server flag off: calm message, batch stops, no photo added', async () => {
    mockPortfolio.setUploadEnabled(false);
    prep.pickPhotos.mockResolvedValue([
      { uri: 'file:///1.jpg', width: 4000, height: 3000 },
      { uri: 'file:///2.jpg', width: 4000, height: 3000 },
    ]);
    prep.preparePhoto.mockResolvedValue(prepared('1'.repeat(64)));
    await render(<PortfolioScreen />);
    await settle();
    const before = mockPortfolio.snapshot().items.length;
    await fireEvent.press(screen.getByLabelText('Thêm ảnh'));
    await fireEvent.press(screen.getByText(s.pick));
    await settle();
    await settle();
    expect(screen.getByText(new RegExp(s.uploadDisabledTitle))).toBeTruthy();
    expect(prep.preparePhoto).toHaveBeenCalledTimes(1); // second photo skipped once the flag is known off
    expect(mockPortfolio.snapshot().items).toHaveLength(before);
  });

  it('uploads a photo end to end and shows it as pending review', async () => {
    prep.pickPhotos.mockResolvedValue([{ uri: 'file:///1.jpg', width: 4000, height: 3000 }]);
    prep.preparePhoto.mockResolvedValue(prepared('2'.repeat(64)));
    await render(<PortfolioScreen />);
    await settle();
    await fireEvent.press(screen.getByLabelText('Thêm ảnh'));
    await fireEvent.press(screen.getByText(s.pick));
    await settle();
    await settle();
    expect(
      mockPortfolio.snapshot().items.filter((i) => i.status === 'pending_review'),
    ).toHaveLength(2);
    expect(screen.getAllByLabelText(chip('Đang chờ duyệt'))).toHaveLength(2);
  });

  it('people photo cannot be picked until the consent box is ticked (BR-61)', async () => {
    await render(<PortfolioScreen />);
    await settle();
    await fireEvent.press(screen.getByLabelText('Thêm ảnh'));
    await fireEvent.press(screen.getByLabelText(s.hasPeople));
    const pick = screen.getByText(s.pick);
    await fireEvent.press(pick);
    expect(prep.pickPhotos).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText(s.consent));
    await fireEvent.press(screen.getByText(s.pick));
    await settle();
    expect(prep.pickPhotos).toHaveBeenCalled();
  });

  it('rejected photo shows the standard reason and can be appealed once (BR-59)', async () => {
    mockPortfolio.decide('m-2', 'rejected', 'P05');
    await render(<PortfolioScreen />);
    await settle();
    expect(screen.getAllByLabelText(chip('Bị từ chối'))).toHaveLength(1);
    expect(screen.getByText(s.rejectReason('P05'))).toBeTruthy();
    // chip bộ lọc "Bị từ chối" cũng có chữ này; mở ảnh bằng nhãn truy cập của ô
    await fireEvent.press(screen.getAllByLabelText('Ảnh 2').slice(0, 1)[0] as never);
    await fireEvent.press(screen.getByText(s.appeal));
    await fireEvent.changeText(screen.getByLabelText(s.appealBody), 'Ảnh do tôi chụp');
    await fireEvent.press(screen.getByText(s.appealSend));
    await settle();
    expect((await mockPortfolio.repo.listNotices()).ok).toBe(true);
    expect(await mockPortfolio.repo.appeal('m-2', 'lần hai')).toMatchObject({
      ok: false,
      error: 'ALREADY_EXISTS',
    });
  });

  it('cover button on a pending photo is refused (BR-39)', async () => {
    await render(<PortfolioScreen />);
    await settle();
    await fireEvent.press(screen.getAllByLabelText('Đặt làm ảnh bìa').slice(1, 2)[0] as never);
    await settle();
    expect(mockPortfolio.snapshot().coverMediaId).toBeNull();
  });

  it('delete asks for confirmation and warns when the photo is the cover', async () => {
    await mockPortfolio.repo.setCover('m-1');
    await render(<PortfolioScreen />);
    await settle();
    await fireEvent.press(screen.getAllByLabelText('Xoá ảnh').slice(0, 1)[0] as never);
    expect(screen.getByText(s.deleteCoverBody)).toBeTruthy();
    await fireEvent.press(screen.getByText(s.deleteYes));
    await settle();
    expect(mockPortfolio.snapshot().coverMediaId).toBeNull();
  });
});
