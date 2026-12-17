// UI: M10
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Share, StyleSheet, Text, View } from 'react-native';
import { useProfile } from '@/data/store';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { QrCode } from '@/ui/QrCode';
import { Screen } from '@/ui/Screen';
import { TopBarAction } from '@/ui/ScreenTopBar';
import { commonStrings } from '@/ui/strings';
import { useToast } from '@/ui/Toast';
import { color, radius, spacing, text } from '@/ui/tokens';
import { shareStrings as s } from './strings';

export function ShareScreen({ afterSetup = false }: { afterSetup?: boolean }) {
  const profile = useProfile();
  const link = `${profile.appUrl}/${profile.slug}`;
  const toast = useToast();

  return (
    <Screen
      eyebrow={afterSetup ? s.doneEyebrow : commonStrings.tabs.settings}
      title={afterSetup ? s.doneTitle : s.title}
      subtitle={s.body}
      // Sau thiết lập không có màn trước để quay lại → "Xong" ở góc phải; từ Cài đặt → nút quay lại icon.
      {...(afterSetup
        ? { topRight: <TopBarAction label={s.done} onPress={() => router.replace('/today')} /> }
        : { back: true })}
      bottomBar={
        <BottomBar>
          <Button
            size="lg"
            label={s.share}
            onPress={() => {
              void Share.share({ message: s.shareMessage(link) });
            }}
          />
        </BottomBar>
      }
    >
      {/* Mã cần quét: luôn nằm trên nền trắng đặc (ADR-019), không trong mờ */}
      <View style={styles.qr}>
        <QrCode value={link} accessibilityLabel={s.qrA11y} />
      </View>
      <Card>
        <Text selectable style={styles.link}>
          {link}
        </Text>
        <Button
          compact
          variant="secondary"
          label={s.copy}
          onPress={() => {
            void Clipboard.setStringAsync(link).then(() => toast.show(s.copied));
          }}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  link: { ...text.cardTitle, ...text.numeric, color: color.ink },
  qr: {
    alignSelf: 'center',
    alignItems: 'center',
    padding: spacing[4],
    backgroundColor: color.white,
    borderRadius: radius.card,
  },
});
