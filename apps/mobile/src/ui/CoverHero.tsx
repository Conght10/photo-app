import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { color, spacing } from './tokens';

import type { PhotoSource } from './PhotoImage';
export type { PhotoSource };
type Props = {
  source?: PhotoSource | null;
  height?: number;
  children?: ReactNode;
  accessibilityLabel?: string;
  /** Safe-area trên (K2 full-bleed, T9): đẩy nút trên ảnh xuống dưới status bar/notch. */
  topInset?: number;
};

export function CoverHero({
  source,
  height = 320,
  children,
  accessibilityLabel,
  topInset = 0,
}: Props) {
  return (
    <View style={[styles.hero, { height, backgroundColor: color.photoPlaceholder }]}>
      {source?.uri ? (
        <Image
          source={{ uri: source.uri }}
          resizeMode="cover"
          accessibilityLabel={accessibilityLabel}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {children ? (
        <View style={[styles.actions, { paddingTop: spacing[4] + topInset }]}>{children}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', overflow: 'hidden' },
  actions: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
  },
});
