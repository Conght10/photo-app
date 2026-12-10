'use client';

// UI: W2 (chọn ngày & giờ) → W3 (thông tin & giữ lịch). docs/19 §5: một nút chính trên thanh kính ở đáy.
import { formatVnd, normalizePhone, type LocalDate } from '@shotbook/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { dayParts, groupByPeriod, timeOf, timeRange } from '../lib/booking-time';
import { bookingStrings as s } from '../strings/booking';

export type BookingFlowProps = {
  slug: string;
  pkg: { name: string; durationMin: number; priceVnd: number; depositVnd: number };
  days: { date: LocalDate; slots: string[] }[];
};

type Errors = Partial<Record<'name' | 'phone' | 'privacy', string>>;

// Chưa nối POST /api/public/bookings: bản xem trước chuyển tới trang thanh toán mẫu.
const PREVIEW_PAYMENT_PATH = '/b/awaiting000000000000000000000000';

export function BookingFlow({ slug, pkg, days }: BookingFlowProps) {
  const firstOpen = days.find((d) => d.slots.length > 0)?.date ?? days[0]?.date ?? null;
  const [date, setDate] = useState<LocalDate | null>(firstOpen);
  const [slot, setSlot] = useState<string | null>(null);
  const [step, setStep] = useState<'time' | 'info'>('time');

  const day = days.find((d) => d.date === date);
  const chosenLabel = slot && date ? `${dayParts(date).short} · ${timeOf(slot)}` : null;
  const meta = s.meta(
    s.hours(pkg.durationMin / 60),
    formatVnd(pkg.priceVnd),
    formatVnd(pkg.depositVnd),
  );

  if (step === 'info' && slot && date)
    return (
      <InfoStep
        pkg={pkg}
        when={`${dayParts(date).short} · ${timeRange(slot, pkg.durationMin)}`}
        onBack={() => setStep('time')}
      />
    );

  const allEmpty = days.every((d) => d.slots.length === 0);
  const [y, m] = (date ?? '').split('-').map(Number);

  return (
    <>
      <main className="mx-auto max-w-xl px-4 pb-36 pt-2 sm:px-6">
        <Link
          href={`/${slug}`}
          aria-label={s.backA11y}
          className="-ml-2 inline-flex min-h-touch items-center px-2 text-link"
        >
          ‹ {s.back}
        </Link>
        <h1 className="mt-1 font-display text-2xl">{pkg.name}</h1>
        <p className="text-sm tabular-nums text-neutral-600">{meta}</p>

        {allEmpty ? (
          <p className="mt-6 rounded-card bg-neutral-50 p-4 text-neutral-800">{s.noSlots}</p>
        ) : (
          <>
            <div className="mt-6 flex items-baseline justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-600">
                {s.pickDay}
              </h2>
              {y && m ? <span className="text-sm text-neutral-600">{s.month(m, y)}</span> : null}
            </div>
            <div
              role="radiogroup"
              aria-label={s.pickDay}
              className="-mx-4 mt-2 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:scroll-px-6 sm:px-6"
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
                    className={`flex min-h-[64px] w-14 shrink-0 snap-start flex-col items-center justify-center rounded-card border text-center ${
                      selected
                        ? 'border-primary bg-primary text-white'
                        : empty
                          ? 'border-neutral-100 bg-neutral-50 text-neutral-400'
                          : 'border-neutral-200 bg-white text-neutral-900'
                    }`}
                  >
                    <span className={`text-xs ${selected ? 'text-white' : ''}`}>
                      {parts.weekday}
                    </span>
                    <span className="text-lg font-semibold tabular-nums">{parts.day}</span>
                    {empty ? <span className="text-[10px] leading-none">{s.full}</span> : null}
                  </button>
                );
              })}
            </div>

            <h2 className="mt-6 text-sm font-semibold uppercase tracking-wide text-neutral-600">
              {s.pickTime}
            </h2>
            {day && day.slots.length > 0 ? (
              <div className="mt-2 space-y-4">
                {groupByPeriod(day.slots).map((g) => (
                  <section key={g.period}>
                    <h3 className="mb-2 text-sm text-neutral-800">{s.period[g.period]}</h3>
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
                            className={`min-h-touch rounded-button border font-medium tabular-nums ${
                              selected
                                ? 'border-primary bg-primary text-white'
                                : 'border-neutral-200 bg-white text-neutral-900 hover:border-neutral-400'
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
              <p className="mt-2 text-neutral-600">{s.noSlotsDay}</p>
            )}
            <p className="mt-4 text-xs text-neutral-600">{s.vietnamTime}</p>
          </>
        )}
      </main>

      <BottomBar>
        <p className="min-w-0 text-sm leading-tight" aria-live="polite">
          {chosenLabel ? (
            <>
              <span className="block text-xs text-neutral-600">{s.chosen}</span>
              <span className="font-semibold tabular-nums text-neutral-900">{chosenLabel}</span>
            </>
          ) : (
            <span className="text-neutral-600">{s.notChosen}</span>
          )}
        </p>
        <button
          type="button"
          disabled={!chosenLabel}
          onClick={() => {
            setStep('info');
            window.scrollTo({ top: 0 });
          }}
          className="inline-flex min-h-touch shrink-0 items-center rounded-[20px] bg-primary px-6 font-semibold text-white disabled:bg-neutral-200 disabled:text-neutral-600"
        >
          {s.continue}
        </button>
      </BottomBar>
    </>
  );
}

function InfoStep({
  pkg,
  when,
  onBack,
}: {
  pkg: BookingFlowProps['pkg'];
  when: string;
  onBack: () => void;
}) {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const next: Errors = {};
    if (!String(data.get('name') ?? '').trim()) next.name = s.nameRequired;
    if (!normalizePhone(String(data.get('phone') ?? ''))) next.phone = s.phoneInvalid;
    if (data.get('privacy') !== 'on') next.privacy = s.privacyRequired;
    setErrors(next);
    if (Object.keys(next).length > 0) {
      const first = Object.keys(next)[0];
      if (first) document.getElementById(`f-${first}`)?.focus();
      return;
    }
    router.push(PREVIEW_PAYMENT_PATH);
  };

  return (
    <>
      <main className="mx-auto max-w-xl px-4 pb-36 pt-2 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          className="-ml-2 inline-flex min-h-touch items-center px-2 text-link"
        >
          ‹ {s.changeTime}
        </button>
        <h1 className="mt-1 font-display text-2xl">{s.customerInfo}</h1>

        <section className="mt-4 rounded-card border border-neutral-200 p-4">
          <p className="font-semibold">{pkg.name}</p>
          <p className="text-sm tabular-nums text-neutral-600">{when}</p>
          <dl className="mt-3 space-y-1 border-t border-neutral-100 pt-3 tabular-nums">
            <div className="flex justify-between text-neutral-800">
              <dt>{s.total}</dt>
              <dd>{formatVnd(pkg.priceVnd)}</dd>
            </div>
            <div className="flex justify-between font-semibold">
              <dt>{s.deposit}</dt>
              <dd>{formatVnd(pkg.depositVnd)}</dd>
            </div>
          </dl>
        </section>

        <form id="booking-form" noValidate onSubmit={submit} className="mt-6 space-y-4">
          <Field id="name" label={s.fullName} required error={errors.name}>
            <input
              id="f-name"
              name="name"
              autoComplete="name"
              maxLength={80}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'e-name' : undefined}
              className={inputClass(errors.name)}
            />
          </Field>
          <Field id="phone" label={s.phone} required error={errors.phone}>
            <input
              id="f-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={25}
              aria-invalid={Boolean(errors.phone)}
              aria-describedby={errors.phone ? 'e-phone' : undefined}
              className={inputClass(errors.phone)}
            />
          </Field>
          <Field id="zalo" label={s.zalo}>
            <input
              id="f-zalo"
              name="zalo"
              type="tel"
              inputMode="tel"
              maxLength={50}
              className={inputClass()}
            />
          </Field>
          <Field id="location" label={s.location}>
            <input
              id="f-location"
              name="location"
              maxLength={300}
              placeholder={s.locationPlaceholder}
              className={inputClass()}
            />
          </Field>
          <Field id="note" label={s.note}>
            <textarea
              id="f-note"
              name="note"
              rows={3}
              maxLength={1000}
              className="w-full rounded-button border border-neutral-200 p-3"
            />
          </Field>
          <p className="text-sm text-neutral-600">{s.sensitive}</p>

          <label className="flex min-h-touch items-start gap-3">
            <input
              id="f-privacy"
              name="privacy"
              type="checkbox"
              className="mt-1 h-5 w-5 shrink-0 accent-primary"
              aria-invalid={Boolean(errors.privacy)}
              aria-describedby={errors.privacy ? 'e-privacy' : undefined}
            />
            <span>
              {s.privacy} {/* TODO: trỏ tới trang chính sách khi có (docs/15). */}
              <span className="text-link underline">{s.privacyLink}</span>
            </span>
          </label>
          {errors.privacy ? (
            <p id="e-privacy" className="text-sm text-danger-fg">
              {errors.privacy}
            </p>
          ) : null}
          <div className="rounded-button border border-dashed border-neutral-400 p-4 text-center text-sm text-neutral-600">
            {s.captcha}
          </div>
          <p className="text-sm text-neutral-600">{s.nextStep}</p>
          <p className="text-xs text-neutral-400">{s.preview}</p>
        </form>
      </main>

      <BottomBar>
        <p className="text-sm leading-tight">
          <span className="block text-xs text-neutral-600">{s.depositBar}</span>
          <span className="font-semibold tabular-nums text-neutral-900">
            {formatVnd(pkg.depositVnd)}
          </span>
        </p>
        <button
          type="submit"
          form="booking-form"
          className="inline-flex min-h-touch shrink-0 items-center rounded-[20px] bg-primary px-6 font-semibold text-white"
        >
          {s.submit}
        </button>
      </BottomBar>
    </>
  );
}

function Field({
  id,
  label,
  required = false,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={`f-${id}`} className="mb-1 block font-medium">
        {label}
        {required ? (
          <span className="text-danger-fg" aria-label={s.required}>
            {' '}
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p id={`e-${id}`} className="mt-1 text-sm text-danger-fg">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function inputClass(error?: string): string {
  return `min-h-touch w-full rounded-button border px-3 ${error ? 'border-danger' : 'border-neutral-200'}`;
}

function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
      <div className="glass mx-auto flex max-w-xl items-center justify-between gap-3 rounded-[28px] p-2 pl-5 shadow-lg">
        {children}
      </div>
    </div>
  );
}
