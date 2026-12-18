import { MEDIA_LIMITS } from '@shotbook/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { portfolioRepo, publicProfileRepo } from '@/data/media-services';
import type { MediaResult } from '@/data/media-result';
import type { PortfolioItem } from '@/data/portfolio-types';
import type { CatalogItem } from '@/data/public-profile-types';
import { Banner } from '@/ui/Banner';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { FilterChips } from '@/ui/FilterChips';
import { PhotoManageGrid, type ManagedPhoto } from '@/ui/PhotoManageGrid';
import { EmptyState, ErrorState, Skeleton } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { useToast } from '@/ui/Toast';
import { spacing } from '@/ui/tokens';
import { AddPhotoSheet, type AddPhotoChoice } from './AddPhotoSheet';
import { describeMediaError } from './error-messages';
import { PhotoDetailSheet } from './PhotoDetailSheet';
import {
  appealStateOf,
  contentStatusOf,
  matchesStatus,
  moveInOrder,
  reasonOf,
  type StatusFilter,
} from './portfolio-model';
import { pickPhotos } from './prepare-photo';
import { portfolioStrings as s } from './strings';
import { UploadFailedSheet } from './UploadFailedSheet';
import { usePortfolio } from './use-portfolio';
import { useUploadBatch } from './use-upload-batch';

const STATUS_OPTIONS = (['all', 'pending', 'rejected', 'hidden'] as const).map((value) => ({
  value,
  label: s.statusFilters[value],
}));

type Confirm = { kind: 'delete' | 'hide'; id: string } | null;

/** M12 "Ảnh mẫu" (UC-T03): lưới quản lý + thêm ảnh + sheet chi tiết. T3 + PhotoManageGrid. */
export function PortfolioScreen() {
  const toast = useToast();
  const { state, refresh } = usePortfolio();
  const batch = useUploadBatch(refresh);
  const [categories, setCategories] = useState<CatalogItem[]>([]);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [category, setCategory] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void publicProfileRepo()
      .loadCatalog()
      .then((r) => r.ok && setCategories(r.value.categories));
  }, []);

  const ready = state.status === 'ready' ? state : null;
  const localIds = useMemo(
    () => new Set(batch.entries.flatMap((e) => (e.job?.mediaId ? [e.job.mediaId] : []))),
    [batch.entries],
  );
  const samples = useMemo(
    () =>
      (ready?.snapshot.items ?? [])
        .filter((m) => m.kind === 'sample' && !localIds.has(m.id))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt)),
    [ready, localIds],
  );
  const visible = samples.filter(
    (m) => matchesStatus(m, status) && (category === 'all' || String(m.categoryId) === category),
  );
  const cover = ready?.snapshot.coverMediaId ?? null;
  const opened = samples.find((m) => m.id === openId) ?? null;
  const failed = batch.entries.find((e) => e.key === failedKey) ?? null;

  const act = useCallback(
    async (run: () => Promise<MediaResult<unknown>>, okMessage?: string) => {
      setBusy(true);
      const r = await run();
      setBusy(false);
      if (!r.ok) {
        toast.show(describeMediaError(r));
        return false;
      }
      if (okMessage) toast.show(okMessage);
      await refresh();
      return true;
    },
    [refresh, toast],
  );

  const add = async (choice: AddPhotoChoice) => {
    setAddOpen(false);
    const assets = await pickPhotos({
      multiple: true,
      limit: MEDIA_LIMITS.maxSamples - samples.length,
    });
    void batch.start(assets, { kind: 'sample', ...choice });
  };

  const photos: ManagedPhoto[] = [
    ...visible.map((m) => ({
      id: m.id,
      source: { uri: ready?.previews[m.id] ?? '' },
      status: contentStatusOf(m),
      ...(reasonOf(m) ? { reason: reasonOf(m) as string } : {}),
      uploading: m.status === 'uploading' || m.status === 'processing',
      progress: m.status === 'processing' ? 80 : 40,
    })),
    ...batch.entries.map((e): ManagedPhoto => ({
      id: `local:${e.key}`,
      source: { uri: e.asset.uri },
      status: e.state === 'failed' ? 'resubmit' : 'pending',
      ...(e.error ? { reason: e.error } : {}),
      uploading: e.state !== 'failed',
      progress: e.progress,
    })),
  ];

  const onOpen = (id: string) => {
    if (id.startsWith('local:')) setFailedKey(id.slice(6));
    else setOpenId(id);
  };
  const onDelete = (id: string) => {
    if (id.startsWith('local:')) void batch.discard(id.slice(6));
    else setConfirm({ kind: 'delete', id });
  };
  const onMove = (id: string, dir: -1 | 1) => {
    if (id.startsWith('local:')) return;
    const order = moveInOrder(
      samples.map((m) => m.id),
      visible.map((m) => m.id),
      id,
      dir,
    );
    void act(() => portfolioRepo().reorder(order)).then((ok) => ok || toast.show(s.moveFailed));
  };
  const setCover = (id: string) => {
    if (!id.startsWith('local:')) void act(() => portfolioRepo().setCover(id));
  };
  const toggleVisible = (m: PortfolioItem, visibleNow: boolean) => {
    if (!visibleNow && m.id === cover) setConfirm({ kind: 'hide', id: m.id });
    else void act(() => portfolioRepo().setHidden(m.id, !visibleNow));
  };
  const confirmItem = samples.find((m) => m.id === confirm?.id);

  return (
    <Screen
      back
      eyebrow={s.eyebrow}
      title={s.title}
      subtitle={s.subtitle}
      onRefresh={() => {
        void refresh();
        return undefined;
      }}
    >
      {batch.disabled ? (
        <Banner tone="neutral" text={`${s.uploadDisabledTitle}. ${s.uploadDisabledBody}`} />
      ) : null}
      {state.status === 'loading' ? <Skeleton /> : null}
      {state.status === 'error' ? <ErrorState onRetry={() => void refresh()} /> : null}
      {ready ? (
        <View style={styles.stack}>
          <FilterChips
            accessibilityLabel={s.filterStatusLabel}
            options={STATUS_OPTIONS}
            value={[status]}
            onChange={([next]) => setStatus(next ?? 'all')}
          />
          {categories.length > 0 ? (
            <FilterChips
              accessibilityLabel={s.filterCategoryLabel}
              options={[
                { value: 'all', label: s.allCategories },
                ...categories.map((c) => ({ value: String(c.id), label: c.name })),
              ]}
              value={[category]}
              onChange={([next]) => setCategory(next ?? 'all')}
            />
          ) : null}
          {photos.length === 0 && status === 'all' ? <EmptyState text={s.empty} /> : null}
          <PhotoManageGrid
            photos={photos}
            maxPhotos={MEDIA_LIMITS.maxSamples}
            {...(cover ? { coverPhotoId: cover } : {})}
            onUpload={() => setAddOpen(true)}
            onDelete={onDelete}
            onSetCover={setCover}
            onMove={onMove}
            onOpen={onOpen}
          />
        </View>
      ) : null}
      <AddPhotoSheet
        visible={addOpen}
        categories={categories}
        onClose={() => setAddOpen(false)}
        onPick={(c) => void add(c)}
      />
      <PhotoDetailSheet
        item={opened}
        previewUrl={opened ? ready?.previews[opened.id] : undefined}
        isCover={opened?.id === cover}
        categories={categories}
        appeal={opened && ready ? appealStateOf(opened, ready.notices, new Date()) : 'none'}
        busy={busy}
        onClose={() => setOpenId(null)}
        onChangeCategory={(categoryId) =>
          opened &&
          void act(
            () =>
              portfolioRepo().update(opened.id, {
                caption: opened.caption,
                altText: opened.altText,
                categoryId,
              }),
            s.saved,
          )
        }
        onToggleVisible={(v) => opened && toggleVisible(opened, v)}
        onSetCover={() => opened && void act(() => portfolioRepo().setCover(opened.id))}
        onDelete={() => {
          if (opened) setConfirm({ kind: 'delete', id: opened.id });
          setOpenId(null);
        }}
        onAppeal={(body) =>
          opened &&
          void act(() => portfolioRepo().appeal(opened.id, body), s.appealSent).then(
            (ok) => ok && setOpenId(null),
          )
        }
      />
      <UploadFailedSheet
        entry={failed}
        onClose={() => setFailedKey(null)}
        onRetry={() => {
          if (failed) void batch.retry(failed.key);
          setFailedKey(null);
        }}
        onDiscard={() => {
          if (failed) void batch.discard(failed.key);
          setFailedKey(null);
        }}
      />
      <ConfirmDialog
        visible={confirm !== null}
        title={confirm?.kind === 'hide' ? s.hideCoverTitle : s.deleteTitle}
        body={
          confirm?.kind === 'hide'
            ? s.hideCoverBody
            : confirmItem?.id === cover
              ? s.deleteCoverBody
              : s.deleteBody
        }
        confirmLabel={confirm?.kind === 'hide' ? s.hideYes : s.deleteYes}
        cancelLabel={s.deleteKeep}
        tone="danger"
        loading={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const c = confirm;
          if (!c) return;
          void act(() =>
            c.kind === 'hide'
              ? portfolioRepo().setHidden(c.id, true)
              : portfolioRepo().remove(c.id),
          ).then(() => setConfirm(null));
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing[3] } });
