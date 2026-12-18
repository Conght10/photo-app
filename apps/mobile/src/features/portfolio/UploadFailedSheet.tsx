import { Image, StyleSheet, View } from 'react-native';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Body } from '@/ui/Text';
import { color, radius, spacing } from '@/ui/tokens';
import { portfolioStrings as s } from './strings';
import type { UploadEntry } from './use-upload-batch';

/** Ảnh tải chưa xong (mất mạng, bị server từ chối): nói rõ lý do, cho tải lại hoặc bỏ (UC-T03 ngoại lệ "mạng"). */
export function UploadFailedSheet({
  entry,
  onClose,
  onRetry,
  onDiscard,
}: {
  entry: UploadEntry | null;
  onClose: () => void;
  onRetry: () => void;
  onDiscard: () => void;
}) {
  return (
    <Sheet
      visible={entry !== null && entry.state === 'failed'}
      title={s.failedReasonPrefix}
      onClose={onClose}
    >
      {entry ? (
        <View style={styles.body}>
          <Image source={{ uri: entry.asset.uri }} resizeMode="cover" style={styles.preview} />
          {entry.error ? <Body>{entry.error}</Body> : null}
          <Button label={s.retryUpload} onPress={onRetry} />
          <Button variant="dangerText" label={s.discardUpload} onPress={onDiscard} />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing[3] },
  preview: {
    width: '100%',
    aspectRatio: 1.5,
    borderRadius: radius.inner,
    backgroundColor: color.photoPlaceholder,
  },
});
