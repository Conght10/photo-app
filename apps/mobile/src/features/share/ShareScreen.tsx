// UI: M10
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { useProfile } from '@/mocks/store';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { QrCode } from '@/ui/QrCode';
import { Screen } from '@/ui/Screen';
import { Body, Title } from '@/ui/Text';
import { commonStrings } from '@/ui/strings';
import { color, fontSize, fonts } from '@/ui/tokens';
import { shareStrings as s } from './strings';

export function ShareScreen() {
  const profile = useProfile();
  const link = `${profile.appUrl}/${profile.slug}`;
  const [copied, setCopied] = useState(false);

  return (
    <Screen
      footer={
        <Button label={s.done} variant="secondary" onPress={() => router.replace('/today')} />
      }
    >
      <Title>{s.title}</Title>
      <Body muted>{s.body}</Body>
      <Card>
        <Text selectable style={styles.link}>
          {link}
        </Text>
      </Card>
      {copied ? <Banner tone="info" text={commonStrings.copied} /> : null}
      <Button
        label={s.copy}
        onPress={() => {
          void Clipboard.setStringAsync(link).then(() => setCopied(true));
        }}
      />
      <Button
        label={s.share}
        variant="secondary"
        onPress={() => {
          void Share.share({ message: s.shareMessage(link) });
        }}
      />
      <View style={styles.qr}>
        <QrCode value={link} accessibilityLabel={s.qrA11y} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  link: { ...fonts.bold, fontSize: fontSize.lg, color: color.primary },
  qr: { alignItems: 'center', padding: 16, backgroundColor: color.white, borderRadius: 8 },
});
