// UI: K9 — viết / sửa đánh giá (T3). Sao bắt buộc, nhận xét tuỳ chọn; chỉ khi server cho phép (context.eligible).
import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { customerRepo } from '@/data/customer-repository';
import type { ReviewContext } from '@/data/customer-social-types';
import { formatMoment } from '@/lib/datetime';
import { checkReview, REVIEW_BODY_MAX } from '@/lib/review-rules';
import type { QueryState } from '@/lib/query-state';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { QueryView } from '@/ui/QueryView';
import { RatingInput } from '@/ui/RatingInput';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';
import { useToast } from '@/ui/Toast';
import { color, text } from '@/ui/tokens';
import { ineligibleText, reviewErrorText } from './social-errors';
import { SignedOutState } from './SignedOutState';
import { socialStrings } from './social-strings';
import { useCustomerAccess } from './use-customer-access';
import { useCustomerQuery } from './use-customer-query';

const s = socialStrings.write;

export function WriteReviewScreen({ bookingId }: { bookingId: string }) {
  const { out, me } = useCustomerAccess();
  const signedIn = !out && me !== null;
  const query = useCustomerQuery(() => customerRepo().getReviewContext(bookingId), [bookingId, signedIn], {
    enabled: signedIn,
  });
  const back = () =>
    router.canGoBack() ? router.back() : router.replace(`/appointments/${bookingId}`);

  if (!signedIn) {
    return (
      <Screen back={back} eyebrow={s.eyebrow} title={s.title}>
        <SignedOutState
          text={socialStrings.write.signedOut}
          reason="review"
          returnTo={`/review/${bookingId}`}
        />
      </Screen>
    );
  }
  if (query.status === 'error' && query.error === 'NOT_FOUND') {
    return (
      <Screen back={back}>
        <EmptyState
          text={s.notFound}
          action={<Button label={s.toAppointment} onPress={() => router.replace('/appointments')} />}
        />
      </Screen>
    );
  }
  const state: QueryState<ReviewContext> =
    query.status === 'success' ? { status: 'success', data: query.data } : { status: query.status };
  return (
    <QueryView state={state} onRetry={query.reload}>
      {(ctx) => <ReviewForm ctx={ctx} onBack={back} />}
    </QueryView>
  );
}

function ReviewForm({ ctx, onBack }: { ctx: ReviewContext; onBack: () => void }) {
  const toast = useToast();
  const editing = ctx.existing !== null;
  const [rating, setRating] = useState<number | null>(ctx.existing?.rating ?? null);
  const [body, setBody] = useState(ctx.existing?.body ?? '');
  const [ratingError, setRatingError] = useState(false);
  const [bodyError, setBodyError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ex = ctx.existing;
  // Server quyết: có đánh giá → `existing.canEdit`; chưa có → `eligible` (+ `reason`).
  const blocked = ex
    ? ex.canEdit
      ? null
      : ex.status === 'hidden'
        ? s.editHidden
        : ex.ownerReplied
          ? s.editLocked
          : s.editClosed
    : ctx.eligible
      ? null
      : ineligibleText(ctx.reason);

  const submit = async () => {
    if (busy) return;
    const check = checkReview({ rating, body });
    setRatingError(!check.ok && check.errors.rating === true);
    setBodyError(!check.ok && check.errors.body === true);
    if (!check.ok) return;
    setError(null);
    setBusy(true);
    const repo = customerRepo();
    const r = ex
      ? await repo.updateReview({ reviewId: ex.id, ...check.value })
      : await repo.submitReview({ bookingId: ctx.bookingId, ...check.value });
    setBusy(false);
    if (!r.ok) return setError(reviewErrorText(r));
    toast.show(editing ? s.updated : s.sent);
    onBack();
  };

  return (
    <Screen
      back={onBack}
      eyebrow={s.eyebrow}
      title={editing ? s.titleEdit : s.title}
      subtitle={s.about(ctx.photographer.displayName, ctx.packageName)}
      {...(blocked
        ? {}
        : {
            bottomBar: (
              <BottomBar>
                <Button
                  size="lg"
                  label={editing ? s.update : s.submit}
                  loading={busy}
                  onPress={() => void submit()}
                />
              </BottomBar>
            ),
          })}
    >
      {blocked ? (
        <EmptyState
          text={blocked}
          action={<Button label={s.toAppointment} onPress={onBack} />}
        />
      ) : (
        <>
          <RatingInput value={rating} onChange={(n) => { setRating(n); setRatingError(false); }} accessibilityLabel={s.ratingLabel} />
          {ratingError ? <Banner tone="danger" text={s.ratingRequired} /> : null}
          <TextField
            label={s.bodyLabel}
            hint={s.bodyHint}
            value={body}
            onChangeText={setBody}
            multiline
            error={bodyError ? s.bodyTooLong(REVIEW_BODY_MAX) : null}
          />
          <Text style={[text.caption, { color: color.neutral[600] }]}>{s.publicNote}</Text>
          <Text style={[text.caption, { color: color.neutral[600] }]}>
            {ex ? s.editUntil(formatMoment(ex.editableUntil)) : ctx.deadline ? s.until(formatMoment(ctx.deadline)) : ''}
          </Text>
          {ex?.status === 'held' ? <Banner tone="info" text={s.held} /> : null}
          {error ? <Banner tone="danger" text={error} /> : null}
        </>
      )}
    </Screen>
  );
}
