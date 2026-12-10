import Link from 'next/link';
import { computeDepositVnd, computeSlots, formatVnd, type LocalDate } from '@shotbook/shared';
import { mockAvailability, mockProfile } from '../../../../src/mocks';
import { bookingStrings as s } from '../../../../src/strings/booking';

function localDate(date: Date): LocalDate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date) as LocalDate;
}

function dateLabel(date: LocalDate): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
  }).format(new Date(`${date}T05:00:00+07:00`));
}

export default async function BookingPage({
  params,
}: {
  params: Promise<{ slug: string; packageId: string }>;
}) {
  const { slug, packageId } = await params;
  const item = mockProfile.packages.find((entry) => entry.id === packageId);
  if (slug !== mockProfile.slug || !item)
    return <main className="mx-auto max-w-xl p-6">{s.noSlots}</main>;

  const now = new Date();
  const fromDate = localDate(now);
  const end = new Date(now.getTime() + 13 * 86_400_000);
  const toDate = localDate(end);
  const slots = computeSlots({
    ...mockAvailability,
    durationMin: item.durationMin,
    now,
    fromDate,
    toDate,
  });
  const dates = Object.keys(slots).sort() as LocalDate[];
  const daySlots = dates.map((date) => ({ date, values: slots[date] ?? [] }));
  const depositVnd = computeDepositVnd(item.priceVnd, item.depositPercent);

  return (
    <main className="mx-auto max-w-xl space-y-5 p-4 sm:p-6">
      <Link className="inline-flex min-h-touch items-center text-link" href={`/${slug}`}>
        ‹ {s.back}
      </Link>
      <section className="rounded-card bg-white p-4 shadow-sm">
        <h1 className="text-xl font-bold">
          {item.name} · {item.durationMin / 60} {s.hour}
        </h1>
        <h2 className="mt-4 font-semibold">
          {s.month}{' '}
          {new Intl.DateTimeFormat('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
            month: 'numeric',
            year: 'numeric',
          }).format(now)}
        </h2>
        <div className="mt-3 flex snap-x gap-2 overflow-x-auto pb-2" aria-label="Ngày có thể chọn">
          {daySlots.map(({ date, values }) => (
            <a
              key={date}
              href={`#${date}`}
              aria-disabled={values.length === 0}
              className={`min-h-touch min-w-16 snap-start rounded-button border p-2 text-center ${values.length === 0 ? 'text-neutral-400' : 'border-primary text-primary'}`}
            >
              {dateLabel(date)}
            </a>
          ))}
        </div>
        <div className="space-y-4">
          {daySlots.map(({ date, values }) => (
            <section id={date} key={date} className="scroll-mt-4">
              <h3 className="font-semibold">{dateLabel(date)}</h3>
              {values.length === 0 ? (
                <p className="py-2 text-sm text-neutral-600">{s.noSlotsDay}</p>
              ) : (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {values.map((iso) => (
                    <button
                      key={iso}
                      type="button"
                      className="min-h-touch rounded-button border border-neutral-200 bg-white px-2 text-primary"
                    >
                      {new Intl.DateTimeFormat('vi-VN', {
                        timeZone: 'Asia/Ho_Chi_Minh',
                        hour: '2-digit',
                        minute: '2-digit',
                        hourCycle: 'h23',
                      }).format(new Date(iso))}
                    </button>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
        <p className="mt-4 text-sm text-neutral-600">{s.vietnamTime}</p>
      </section>
      <form action="#" className="space-y-4 rounded-card bg-white p-4 shadow-sm">
        <h2 className="text-xl font-bold">{s.customerInfo}</h2>
        {(
          [
            [s.fullName, 'text'],
            [s.phone, 'tel'],
            [s.zalo, 'tel'],
            [s.location, 'text'],
          ] as const
        ).map(([label, type]) => (
          <label key={label} className="block">
            <span className="mb-1 block font-medium">{label}</span>
            <input
              type={type}
              className="min-h-touch w-full rounded-button border border-neutral-200 px-3"
            />
          </label>
        ))}
        <label className="block">
          <span className="mb-1 block font-medium">{s.note}</span>
          <textarea rows={3} className="w-full rounded-button border border-neutral-200 p-3" />
        </label>
        <p className="text-sm text-neutral-600">{s.sensitive}</p>
        <div className="rounded-button border border-dashed border-neutral-400 p-4 text-center text-sm text-neutral-600">
          {s.captcha}
        </div>
        <dl className="space-y-2 border-t border-neutral-200 pt-3">
          <div className="flex justify-between">
            <dt>{s.total}</dt>
            <dd>{formatVnd(item.priceVnd)}</dd>
          </div>
          <div className="flex justify-between font-semibold">
            <dt>{s.deposit}</dt>
            <dd>{formatVnd(depositVnd)}</dd>
          </div>
        </dl>
        <label className="flex min-h-touch items-start gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5" />
          <span>
            {s.privacy} <span className="text-link underline">{s.privacyLink}</span>
          </span>
        </label>
        <button
          type="button"
          className="min-h-touch w-full rounded-button bg-primary px-4 font-semibold text-white"
        >
          {s.submit}
        </button>
        <p className="text-center text-xs text-neutral-600">{s.submitHint}</p>
      </form>
    </main>
  );
}
