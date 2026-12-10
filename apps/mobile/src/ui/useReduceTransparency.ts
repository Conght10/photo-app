import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Theo dõi cài đặt "Giảm độ trong suốt" (chỉ iOS có API; nền tảng khác coi là tắt). */
export function useReduceTransparency(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceTransparencyEnabled?.()
      .then((v) => {
        if (alive) setEnabled(v);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', setEnabled);
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return enabled;
}
