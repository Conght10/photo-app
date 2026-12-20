'use client';

// UI: W2 (chọn ngày & giờ) → W3 (thông tin & giữ lịch). docs/19 §5: một nút chính trên thanh kính ở đáy.
import { formatVnd, type LocalDate } from '@shotbook/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { dayParts, groupByPeriod, timeOf, timeRange } from '../lib/booking-time';
import { bookingStrings as s } from '../strings/booking';
import { BookingForm } from './BookingForm';

export type BookingFlowProps = {
  slug: string;
  packageId: string;
  pkg: { name: string; durationMin: number; priceVnd: number; depositVnd: number; requiresApproval?: boolean };
  days: { date: LocalDate; slots: string[] }[];
  turnstile: { siteKey: string; nonce: string };
};

export function BookingFlow({ slug, packageId, pkg, days, turnstile }: BookingFlowProps) {
  const firstOpen = days.find((d) => d.slots.length > 0)?.date ?? days[0]?.date ?? null;
  const [date, setDate] = useState<LocalDate | null>(firstOpen);
  const [slot, setSlot] = useState<string | null>(null);
  const [step, setStep] = useState<'time' | 'info'>('time');
  const router = useRouter();

  const day = days.find((d) => d.date === date);
  const chosenLabel = slot && date ? `${dayParts(date).short} · ${timeOf(slot)}` : null;
  const meta = s.meta(
    s.hours(pkg.durationMin / 60),
    formatVnd(pkg.priceVnd),
    formatVnd(pkg.depositVnd),
  );

  if (step === 'info' && slot && date)
    return (
      <BookingForm
        slug={slug}
        packageId={packageId}
        startsAt={slot}
        pkg={pkg}
        when={`${dayParts(date).short} · ${timeRange(slot, pkg.durationMin)}`}
        turnstile={turnstile}
        onBack={() => setStep('time')}
        onSlotTaken={() => {
          // Giờ vừa bị người khác giữ → quay lại chọn giờ với danh sách mới từ server.
          setSlot(null);
          setStep('time');
          router.refresh();
        }}
      />
    );

  const allEmpty = days.every((d) => d.slots.length === 0);
  const [y, m] = (date ?? '').split('-').map(Number);

  return (
    <>
      <main className="backdrop-customer min-h-screen">
        <div className="mx-auto max-w-xl px-6 pb-36 pt-2">
          <Link
            href={`/${slug}`}
            aria-label={s.backA11y}
            className="-ml-2 inline-flex min-h-touch items-center px-2 font-bold text-accent"
          >
            ‹ {s.back}
          </Link>
          <h1 className="mt-1 font-display text-titleLong leading-9 break-words">{pkg.name}</h1>
          <p className="mt-1 text-sm font-medium tabular-nums text-neutral-600">{meta}</p>

          {allEmpty ? (
            <p className="card-soft mt-6 p-4 text-neutral-900">{s.noSlots}</p>
          ) : (
            <>
              <div className="mt-6 flex items-baseline justify-between">
                <h2 className="text-section-label">{s.pickDay}</h2>
                {y && m ? (
                  <span className="text-sm font-medium tabular-nums text-neutral-600">
                    {s.month(m, y)}
                  </span>
                ) : null}
              </div>
              <div
                role="radiogroup"
                aria-label={s.pickDay}
                className="-mx-6 mt-2 flex snap-x scroll-px-6 gap-2 overflow-x-auto px-6 pb-2"
              >
                {days.map((d) => {
                  const parts = dayParts(d.date);
                  const selected = d.date === date;
                  const empty = d.slots.length === 0;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={s.dayA11y(parts.short, d.slots.length)}
                      disabled={empty}
                      onClick={() => {
                        setDate(d.date);
                        setSlot(null);
                      }}
                      className={`flex min-h-[68px] w-14 shrink-0 snap-start flex-col items-center justify-center rounded-day text-center ${
                        selected
                          ? 'bg-ink text-white'
                          : empty
                            ? 'bg-disabledBg text-disabledFg'
                            : 'bg-secondary text-neutral-900'
                      }`}
                    >
                      <span className="text-xs font-medium">{parts.weekday}</span>
                      <span className="text-lg font-semibold tabular-nums">{parts.day}</span>
                      {empty ? (
                        <span className="text-xs font-semibold leading-none">{s.full}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <h2 className="text-section-label mt-6">{s.pickTime}</h2>
              {day && day.slots.length > 0 ? (
                <div className="mt-2 space-y-4">
                  {groupByPeriod(day.slots).map((g) => (
                    <section key={g.period}>
                      <h3 className="mb-2 text-sm font-bold text-neutral-900">
                        {s.period[g.period]}
                      </h3>
                      <div role="radiogroup" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                        {g.slots.map((iso) => {
                          const selected = iso === slot;
                          return (
                            <button
                              key={iso}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setSlot(iso)}
                              className={`min-h-touch rounded-pill font-semibold tabular-nums ${
                                selected ? 'bg-ink text-white' : 'bg-secondary text-neutral-900'
                              }`}
                            >
                              {timeOf(iso)}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <p className="mt-2 font-medium text-neutral-600">{s.noSlotsDay}</p>
              )}
              <p className="mt-4 text-xs font-medium text-neutral-600">{s.vietnamTime}</p>
            </>
          )}
        </div>
      </main>

      <BottomBar>
        <p className="min-w-0 text-sm leading-tight" aria-live="polite">
          {chosenLabel ? (
            <>
              <span className="block text-xs font-medium text-neutral-600">{s.chosen}</span>
              <span className="font-extrabold tabular-nums text-neutral-900">{chosenLabel}</span>
            </>
          ) : (
            <span className="font-medium text-neutral-600">{s.notChosen}</span>
          )}
        </p>
        <button
          type="button"
          disabled={!chosenLabel}
          onClick={() => {
            setStep('info');
            window.scrollTo({ top: 0 });
          }}
          className="inline-flex h-14 shrink-0 items-center rounded-pill bg-ink px-7 font-bold text-white active:bg-inkPressed disabled:bg-disabledBg disabled:text-disabledFg"
        >
          {s.continue}
        </button>
      </BottomBar>
    </>
  );
}

export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
      <div className="glass mx-auto flex max-w-xl items-center justify-between gap-3 rounded-pill p-2 pl-5">
        {children}
      </div>
    </div>
  );
}
