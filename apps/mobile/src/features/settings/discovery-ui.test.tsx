import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { mockData } from '@/data/store';
import { DiscoveryScreen } from './DiscoveryScreen';
import { SettingsScreen } from './SettingsScreen';
import { discoveryStrings as d } from './discovery-strings';
import { commonStrings } from '@/ui/strings';
import { settingsStrings } from './strings';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { router } = require('expo-router') as { router: { push: jest.Mock } };

afterEach(() => {
  mockData.reset();
  router.push.mockClear();
});

const live = {
  enabled: true,
  isListed: true,
  state: 'live' as const,
  blockedReasons: [],
  checklist: [{ code: 'PROFILE_ACTIVE', ok: true }],
};

describe('M14 Khám phá', () => {
  it('lists the full checklist: done rows are not tappable, missing rows navigate', async () => {
    mockData.replace({
      discovery: {
        enabled: true,
        isListed: false,
        state: 'paused',
        blockedReasons: ['SAMPLES_MIN'],
        checklist: [
          { code: 'PROFILE_ACTIVE', ok: true },
          { code: 'SAMPLES_MIN', ok: false },
        ],
        approvedSamples: 2,
        neededSamples: 6,
      },
    });
    await render(<DiscoveryScreen />);
    expect(await screen.findByText(d.remaining(1))).toBeTruthy();
    expect(screen.getByText(d.samples(2, 6))).toBeTruthy();
    expect(screen.getByText(d.blockers['PROFILE_ACTIVE'] ?? '')).toBeTruthy();
    await fireEvent.press(screen.getByText(d.blockers['SAMPLES_MIN'] ?? ''));
    expect(router.push).toHaveBeenCalledWith('/portfolio');
  });

  it('shows the all-done sentence when nothing blocks', async () => {
    mockData.replace({ discovery: live });
    await render(<DiscoveryScreen />);
    expect(await screen.findByText(d.allDone)).toBeTruthy();
  });

  it('toggle writes through setDiscovery (mock keeps blockers → paused)', async () => {
    mockData.replace({
      discovery: { enabled: false, isListed: false, state: 'off', blockedReasons: ['SAMPLES_MIN'] },
    });
    await render(<DiscoveryScreen />);
    await fireEvent.press(await screen.findByLabelText(d.off));
    await act(async () => {});
    expect(mockData.snapshot().discovery).toMatchObject({ enabled: true, state: 'paused' });
  });
});

describe('M9 hàng Khám phá', () => {
  it('is todo while off Khám phá and done once listed (real status, not hard-coded)', async () => {
    await render(<SettingsScreen />);
    expect(screen.getByLabelText(`${settingsStrings.discovery}, ${commonStrings.checklist.todo}`)).toBeTruthy();
    await act(async () => mockData.replace({ discovery: live }));
    expect(screen.getByLabelText(`${settingsStrings.discovery}, ${commonStrings.checklist.done}`)).toBeTruthy();
  });
});
