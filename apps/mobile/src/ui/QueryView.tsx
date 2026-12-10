import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { QueryState } from '@/lib/use-mock-query';
import { Button } from './Button';
import { Body, Strong } from './Text';
import { commonStrings } from './strings';
import { color, radius, spacing } from './tokens';

type Props<T> = {
  state: QueryState<T>;
  onRetry: () => void;
  isEmpty?: (data: T) => boolean;
  empty?: ReactNode;
  children: (data: T) => ReactNode;
};

/** Hiển thị đủ 4 trạng thái: đang tải (skeleton) · lỗi (thử lại) · trống · có dữ liệu. */
export function QueryView<T>({ state, onRetry, isEmpty, empty, children }: Props<T>) {
  if (state.status === 'loading') return <Skeleton />;
  if (state.status === 'error') return <ErrorState onRetry={onRetry} />;
  if (isEmpty?.(state.data) && empty) return <>{empty}</>;
  return <>{children(state.data)}</>;
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <View
      accessibilityLabel={commonStrings.loading}
      accessibilityRole="progressbar"
      style={styles.skeleton}
    >
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.bar} />
      ))}
    </View>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.center}>
      <Strong>{commonStrings.errorTitle}</Strong>
      <Body muted>{commonStrings.errorBody}</Body>
      <Button label={commonStrings.retry} variant="secondary" compact onPress={onRetry} />
    </View>
  );
}

export function EmptyState({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <View style={styles.center}>
      <Body muted>{text}</Body>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: { gap: spacing[3] },
  bar: { height: 72, borderRadius: radius.card, backgroundColor: color.neutral[100] },
  center: { alignItems: 'center', gap: spacing[3], paddingVertical: spacing[8] },
});
