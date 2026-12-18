import { MEDIA_LIMITS } from '@shotbook/shared';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { PortfolioItem } from '@/data/portfolio-types';
import type { CatalogItem } from '@/data/public-profile-types';
import { Button } from '@/ui/Button';
import { ContentStatusChip } from '@/ui/ContentStatusChip';
import { FilterChips } from '@/ui/FilterChips';
import { Sheet } from '@/ui/Sheet';
import { Switch } from '@/ui/Switch';
import { TextField } from '@/ui/TextField';
import { Body } from '@/ui/Text';
import { color, radius, spacing } from '@/ui/tokens';
import { contentStatusOf, reasonOf } from './portfolio-model';
import { portfolioStrings as s } from './strings';

type Props = {
  item: PortfolioItem | null;
  previewUrl: string | undefined;
  isCover: boolean;
  categories: CatalogItem[];
  appeal: 'available' | 'sent' | 'none';
  busy: boolean;
  onClose: () => void;
  onChangeCategory: (categoryId: number | null) => void;
  onToggleVisible: (visible: boolean) => void;
  onSetCover: () => void;
  onDelete: () => void;
  onAppeal: (body: string) => void;
};

/** Sheet chi tiết ảnh (UC-T03 A2–A5, A8): thể loại, hiện/ẩn, đặt bìa, xoá, khiếu nại khi bị từ chối. */
export function PhotoDetailSheet({
  item,
  previewUrl,
  isCover,
  categories,
  appeal,
  busy,
  onClose,
  onChangeCategory,
  onToggleVisible,
  onSetCover,
  onDelete,
  onAppeal,
}: Props) {
  const [writing, setWriting] = useState(false);
  const [body, setBody] = useState('');
  if (!item)
    return (
      <Sheet visible={false} title={s.detailTitle} onClose={onClose}>
        {null}
      </Sheet>
    );
  const approved = item.status === 'approved';
  const canCover = approved && !item.hiddenByOwner && !item.hiddenByOperator;
  const close = () => {
    setWriting(false);
    setBody('');
    onClose();
  };
  const reason = reasonOf(item);
  return (
    <Sheet visible title={s.detailTitle} onClose={close}>
      <View style={styles.body}>
        {previewUrl ? (
          <Image source={{ uri: previewUrl }} resizeMode="cover" style={styles.preview} />
        ) : null}
        <ContentStatusChip status={contentStatusOf(item)} {...(reason ? { reason } : {})} />
        {item.kind === 'sample' ? (
          <>
            <Body muted>{s.category}</Body>
            <FilterChips
              accessibilityLabel={s.category}
              options={[
                { value: 'none', label: s.noCategory },
                ...categories.map((c) => ({ value: String(c.id), label: c.name })),
              ]}
              value={[item.categoryId === null ? 'none' : String(item.categoryId)]}
              onChange={([next]) =>
                onChangeCategory(!next || next === 'none' ? null : Number(next))
              }
            />
          </>
        ) : null}
        <Switch
          label={s.visible}
          description={approved ? s.visibleHint : s.visibleOnlyApproved}
          value={approved && !item.hiddenByOwner}
          disabled={!approved || busy}
          onValueChange={onToggleVisible}
        />
        {item.kind === 'sample' ? (
          <Button
            variant="secondary"
            label={isCover ? s.isCover : s.setCover}
            disabled={!canCover || isCover || busy}
            onPress={onSetCover}
          />
        ) : null}
        {item.kind === 'sample' && !canCover && !isCover ? (
          <Body muted>{s.coverNeedsApproved}</Body>
        ) : null}
        {appeal === 'sent' ? <Body muted>{s.appealAlready}</Body> : null}
        {appeal === 'available' && !writing ? (
          <Button variant="secondary" label={s.appeal} onPress={() => setWriting(true)} />
        ) : null}
        {appeal === 'available' && writing ? (
          <>
            <TextField
              label={s.appealBody}
              hint={s.appealHint}
              value={body}
              maxLength={MEDIA_LIMITS.appealBodyMax}
              multiline
              onChangeText={setBody}
            />
            <Button
              label={s.appealSend}
              loading={busy}
              disabled={body.trim() === ''}
              onPress={() => onAppeal(body.trim())}
            />
          </>
        ) : null}
        <Button variant="dangerText" label={s.delete} disabled={busy} onPress={onDelete} />
      </View>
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
