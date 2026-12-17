import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Theo dõi "Giảm chuyển động": true → bỏ slide/scale/fade dài, chỉ đổi trạng thái tức thì (docs/20 §1.7). */
export function useReduceMotion(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => {
        if (alive) setEnabled(v);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setEnabled);
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return enabled;
}
