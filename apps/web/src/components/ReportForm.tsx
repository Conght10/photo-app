'use client';

// UI: W5 — báo cáo trang thợ (BF-15). POST /api/public/reports (zod → Turnstile → rate limit ở server).
import { useState, type FormEvent } from 'react';
import { REPORT_REASON_OPTIONS, reportErrorText, reportStrings as s } from '../strings/report';
import { Turnstile } from './Turnstile';

const field = 'w-full rounded-inner border border-neutral-400 bg-white px-3';
const focus =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

export function ReportForm({
  slug,
  turnstile,
}: {
  slug: string;
  turnstile: { siteKey: string; nonce: string };
}) {
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  if (done)
    return (
      <p role="status" className="card-soft p-4 font-medium text-neutral-900">
        {s.success}
      </p>
    );

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    const data = new FormData(e.currentTarget);
    const reason = String(data.get('reason') ?? '');
    setFormError(null);
    if (!reason) {
      setReasonError(s.reasonRequired);
      document.getElementById('f-reason')?.focus();
      return;
    }
    setReasonError(null);
    if (!captcha) {
      setFormError(s.captchaWaiting);
      return;
    }
    setSending(true);
    try {
      const res = await fetch('/api/public/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          reason,
          detail: String(data.get('detail') ?? ''),
          contact: String(data.get('contact') ?? ''),
          turnstileToken: captcha,
        }),
      });
      if (res.status === 201) {
        setDone(true);
        return;
      }
      const json: unknown = await res.json().catch(() => null);
      const code = (json as { error?: { code?: unknown } } | null)?.error?.code;
      setFormError(reportErrorText(typeof code === 'string' ? code : null));
    } catch {
      setFormError(reportErrorText(null));
    } finally {
      setSending(false);
      // Token Turnstile chỉ dùng một lần.
      setResetKey((k) => k + 1);
    }
  };

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
      <fieldset aria-describedby={reasonError ? 'e-reason' : undefined}>
        <legend className="mb-1 font-semibold">
          {s.reasonLabel}
          <span className="text-danger-fg" aria-label={s.required}>
            {' '}
            *
          </span>
        </legend>
        <div className="space-y-1">
          {REPORT_REASON_OPTIONS.map((value, i) => (
            <label key={value} className="flex min-h-touch items-center gap-3">
              <input
                id={i === 0 ? 'f-reason' : undefined}
                type="radio"
                name="reason"
                value={value}
                className={`h-5 w-5 shrink-0 accent-ink ${focus}`}
              />
              <span>{s.reasons[value]}</span>
            </label>
          ))}
        </div>
        {reasonError ? (
          <p id="e-reason" className="mt-1 text-sm text-danger-fg">
            {reasonError}
          </p>
        ) : null}
      </fieldset>

      <div>
        <label htmlFor="f-detail" className="mb-1 block font-semibold">
          {s.detailLabel}
        </label>
        <textarea
          id="f-detail"
          name="detail"
          rows={4}
          maxLength={1000}
          aria-describedby="h-detail"
          className={`${field} p-3 ${focus}`}
        />
        <p id="h-detail" className="mt-1 text-sm font-medium text-neutral-600">
          {s.detailHint}
        </p>
      </div>

      <div>
        <label htmlFor="f-contact" className="mb-1 block font-semibold">
          {s.contactLabel}
        </label>
        <input
          id="f-contact"
          name="contact"
          maxLength={100}
          autoComplete="off"
          aria-describedby="h-contact"
          className={`min-h-touch ${field} ${focus}`}
        />
        <p id="h-contact" className="mt-1 text-sm font-medium text-neutral-600">
          {s.contactHint}
        </p>
      </div>

      <Turnstile
        siteKey={turnstile.siteKey}
        nonce={turnstile.nonce}
        resetKey={resetKey}
        label={s.captcha}
        onToken={setCaptcha}
        onError={() => setFormError(s.captchaFailed)}
      />
      {formError ? (
        <p role="alert" className="text-sm text-danger-fg">
          {formError}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={sending}
        aria-busy={sending}
        className={`inline-flex h-14 items-center rounded-pill bg-ink px-7 font-bold text-white active:bg-inkPressed disabled:opacity-60 ${focus}`}
      >
        {sending ? s.sending : s.submit}
      </button>
    </form>
  );
}
