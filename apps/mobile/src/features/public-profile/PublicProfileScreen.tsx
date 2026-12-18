import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { portfolioRepo, publicProfileRepo } from '@/data/media-services';
import type { ProfileCatalog, PublicProfile } from '@/data/public-profile-types';
import { describeMediaError, describeProfileLimit } from '@/features/portfolio/error-messages';
import { pickPhotos } from '@/features/portfolio/prepare-photo';
import { usePortfolio } from '@/features/portfolio/use-portfolio';
import { useUploadBatch } from '@/features/portfolio/use-upload-batch';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { LivePreview } from '@/ui/LivePreview';
import { PhotographerCard } from '@/ui/PhotographerCard';
import { ErrorState, Skeleton } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { useToast } from '@/ui/Toast';
import { portfolioStrings } from '@/features/portfolio/strings';
import {
  BIO_MAX,
  isDirty,
  toForm,
  toSave,
  validateForm,
  type ProfileForm,
  type ProfileFormErrors,
} from './profile-form';
import { ProfileChoicesCards } from './ProfileChoicesCards';
import { ProfileImagesCard } from './ProfileImagesCard';
import { publicProfileStrings as s } from './strings';

type Loaded = { profile: PublicProfile; catalog: ProfileCatalog };

/** M11 "Hồ sơ công khai" (UC-T02, T3): một thẻ cho mỗi nhóm trường; lưu qua bio + owner_update_public_profile/set_categories/set_regions. */
export function PublicProfileScreen() {
  const toast = useToast();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [base, setBase] = useState<ProfileForm | null>(null);
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const portfolio = usePortfolio();
  const batch = useUploadBatch(() => void portfolio.refresh());

  const load = useCallback(async () => {
    const repo = publicProfileRepo();
    const [p, c] = await Promise.all([repo.load(), repo.loadCatalog()]);
    if (!p.ok || !c.ok) return setFailed(true);
    setFailed(false);
    setLoaded({ profile: p.value, catalog: c.value });
    setForm((cur) => cur ?? toForm(p.value));
    setBase(toForm(p.value));
  }, []);
  useEffect(() => void load(), [load]);

  const ready = portfolio.state.status === 'ready' ? portfolio.state : null;
  const items = useMemo(() => ready?.snapshot.items ?? [], [ready]);
  const previews = ready?.previews ?? {};
  const avatar = items.find((m) => m.id === ready?.snapshot.avatarMediaId);
  const avatarPending = items.some(
    (m) => m.kind === 'avatar' && ['uploading', 'processing', 'pending_review'].includes(m.status),
  );
  const candidates = items.filter(
    (m) =>
      m.kind === 'sample' && m.status === 'approved' && !m.hiddenByOwner && !m.hiddenByOperator,
  );
  const coverId = ready?.snapshot.coverMediaId;
  const dirty = form && base ? isDirty(form, base) : false;

  const onSave = async () => {
    if (!form || !base) return;
    const e = validateForm(form, base);
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    setSaving(true);
    const r = await publicProfileRepo().save(toSave(form, base));
    setSaving(false);
    if (!r.ok) {
      toast.show(
        describeProfileLimit(r, form.categoryIds.length > 4 ? 'categories' : 'regions') ??
          describeMediaError(r),
      );
      return;
    }
    toast.show(s.saved);
    setBase(form);
    await load();
  };

  const pickAvatar = async () => {
    const assets = await pickPhotos({ multiple: false, limit: 1 });
    void batch.start(assets, {
      kind: 'avatar',
      categoryId: null,
      hasPeople: false,
      subjectsConsent: false,
    });
  };

  const chooseCover = async (mediaId: string) => {
    const r = await portfolioRepo().setCover(mediaId);
    if (!r.ok) return toast.show(describeMediaError(r));
    toast.show(s.coverSet);
    void portfolio.refresh();
  };

  const area = loaded?.catalog.regions.find((r) => r.id === form?.primaryRegionId)?.name;
  const category = loaded?.catalog.categories.find((c) => c.id === form?.categoryIds[0])?.name;
  const header = { eyebrow: s.eyebrow, title: s.title } as const;

  if (failed) {
    return (
      <Screen back {...header}>
        <ErrorState onRetry={() => void load()} />
      </Screen>
    );
  }
  if (!loaded || !form) {
    return (
      <Screen back {...header}>
        <Skeleton />
      </Screen>
    );
  }
  const set = (patch: Partial<ProfileForm>) => setForm({ ...form, ...patch });

  return (
    <Screen
      back={() => (dirty ? setLeaving(true) : router.back())}
      {...header}
      bottomBar={
        <BottomBar>
          <Button label={s.save} loading={saving} disabled={!dirty} onPress={() => void onSave()} />
        </BottomBar>
      }
    >
      {batch.disabled ? (
        <Banner
          tone="neutral"
          text={`${portfolioStrings.uploadDisabledTitle}. ${portfolioStrings.uploadDisabledBody}`}
        />
      ) : null}
      {batch.lastFailure ? <Banner tone="warning" text={batch.lastFailure} /> : null}
      <ProfileImagesCard
        displayName={loaded.profile.displayName}
        avatarUrl={avatar ? previews[avatar.id] : undefined}
        avatarPending={avatarPending}
        coverUrl={coverId ? previews[coverId] : undefined}
        coverCandidates={candidates}
        previews={previews}
        uploadBusy={batch.entries.length > 0}
        onPickAvatar={() => void pickAvatar()}
        onChooseCover={(id) => void chooseCover(id)}
        onManagePortfolio={() => router.push('/portfolio')}
      />
      <Card>
        <SectionHeader>{s.aboutTitle}</SectionHeader>
        <TextField
          label={s.bio}
          hint={s.bioCount(form.bio.length, BIO_MAX)}
          error={errors.bio ?? null}
          multiline
          value={form.bio}
          onChangeText={(bio) => set({ bio })}
        />
        <TextField
          label={s.tagline}
          hint={s.taglineHint}
          error={errors.tagline ?? null}
          value={form.tagline}
          onChangeText={(tagline) => set({ tagline })}
        />
        <TextField
          label={s.years}
          error={errors.years ?? null}
          numeric
          keyboardType="number-pad"
          value={form.years}
          onChangeText={(years) => set({ years: years.replace(/\D/g, '') })}
        />
      </Card>
      <ProfileChoicesCards
        catalog={loaded.catalog}
        form={form}
        errors={errors}
        onChange={setForm}
      />
      <LivePreview label={s.previewLabel}>
        <PhotographerCard
          name={loaded.profile.displayName}
          photo={{ uri: (coverId && previews[coverId]) || '' }}
          categoryLabel={category ?? s.previewCategory}
          areaLabel={area ?? s.previewArea}
          fromPriceVnd={null}
        />
      </LivePreview>
      <ConfirmDialog
        visible={leaving}
        title={s.leaveTitle}
        body={s.leaveBody}
        confirmLabel={s.leaveYes}
        cancelLabel={s.leaveKeep}
        tone="danger"
        onCancel={() => setLeaving(false)}
        onConfirm={() => {
          setLeaving(false);
          router.back();
        }}
      />
    </Screen>
  );
}
