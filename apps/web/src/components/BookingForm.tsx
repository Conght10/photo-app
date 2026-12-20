'use client';

// UI: W3 — thông tin khách + giữ lịch. Gửi POST /api/public/bookings (zod → Turnstile → rate limit ở server).
import { formatVnd, normalizePhone } from '@shotbook/shared';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { bookingErrorText, bookingStrings as s } from '../strings/booking';
import { BottomBar, type BookingFlowProps } from './BookingFlow';
import { Turnstile } from './Turnstile';

type Errors = Partial<Record<'name' | 'phone' | 'privacy' | 'form', string>>;

export function BookingForm({
  slug,
  packageId,
  startsAt,
  pkg,
  when,
  turnstile,
  onBack,
  onSlotTaken,
}: {
  slug: string;
  packageId: string;
  startsAt: string;
  pkg: BookingFlowProps['pkg'];
  when: string;
  turnstile: BookingFlowProps['turnstile'];
  onBack: () => void;
  onSlotTaken: () => void;
}) {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [sending, setSending] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    const data = new FormData(e.currentTarget);
    const field = (k: string) => String(data.get(k) ?? '').trim();
    const next: Errors = {};
    if (!field('name')) next.name = s.nameRequired;
    if (!normalizePhone(field('phone'))) next.phone = s.phoneInvalid;
    if (data.get('privacy') !== 'on') next.privacy = s.privacyRequired;
    if (Object.keys(next).length === 0 && !captcha) next.form = s.captchaWaiting;
    setErrors(next);
    if (Object.keys(next).length > 0) {
      const first = Object.keys(next)[0];
      if (first && first !== 'form') document.getElementById(`f-${first}`)?.focus();
      return;
    }

    setSending(true);
    try {
      const res = await fetch('/api/public/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Không gửi giá/cọc: server tính lại từ gói (BR-01).
        body: JSON.stringify({
          slug,
          packageId,
          startsAt,
          client: { name: field('name'), phone: field('phone'), zalo: field('zalo') },
          location: field('location'),
          note: field('note'),
          privacyAck: true,
          turnstileToken: captcha,
        }),
      });
      const json: unknown = await res.json().catch(() => null);
      if (res.status === 201 && isCreated(json)) {
        router.push(`/b/${json.publicToken}`);
        return;
      }
      const code = errorCode(json);
      if (code === 'SLOT_TAKEN') {
        onSlotTaken();
        return;
      }
      setErrors({ form: bookingErrorText(code) });
    } catch {
      setErrors({ form: bookingErrorText(null) });
    } finally {
      setSending(false);
    }
    // Token Turnstile chỉ dùng được một lần.
    setResetKey((k) => k + 1);
  };

  return (
    <>
      <main className="backdrop-customer min-h-screen">
        <div className="mx-auto max-w-xl px-6 pb-36 pt-2">
          <button
            type="button"
            onClick={onBack}
            className="-ml-2 inline-flex min-h-touch items-center px-2 font-bold text-accent"
          >
            ‹ {s.changeTime}
          </button>
          <h1 className="mt-1 font-display text-titleLong leading-9">{s.customerInfo}</h1>

          <section className="card-soft mt-4 p-4">
            <p className="font-bold">{pkg.name}</p>
            <p className="text-sm font-medium tabular-nums text-neutral-600">{when}</p>
            <dl className="mt-3 space-y-1 border-t border-divider pt-3 tabular-nums">
              <div className="flex justify-between text-neutral-800">
                <dt>{s.total}</dt>
                <dd>{formatVnd(pkg.priceVnd)}</dd>
              </div>
              <div className="flex justify-between font-display">
                <dt>{s.deposit}</dt>
                <dd>{formatVnd(pkg.depositVnd)}</dd>
              </div>
            </dl>
          </section>

          <form
            id="booking-form"
            noValidate
            onSubmit={(e) => void submit(e)}
            className="mt-6 space-y-4"
          >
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
                className="w-full rounded-inner border border-neutral-400 bg-white p-3"
              />
            </Field>
            <p className="text-sm font-medium text-neutral-600">{s.sensitive}</p>

            <label className="flex min-h-touch items-start gap-3">
              <input
                id="f-privacy"
                name="privacy"
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0 accent-ink"
                aria-invalid={Boolean(errors.privacy)}
                aria-describedby={errors.privacy ? 'e-privacy' : undefined}
              />
              <span>
                {s.privacy}{' '}
                <a
                  href="/chinh-sach-rieng-tu"
                  target="_blank"
                  rel="noopener"
                  className="font-semibold text-accent underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {s.privacyLink}
                </a>
              </span>
            </label>
            {errors.privacy ? (
              <p id="e-privacy" className="text-sm text-danger-fg">
                {errors.privacy}
              </p>
            ) : null}
            <Turnstile
              siteKey={turnstile.siteKey}
              nonce={turnstile.nonce}
              resetKey={resetKey}
              label={s.captcha}
              onToken={setCaptcha}
              onError={() => setErrors((e) => ({ ...e, form: s.captchaFailed }))}
            />
            {errors.form ? (
              <p role="alert" className="text-sm text-danger-fg">
                {errors.form}
              </p>
            ) : null}
            <p className="text-sm font-medium text-neutral-600">{pkg.requiresApproval ? s.requiresApproval : s.nextStep}</p>
          </form>
        </div>
      </main>

      <BottomBar>
        <p className="text-sm leading-tight">
          <span className="block text-xs font-medium text-neutral-600">{s.depositBar}</span>
          <span className="font-display tabular-nums text-neutral-900">
            {formatVnd(pkg.depositVnd)}
          </span>
        </p>
        <button
          type="submit"
          form="booking-form"
          disabled={sending}
          aria-busy={sending}
          className="inline-flex h-14 shrink-0 items-center rounded-pill bg-ink px-7 font-bold text-white active:bg-inkPressed disabled:opacity-60"
        >
          {sending ? s.sending : pkg.requiresApproval ? s.request : s.submit}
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
      <label htmlFor={`f-${id}`} className="mb-1 block font-semibold">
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
  return `min-h-touch w-full rounded-inner border bg-white px-3 ${error ? 'border-danger' : 'border-neutral-400'}`;
}

function isCreated(json: unknown): json is { publicToken: string } {
  return (
    typeof json === 'object' &&
    json !== null &&
    typeof (json as { publicToken?: unknown }).publicToken === 'string'
  );
}

function errorCode(json: unknown): string | null {
  if (typeof json !== 'object' || json === null) return null;
  const error = (json as { error?: { code?: unknown } }).error;
  return typeof error?.code === 'string' ? error.code : null;
}
