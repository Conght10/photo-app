// UI: K6 — Đã lưu (T1). Danh sách thợ đã lưu; tim = bỏ lưu (có Hoàn tác).
import { router } from 'expo-router';
import { customerRepo } from '@/data/customer-repository';
import type { SavedPage } from '@/data/customer-social-types';
import type { QueryState } from '@/lib/query-state';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { HeartIcon } from '@/ui/icons';
import { PhotographerCard } from '@/ui/PhotographerCard';
import { QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { useToast } from '@/ui/Toast';
import { color } from '@/ui/tokens';
import { saveErrorText } from './social-errors';
import { socialStrings } from './social-strings';
import { SignedOutState } from './SignedOutState';
import { useCustomerAccess } from './use-customer-access';
import { customerScreenStrings } from './strings';
import { useCustomerQuery } from './use-customer-query';

const s = customerScreenStrings.saved;
const t = socialStrings;

export function SavedScreen() {
  const { out, me } = useCustomerAccess();
  const signedIn = !out && me !== null;
  const toast = useToast();
  const query = useCustomerQuery(() => customerRepo().listSaved(), [signedIn], {
    enabled: signedIn,
  });
  const icon = <HeartIcon size={32} color={color.neutral[600]} />;
  const state: QueryState<SavedPage> =
    query.status === 'success' ? { status: 'success', data: query.data } : { status: query.status };

  const unsave = async (slug: string) => {
    const r = await customerRepo().unsavePhotographer(slug);
    if (!r.ok) return toast.show(saveErrorText(r));
    query.reload();
    toast.show(t.save.unsaved, {
      actionLabel: t.save.undo,
      onAction: () => {
        void customerRepo()
          .savePhotographer(slug)
          .then(() => query.reload());
      },
    });
  };

  return (
    <Screen
      inTabs
      eyebrow={s.eyebrow}
      title={s.title}
      {...(signedIn ? { onRefresh: async () => query.reload() } : {})}
    >
      {signedIn ? (
        <QueryView
          state={state}
          onRetry={query.reload}
          isEmpty={(p) => p.items.length === 0}
          empty={
            <EmptyState
              icon={icon}
              text={s.empty}
              action={
                <Button label={t.saved.explore} onPress={() => router.navigate('/discover')} />
              }
            />
          }
        >
          {(page) => (
            <>
              {page.items.map((p) => (
                <PhotographerCard
                  key={p.slug}
                  name={p.displayName}
                  photo={{ uri: p.coverUrl ?? '' }}
                  categoryLabel={p.categoryName ?? t.saved.categoryFallback}
                  areaLabel={p.areaName ?? t.saved.areaFallback}
                  verified={p.verified}
                  rating={p.rating}
                  fromPriceVnd={p.fromPriceVnd}
                  saved
                  onToggleSave={() => void unsave(p.slug)}
                  onPress={() => router.push(`/p/${p.slug}`)}
                />
              ))}
            </>
          )}
        </QueryView>
      ) : (
        <SignedOutState text={s.signedOut} reason="saved" returnTo="/saved" icon={icon} />
      )}
    </Screen>
  );
}
