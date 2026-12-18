import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ReactNode } from 'react';
import type { ContentStatus } from './ContentStatusChip';
import { ContentStatusChip } from './ContentStatusChip';
import type { PhotoSource } from './CoverHero';
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, PlusIcon, StarIcon } from './icons';
import { photoStrings } from './photo-strings';
import { color, radius, spacing, text } from './tokens';

export type ManagedPhoto = {
  id: string;
  source: PhotoSource;
  status: ContentStatus;
  reason?: string;
  uploading?: boolean;
  progress?: number;
};
type Props = {
  photos: ManagedPhoto[];
  maxPhotos: number;
  coverPhotoId?: string;
  onUpload: () => void;
  onDelete: (id: string) => void;
  onSetCover: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  /** Chạm ảnh để mở sheet chi tiết (docs/20 §2.44). Không truyền → ảnh không chạm được. */
  onOpen?: (id: string) => void;
};

export function PhotoManageGrid({
  photos,
  maxPhotos,
  coverPhotoId,
  onUpload,
  onDelete,
  onSetCover,
  onMove,
  onOpen,
}: Props) {
  const { width } = useWindowDimensions();
  const tile = Math.max(0, (width - spacing[6] * 2 - 12) / 3);
  return (
    <View>
      <Text style={text.secondary}>{photoStrings.capCount(photos.length, maxPhotos)}</Text>
      <View style={styles.grid}>
        {photos.map((photo, index) => (
          <View
            key={photo.id}
            style={[styles.tile, { width: tile, backgroundColor: color.photoPlaceholder }]}
          >
            <Pressable
              accessibilityRole={onOpen ? 'button' : 'image'}
              accessibilityLabel={photoStrings.photoNumber(index)}
              disabled={!onOpen}
              onPress={() => onOpen?.(photo.id)}
              style={{ width: '100%', aspectRatio: 1 }}
            >
              {photo.source.uri ? (
                <Image
                  source={{ uri: photo.source.uri }}
                  resizeMode="cover"
                  style={{ width: '100%', height: '100%' }}
                />
              ) : null}
            </Pressable>
            {photo.uploading ? (
              <View
                accessibilityRole="progressbar"
                accessibilityLabel={photoStrings.statusPending}
                style={styles.progress}
              >
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.max(0, Math.min(100, photo.progress ?? 0))}%` },
                  ]}
                />
              </View>
            ) : null}
            <View style={styles.status}>
              <ContentStatusChip
                status={photo.status}
                {...(photo.reason ? { reason: photo.reason } : {})}
              />
            </View>
            <View style={styles.actions}>
              <Action
                label={photoStrings.moveUp}
                disabled={index === 0}
                onPress={() => onMove(photo.id, -1)}
                icon={(c) => <ChevronLeftIcon size={20} color={c} />}
              />
              <Action
                label={photoStrings.moveDown}
                disabled={index === photos.length - 1}
                onPress={() => onMove(photo.id, 1)}
                icon={(c) => <ChevronRightIcon size={20} color={c} />}
              />
              <Action
                label={photoStrings.setCover}
                selected={coverPhotoId === photo.id}
                onPress={() => onSetCover(photo.id)}
                icon={(c) => <StarIcon size={20} color={c} />}
              />
              <Action
                label={photoStrings.delete}
                onPress={() => onDelete(photo.id)}
                icon={(c) => <CloseIcon size={20} color={c} />}
                destructive
              />
            </View>
          </View>
        ))}
        {photos.length < maxPhotos ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={photoStrings.upload}
            onPress={onUpload}
            style={[styles.upload, { width: tile }]}
          >
            <PlusIcon size={24} color={color.accent} />
            <Text style={[text.caption, { color: color.accent }]}>{photoStrings.upload}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Action({
  label,
  icon,
  onPress,
  disabled = false,
  selected = false,
  destructive = false,
}: {
  label: string;
  icon: (iconColor: string) => ReactNode;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
  destructive?: boolean;
}) {
  const iconColor = destructive ? color.danger : selected ? color.accent : color.neutral[600];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.action, disabled && styles.disabled]}
    >
      {icon(iconColor)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] },
  tile: { borderRadius: radius.inner, overflow: 'hidden' },
  status: {
    paddingHorizontal: spacing[1],
    paddingVertical: spacing[1],
    backgroundColor: color.white,
  },
  actions: { flexDirection: 'row', justifyContent: 'space-around', backgroundColor: color.white },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.35 },
  upload: {
    aspectRatio: 1,
    borderWidth: 1,
    borderColor: color.dashedBorder,
    borderStyle: 'dashed',
    borderRadius: radius.inner,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing[1],
  },
  progress: { height: 8, backgroundColor: color.divider },
  progressFill: { height: '100%', backgroundColor: color.ink },
});
