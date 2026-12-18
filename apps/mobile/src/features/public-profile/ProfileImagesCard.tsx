import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import type { PortfolioItem } from '@/data/portfolio-types';
import { Avatar } from '@/ui/Avatar';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { CoverHero } from '@/ui/CoverHero';
import { Sheet } from '@/ui/Sheet';
import { Body, SectionHeader, Strong } from '@/ui/Text';
import { color, radius, spacing } from '@/ui/tokens';
import { publicProfileStrings as s } from './strings';

type Props = {
  displayName: string;
  avatarUrl: string | undefined;
  avatarPending: boolean;
  coverUrl: string | undefined;
  /** Ảnh mẫu đã duyệt, đang hiện: ứng viên ảnh bìa (BR-39). */
  coverCandidates: PortfolioItem[];
  previews: Record<string, string>;
  uploadBusy: boolean;
  onPickAvatar: () => void;
  onChooseCover: (mediaId: string) => void;
  onManagePortfolio: () => void;
};

/** Thẻ "Hình ảnh" của M11: avatar (qua quy trình tải + duyệt) và ảnh bìa (chọn từ ảnh mẫu đã duyệt). */
export function ProfileImagesCard({
  displayName,
  avatarUrl,
  avatarPending,
  coverUrl,
  coverCandidates,
  previews,
  uploadBusy,
  onPickAvatar,
  onChooseCover,
  onManagePortfolio,
}: Props) {
  const [coverOpen, setCoverOpen] = useState(false);
  const noCandidates = coverCandidates.length === 0;
  return (
    <Card>
      <SectionHeader>{s.imagesTitle}</SectionHeader>
      <View style={styles.row}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.avatar} accessibilityLabel={s.avatar} />
        ) : (
          <Avatar name={displayName} size={72} />
        )}
        <View style={styles.rowText}>
          <Strong>{s.avatar}</Strong>
          {!avatarUrl ? <Body muted>{s.avatarNone}</Body> : null}
          <Button
            compact
            variant="secondary"
            label={s.avatarChange}
            loading={uploadBusy}
            onPress={onPickAvatar}
          />
        </View>
      </View>
      {avatarPending ? (
        <Banner tone="info" text={`${s.avatarPending}. ${s.avatarPendingHint}`} />
      ) : null}
      <Strong>{s.cover}</Strong>
      {coverUrl ? (
        <CoverHero source={{ uri: coverUrl }} height={160} />
      ) : (
        <Body muted>{s.coverNone}</Body>
      )}
      <Button
        variant="secondary"
        label={s.coverChoose}
        disabled={noCandidates}
        onPress={() => setCoverOpen(true)}
      />
      {noCandidates ? <Body muted>{s.coverDisabled}</Body> : null}
      <Button variant="ghost" label={s.managePortfolio} onPress={onManagePortfolio} />
      <Sheet visible={coverOpen} title={s.coverSheetTitle} onClose={() => setCoverOpen(false)}>
        <Body muted>{s.coverSheetHint}</Body>
        <View style={styles.grid}>
          {coverCandidates.map((m, i) => (
            <Pressable
              key={m.id}
              accessibilityRole="button"
              accessibilityLabel={`${s.coverChoose} ${i + 1}`}
              onPress={() => {
                setCoverOpen(false);
                onChooseCover(m.id);
              }}
              style={styles.tile}
            >
              {previews[m.id] ? (
                <Image
                  source={{ uri: previews[m.id] as string }}
                  style={styles.tileImg}
                  resizeMode="cover"
                />
              ) : null}
            </Pressable>
          ))}
        </View>
      </Sheet>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[4] },
  rowText: { flex: 1, gap: spacing[2] },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: color.photoPlaceholder },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[3] },
  tile: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: radius.inner,
    overflow: 'hidden',
    backgroundColor: color.photoPlaceholder,
  },
  tileImg: { width: '100%', height: '100%' },
});
