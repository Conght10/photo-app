import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { color } from './tokens';

export type PhotoSource = { uri: string; blurhash?: string; width?: number; height?: number };
type Props = {
  source?: PhotoSource | null;
  height?: number;
  children?: ReactNode;
  accessibilityLabel?: string;
};

export function CoverHero({ source, height = 320, children, accessibilityLabel }: Props) {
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
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', overflow: 'hidden' },
  actions: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
  },
});
