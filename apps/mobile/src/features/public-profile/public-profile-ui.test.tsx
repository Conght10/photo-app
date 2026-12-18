import type { PortfolioItem } from '@/data/portfolio-types';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { mockPortfolio, mockPublicProfile } from '@/data/media-services';
import { PublicProfileScreen } from './PublicProfileScreen';
import { publicProfileStrings as s } from './strings';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('@/features/portfolio/prepare-photo', () => ({
  pickPhotos: jest.fn(),
  preparePhoto: jest.fn(),
}));

beforeEach(() => {
  mockPortfolio.reset();
  mockPublicProfile.reset();
});
const settle = () => act(async () => {});

describe('M11 PublicProfileScreen', () => {
  it('renders one card per field group', async () => {
    await render(<PublicProfileScreen />);
    await settle();
    for (const t of [
      s.imagesTitle,
      s.aboutTitle,
      s.categoriesTitle,
      s.regionsTitle,
      s.stylesTitle,
    ]) {
      expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    }
    expect(screen.getByText(s.previewLabel)).toBeTruthy();
  });

  it('pending avatar says "Ảnh mới đang chờ duyệt", not approved (BR-39)', async () => {
    const snap = mockPortfolio.snapshot();
    mockPortfolio.replace({
      ...snap,
      items: [
        ...snap.items,
        {
          ...(snap.items.slice(0, 1)[0] as PortfolioItem),
          id: 'av-1',
          kind: 'avatar',
          status: 'pending_review',
        },
      ],
    });
    await render(<PublicProfileScreen />);
    await settle();
    expect(screen.getByText(new RegExp(s.avatarPending))).toBeTruthy();
  });

  it('cover choice is disabled with a hint when there is no approved sample (BR-39)', async () => {
    mockPortfolio.replace({ items: [], coverMediaId: null, avatarMediaId: null });
    await render(<PublicProfileScreen />);
    await settle();
    expect(screen.getByText(s.coverDisabled)).toBeTruthy();
    expect(screen.getByRole('button', { name: s.coverChoose })).toBeDisabled();
  });

  it('saves bio, category and region and shows the toast path without error (BR-40)', async () => {
    await render(<PublicProfileScreen />);
    await settle();
    await fireEvent.changeText(screen.getByLabelText(s.bio), 'Chụp phim ở Hà Nội');
    await fireEvent.press(screen.getByLabelText('Chân dung'));
    await fireEvent.press(screen.getByLabelText('Hà Nội'));
    await fireEvent.press(screen.getByText(s.save));
    await settle();
    expect(mockPublicProfile.snapshot()).toMatchObject({
      bio: 'Chụp phim ở Hà Nội',
      categoryIds: [1],
      regionIds: [1],
      primaryRegionId: 1,
    });
  });

  it('refuses a bio over 500 characters without calling the server', async () => {
    await render(<PublicProfileScreen />);
    await settle();
    await fireEvent.changeText(screen.getByLabelText(s.bio), 'x'.repeat(501));
    await fireEvent.press(screen.getByText(s.save));
    expect(screen.getByText(s.bioTooLong)).toBeTruthy();
    expect(mockPublicProfile.snapshot().bio).toBe('');
  });
});
