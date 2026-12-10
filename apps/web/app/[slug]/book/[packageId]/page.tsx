import { notFound } from 'next/navigation';
import { addDays, computeDepositVnd, computeSlots, type LocalDate } from '@shotbook/shared';
import { BookingFlow } from '../../../../src/components/BookingFlow';
import { localDateOf } from '../../../../src/lib/booking-time';
import { mockAvailability, mockProfile } from '../../../../src/mocks';

const DAYS_SHOWN = 14;

// UI: W2–W3. Giờ trống tính ở server (sau này qua RPC public_get_slots); giá/cọc server tính lại khi tạo (BR-01).
export default async function BookingPage({
  params,
}: {
  params: Promise<{ slug: string; packageId: string }>;
}) {
  const { slug, packageId } = await params;
  const item = mockProfile.packages.find((entry) => entry.id === packageId);
  if (slug !== mockProfile.slug || !item) notFound();

  const now = new Date();
  const fromDate = localDateOf(now);
  const slots = computeSlots({
    ...mockAvailability,
    durationMin: item.durationMin,
    now,
    fromDate,
    toDate: addDays(fromDate, DAYS_SHOWN - 1),
  });
  const days = (Object.keys(slots).sort() as LocalDate[]).map((date) => ({
    date,
    slots: slots[date] ?? [],
  }));

  return (
    <BookingFlow
      slug={slug}
      pkg={{
        name: item.name,
        durationMin: item.durationMin,
        priceVnd: item.priceVnd,
        depositVnd: computeDepositVnd(item.priceVnd, item.depositPercent),
      }}
      days={days}
    />
  );
}
