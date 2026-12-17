import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { color, minTouch, motion, radius, shadows, spacing, text } from './tokens';
import { useReduceMotion } from './useReduceMotion';

/** Toast tự tắt sau ~3 giây (docs/20 §2.16). */
export const TOAST_DURATION_MS = 3000;

export type ToastOptions = {
  /** Nhãn hành động ("Hoàn tác", "Gửi xác nhận qua Zalo"). Cần cả `onAction`. */
  actionLabel?: string;
  onAction?: () => void;
  /** Mặc định `TOAST_DURATION_MS`. */
  durationMs?: number;
};

type ToastApi = {
  /** Hiện một toast (thay toast đang hiện). Chỉ cho việc thường; việc tiền/không hoàn tác dùng `ConfirmDialog`. */
  show: (message: string, options?: ToastOptions) => void;
  hide: () => void;
};

const NOOP_API: ToastApi = { show: () => undefined, hide: () => undefined };
const ToastContext = createContext<ToastApi>(NOOP_API);

/** Ngoài `ToastProvider` (vd. test màn hình) trả về no-op để không vỡ. */
export function useToast(): ToastApi {
  return useContext(ToastContext);
}

type Current = { id: number; message: string; options: ToastOptions };

/**
 * Gắn một lần ở gốc app (app/_layout.tsx). `bottomOffset` = khoảng cách từ mép dưới (chưa tính vùng an toàn) tới toast:
 * mặc định chừa chỗ cho thanh đáy 56 + khe; màn có tab bar nổi vẫn thấy toast vì nó nằm trên lớp cuối cùng.
 */
export function ToastProvider({
  children,
  bottomOffset = spacing[10] + spacing[8] + spacing[4],
}: {
  children: ReactNode;
  bottomOffset?: number;
}) {
  const [current, setCurrent] = useState<Current | null>(null);
  const idRef = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insetBottom = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const reduceMotion = useReduceMotion();
  const anim = useRef(new Animated.Value(0)).current;

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const hide = useCallback(() => {
    clearTimer();
    setCurrent(null);
  }, []);

  const show = useCallback(
    (message: string, options: ToastOptions = {}) => {
      clearTimer();
      idRef.current += 1;
      setCurrent({ id: idRef.current, message, options });
      AccessibilityInfo.announceForAccessibility?.(message);
      timer.current = setTimeout(() => {
        timer.current = null;
        setCurrent(null);
      }, options.durationMs ?? TOAST_DURATION_MS);
    },
    [],
  );

  useEffect(() => clearTimer, []);

  useEffect(() => {
    if (!current) return;
    if (reduceMotion) {
      anim.setValue(1);
      return;
    }
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: motion.base,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [current, reduceMotion, anim]);

  const api = useMemo<ToastApi>(() => ({ show, hide }), [show, hide]);
  const action = current?.options;

  return (
    <ToastContext.Provider value={api}>
      {children}
      {current ? (
        <View pointerEvents="box-none" style={[styles.host, { bottom: insetBottom + bottomOffset }]}>
          <Animated.View
            key={current.id}
            accessibilityLiveRegion="polite"
            style={[
              styles.toast,
              shadows.overlay,
              {
                opacity: anim,
                transform: [
                  { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [spacing[3], 0] }) },
                ],
              },
            ]}
          >
            <Text style={styles.message}>{current.message}</Text>
            {action?.actionLabel && action.onAction ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={action.actionLabel}
                hitSlop={spacing[2]}
                onPress={() => {
                  hide();
                  action.onAction?.();
                }}
                style={styles.action}
              >
                <Text style={styles.actionText}>{action.actionLabel}</Text>
              </Pressable>
            ) : null}
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}


const styles = StyleSheet.create({
  host: { position: 'absolute', left: spacing[6], right: spacing[6], alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: minTouch,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: radius.inner,
    backgroundColor: color.toastBg,
  },
  message: { ...text.chip, flexShrink: 1, color: color.white },
  action: { minHeight: minTouch, justifyContent: 'center' },
  actionText: { ...text.chip, color: color.inkTint },
});
