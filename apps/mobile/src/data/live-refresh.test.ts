import type { AppStateStatus } from 'react-native';
import { startLiveRefresh } from './live-refresh';

function fakeAppState(initial: AppStateStatus) {
  let listener: ((s: AppStateStatus) => void) | null = null;
  const removed = jest.fn();
  return {
    appState: {
      currentState: initial,
      addEventListener: (_: 'change', l: (s: AppStateStatus) => void) => {
        listener = l;
        return { remove: removed };
      },
    },
    emit: (s: AppStateStatus) => listener?.(s),
    removed,
  };
}

describe('startLiveRefresh', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('polls while the app is active', () => {
    const refresh = jest.fn();
    const { appState } = fakeAppState('active');
    const stop = startLiveRefresh({ refresh, appState, intervalMs: 1000 });
    jest.advanceTimersByTime(3000);
    expect(refresh).toHaveBeenCalledTimes(3);
    stop();
  });

  it('stops in background and refreshes at once when back to foreground', () => {
    const refresh = jest.fn();
    const fake = fakeAppState('active');
    const stop = startLiveRefresh({ refresh, appState: fake.appState, intervalMs: 1000 });
    fake.emit('background');
    jest.advanceTimersByTime(5000);
    expect(refresh).not.toHaveBeenCalled();
    fake.emit('active');
    expect(refresh).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1000);
    expect(refresh).toHaveBeenCalledTimes(2);
    stop();
  });

  it('cleans up timer and listener', () => {
    const refresh = jest.fn();
    const fake = fakeAppState('active');
    const stop = startLiveRefresh({ refresh, appState: fake.appState, intervalMs: 1000 });
    stop();
    jest.advanceTimersByTime(5000);
    expect(refresh).not.toHaveBeenCalled();
    expect(fake.removed).toHaveBeenCalledTimes(1);
  });
});
