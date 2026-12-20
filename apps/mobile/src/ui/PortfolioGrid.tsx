import { useMemo, useState, type ReactNode } from 'react';
import {
  Image,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { photoStrings } from './photo-strings';
import type { PhotoSource } from './CoverHero';
import { PhotoButton } from './PhotoButton';
import { color, radius, spacing, text } from './tokens';

export type PortfolioPhoto = { id: string; source: PhotoSource; accessibilityLabel?: string };
type Props = {
  photos: PortfolioPhoto[];
  maxVisible?: number;
  onViewAll?: () => void;
  accessibilityLabel?: string;
  /** Nút phụ trong khung xem ảnh (vd. "Báo cáo ảnh"); `close` đóng khung xem. */
  viewerAction?: (photo: PortfolioPhoto, close: () => void) => ReactNode;
};

export function PortfolioGrid({
  photos,
  maxVisible = 9,
  onViewAll,
  accessibilityLabel = photoStrings.portfolio,
  viewerAction,
}: Props) {
  const [index, setIndex] = useState<number | null>(null);
  const { width } = useWindowDimensions();
  const tile = Math.max(0, (width - spacing[6] * 2 - 12) / 3);
  const shown = photos.slice(0, maxVisible);
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderRelease: (_e, g) => {
          if (g.dx < -50) setIndex((i) => (i === null ? null : Math.min(photos.length - 1, i + 1)));
          if (g.dx > 50) setIndex((i) => (i === null ? null : Math.max(0, i - 1)));
        },
      }),
    [photos.length],
  );
  const current = index === null ? undefined : photos[index];
  return (
    <View accessibilityLabel={accessibilityLabel}>
      <View style={styles.grid}>
        {shown.map((photo, i) => (
          <Pressable
            key={photo.id}
            accessibilityRole="button"
            accessibilityLabel={photo.accessibilityLabel ?? photoStrings.photoNumber(i)}
            onPress={() => setIndex(i)}
            style={[
              styles.tile,
              { width: tile, height: tile, backgroundColor: color.photoPlaceholder },
            ]}
          >
            {photo.source.uri ? (
              <Image
                source={{ uri: photo.source.uri }}
                resizeMode="cover"
                style={StyleSheet.absoluteFill}
              />
            ) : null}
          </Pressable>
        ))}
      </View>
      {photos.length > maxVisible && onViewAll ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={photoStrings.viewAll(photos.length)}
          onPress={onViewAll}
          style={styles.viewAll}
        >
          <Text style={[text.chip, { color: color.accent }]}>
            {photoStrings.viewAll(photos.length)}
          </Text>
        </Pressable>
      ) : null}
      <Modal
        visible={current !== undefined}
        transparent
        animationType="fade"
        onRequestClose={() => setIndex(null)}
      >
        <View style={styles.viewer} {...swipe.panHandlers} accessibilityViewIsModal>
          {current ? (
            <Image
              source={{ uri: current.source.uri }}
              resizeMode="contain"
              style={styles.fullImage}
              accessibilityLabel={
                current.accessibilityLabel ?? photoStrings.photoNumber(index ?? 0)
              }
            />
          ) : null}
          <View style={styles.close}>
            <PhotoButton
              action="close"
              accessibilityLabel={photoStrings.close}
              onPress={() => setIndex(null)}
            />
          </View>
          <View
            accessible
            accessibilityLabel={photoStrings.viewerCount(index ?? 0, photos.length)}
            style={styles.counter}
          >
            <Text maxFontSizeMultiplier={1.5} style={[text.secondary, styles.counterText]}>
              {photoStrings.viewerCount(index ?? 0, photos.length)}
            </Text>
          </View>
          {current && viewerAction ? (
            <View style={styles.action}>{viewerAction(current, () => setIndex(null))}</View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: { borderRadius: radius.inner, overflow: 'hidden' },
  viewAll: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  viewer: { flex: 1, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' },
  fullImage: { width: '100%', height: '100%' },
  close: { position: 'absolute', top: 48, left: 16 },
  action: { position: 'absolute', top: 48, right: 16 },
  counter: {
    position: 'absolute',
    bottom: 36,
    minWidth: 64,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  counterText: { color: color.white, textAlign: 'center' },
});
