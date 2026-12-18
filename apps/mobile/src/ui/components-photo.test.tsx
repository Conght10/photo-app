import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { CoverHero } from './CoverHero';
import { OverlaySheet } from './OverlaySheet';
import { PhotoButton } from './PhotoButton';
import { PhotoManageGrid } from './PhotoManageGrid';
import { PortfolioGrid } from './PortfolioGrid';

describe('photo components (docs/20 §§2.24–2.30, 2.44)', () => {
  it('renders cover placeholder and overlay children', async () => {
    await render(
      <>
        <CoverHero />
        <OverlaySheet>
          <Text>Bio</Text>
        </OverlaySheet>
      </>,
    );
    expect(screen.getByText('Bio')).toBeTruthy();
  });

  it('labels and invokes photo button action', async () => {
    const onPress = jest.fn();
    await render(<PhotoButton action="favorite" accessibilityLabel="Lưu ảnh" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu ảnh' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders portfolio tiles with accessible labels', async () => {
    await render(
      <PortfolioGrid photos={[{ id: 'one', source: { uri: 'https://example.test/one.jpg' } }]} />,
    );
    expect(screen.getByLabelText('Ảnh 1')).toBeTruthy();
  });

  it('exposes portfolio management controls and respects cap', async () => {
    const onUpload = jest.fn();
    const onMove = jest.fn();
    await render(
      <PhotoManageGrid
        photos={[{ id: 'one', source: { uri: '' }, status: 'pending' }]}
        maxPhotos={1}
        onUpload={onUpload}
        onMove={onMove}
        onDelete={jest.fn()}
        onSetCover={jest.fn()}
      />,
    );
    expect(screen.getByText('1/1 ảnh')).toBeTruthy();
    expect(screen.queryByLabelText('Thêm ảnh')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Đặt làm ảnh bìa'));
  });
});
