import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { mockData } from '@/data/store';
import { ToastProvider } from '@/ui/Toast';
import { OwnerPackagesScreen } from './OwnerPackagesScreen';
import { ownerSettingsStrings as s } from './owner-strings';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}));

afterEach(() => mockData.reset());

async function renderScreen() {
  await render(
    <ToastProvider>
      <OwnerPackagesScreen />
    </ToastProvider>,
  );
  await act(async () => {});
}

describe('OwnerPackagesScreen › list (UC-T04 A1)', () => {
  it('tags packages whose "gồm gì" is incomplete (BR-43) and not the complete ones', async () => {
    mockData.replace({
      packages: [
        {
          id: 'a',
          name: 'Gói đủ',
          priceVnd: 1_000_000,
          durationMin: 60,
          depositPercent: 30,
          includes: {
            categoryId: 1,
            photoCount: 20,
            locationCount: 1,
            deliveryDays: 3,
            extras: [],
          },
        },
        {
          id: 'b',
          name: 'Gói thiếu',
          priceVnd: 1_000_000,
          durationMin: 60,
          depositPercent: 30,
          includes: {
            categoryId: 1,
            photoCount: 20,
            locationCount: null,
            deliveryDays: 3,
            extras: [],
          },
        },
        { id: 'c', name: 'Gói cũ', priceVnd: 1_000_000, durationMin: 60, depositPercent: 30 },
      ],
    });
    await renderScreen();
    expect(screen.getAllByLabelText(s.notNoted)).toHaveLength(2);
    expect(screen.getByText('Gói đủ')).toBeTruthy();
  });
});

describe('OwnerPackagesScreen › M13 editor', () => {
  it('uses Steppers for the three counts and writes them through to the saved includes', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByText(s.addPackage));
    await fireEvent.changeText(screen.getByLabelText(s.name), 'Gói thử');
    await fireEvent.changeText(screen.getByLabelText(s.price), '1500000');

    // Chưa ghi: nút − vô hiệu, + nhảy tới giá trị khởi đầu.
    expect(screen.getAllByText(s.notNotedShort)).toHaveLength(3);
    const photos = screen.getByLabelText(`${s.photoCount}, ${s.notNotedShort}`);
    expect(photos).toBeTruthy();
    const increase = screen.getAllByLabelText(s.stepperIncrease(5))[0];
    if (!increase) throw new Error('missing stepper');
    await fireEvent.press(increase);
    expect(screen.getByLabelText(`${s.photoCount}, 30`)).toBeTruthy();
    await fireEvent.press(increase);
    expect(screen.getByLabelText(`${s.photoCount}, 35`)).toBeTruthy();
    // 0 ngày = "Trong ngày".
    const delivery = screen.getAllByLabelText(s.stepperIncrease(1))[1];
    if (!delivery) throw new Error('missing stepper');
    await fireEvent.press(delivery);
    expect(screen.getByLabelText(`${s.deliveryDays}, 3`)).toBeTruthy();

    await fireEvent.press(screen.getByText(s.save));
    await act(async () => {});
    const saved = mockData.snapshot().packages.find((p) => p.name === 'Gói thử');
    expect(saved?.includes).toMatchObject({ photoCount: 35, deliveryDays: 3, locationCount: null });
  });

  it('LivePreview shows the customer PackageCard and updates as the owner types', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByText(s.addPackage));
    expect(screen.getByText(s.previewLabel)).toBeTruthy();
    expect(screen.getAllByText(s.previewNamePlaceholder).length).toBeGreaterThan(0);
    await fireEvent.changeText(screen.getByLabelText(s.name), 'Chân dung đêm');
    await fireEvent.changeText(screen.getByLabelText(s.price), '1000000');
    expect(screen.getByText('Chân dung đêm')).toBeTruthy();
    expect(screen.getByText('1.000.000 ₫')).toBeTruthy();
    expect(screen.getByText(s.previewDeposit('300.000 ₫'))).toBeTruthy();
    // Bấm + ở ô số ảnh: thẻ khách thấy dòng "30 ảnh đã chỉnh"; "Bỏ ghi" đưa về chưa ghi.
    expect(screen.queryByText('30 ảnh đã chỉnh')).toBeNull();
    const [photosUp] = screen.getAllByLabelText(s.stepperIncrease(5));
    if (!photosUp) throw new Error('missing stepper');
    await fireEvent.press(photosUp);
    expect(screen.getByText('30 ảnh đã chỉnh')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(`${s.stepperClear}: ${s.photoCount}`));
    expect(screen.queryByText('30 ảnh đã chỉnh')).toBeNull();
  });

  it('shows the description in the preview with a counter, and saves description + active=false', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByText(s.addPackage));
    await fireEvent.changeText(screen.getByLabelText(s.name), 'Gói mô tả');
    await fireEvent.changeText(screen.getByLabelText(s.price), '1000000');
    await fireEvent.changeText(screen.getByLabelText(s.description), 'Chụp ngoại cảnh');
    expect(screen.getAllByText('Chụp ngoại cảnh')).toHaveLength(1);
    expect(screen.getByText(s.descriptionHint(15))).toBeTruthy();
    await fireEvent.press(screen.getByRole('switch', { name: s.activeLabel }));
    expect(screen.getByText(s.activeOff)).toBeTruthy();
    await fireEvent.press(screen.getByText(s.save));
    await act(async () => {});
    expect(mockData.snapshot().packages.find((p) => p.name === 'Gói mô tả')).toMatchObject({
      description: 'Chụp ngoại cảnh',
      active: false,
    });
    expect(screen.getByText(s.inactiveTag)).toBeTruthy();
  });

  it('blocks saving a description over 500 characters', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByText(s.addPackage));
    await fireEvent.changeText(screen.getByLabelText(s.name), 'Gói dài');
    await fireEvent.changeText(screen.getByLabelText(s.price), '1000000');
    await fireEvent.changeText(screen.getByLabelText(s.description), 'a'.repeat(501));
    await fireEvent.press(screen.getByText(s.save));
    expect(screen.getByText(s.formDescriptionError)).toBeTruthy();
  });
});
