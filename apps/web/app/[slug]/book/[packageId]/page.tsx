import { addDays, epochToLocalDate } from '@shotbook/shared';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { BookingFlow } from '../../../../src/components/BookingFlow';
import { turnstileProps } from '../../../../src/lib/web-env';
import { loadProfile, loadSlots } from '../../../../src/server/queries';

export const dynamic = 'force-dynamic';

const DAYS_SHOWN = 14;

// UI: W2–W3. Giờ trống tính ở server từ public_get_busy (BR-02, BR-07); giá/cọc server tính lại khi tạo (BR-01).
export default async function BookingPage({
  params,
}: {
  params: Promise<{ slug: string; packageId: string }>;
}) {
  const { slug, packageId } = await params;
  const profile = await loadProfile(slug);
  const item = profile.packages.find((entry) => entry.id === packageId);
  if (!item) notFound();

  const today = epochToLocalDate(Date.now(), profile.timezone);
  const slots = await loadSlots(profile.slug, item.id, today, addDays(today, DAYS_SHOWN - 1));
  // Nonce của CSP (proxy.ts) cho script Turnstile.
  const nonce = (await headers()).get('x-nonce') ?? '';

  return (
    <BookingFlow
      slug={profile.slug}
      packageId={item.id}
      pkg={{
        name: item.name,
        durationMin: item.durationMin,
        priceVnd: item.priceVnd,
        depositVnd: item.depositVnd,
        requiresApproval: item.requiresApproval === true,
      }}
      days={slots.days}
      turnstile={turnstileProps(nonce)}
    />
  );
}
