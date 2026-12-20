'use client';

import { useState } from 'react';
import { formatShootMonth } from '../lib/rating';
import { fetchReviewsPage, type ReviewsPage } from '../lib/reviews-page';
import { profileStrings as s } from '../strings/profile';

type Props = { slug: string; initialItems: ReviewsPage['items']; initialCursor: number | null };

/** W1: đánh giá; trang đầu do server render, "Xem thêm" nạp trang kế qua route công khai. */
export function ReviewsSection({ slug, initialItems, initialCursor }: Props) {
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function more() {
    if (cursor === null || busy) return;
    setBusy(true);
    setFailed(false);
    const page = await fetchReviewsPage((url) => fetch(url), slug, cursor);
    if (page) {
      setItems((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } else {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <section aria-labelledby="reviews-heading" className="mt-6 space-y-3 px-3">
      <h2 id="reviews-heading" className="text-section-label">{s.reviewsHeading}</h2>
      <ul className="space-y-3">
        {items.map((review, index) => (
          <li key={`${review.authorDisplay}-${index}`} className="card-soft p-4">
            <p className="text-sm font-medium text-neutral-600">
              <span className="font-bold text-neutral-900">{review.authorDisplay}</span>
              {formatShootMonth(review.shootMonth) ? <> · {s.shootMonth(formatShootMonth(review.shootMonth) ?? '')}</> : null}
            </p>
            <p className="mt-1 font-bold tabular-nums" aria-label={s.starsLabel(review.rating)}>
              {'★'.repeat(review.rating)}
              <span aria-hidden="true" className="text-neutral-600">{'★'.repeat(5 - review.rating)}</span>
            </p>
            {review.body ? <p className="mt-2 whitespace-pre-line text-base leading-[22px]">{review.body}</p> : null}
            {review.ownerReply ? (
              <div className="mt-3 rounded-xl bg-secondary p-3">
                <p className="text-xs font-bold text-neutral-600">{s.ownerReply}</p>
                <p className="mt-1 whitespace-pre-line text-sm font-medium">{review.ownerReply}</p>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {failed ? <p role="alert" className="text-sm font-medium text-neutral-600">{s.reviewsError}</p> : null}
      {cursor !== null ? (
        <button type="button" onClick={more} disabled={busy} className="inline-flex min-h-touch items-center font-semibold text-accent underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
          {busy ? s.reviewsLoading : failed ? s.reviewsRetry : s.moreReviews}
        </button>
      ) : null}
      <p className="text-sm font-medium text-neutral-600">{s.reviewsNote}</p>
    </section>
  );
}
