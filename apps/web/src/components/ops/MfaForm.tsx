'use client';
import { useState, type FormEvent } from 'react';
import { opsFetch } from '../../ops/client-fetch';
import { opsStrings as s } from '../../strings/ops';
import { inputClass, primaryButton } from './AuthCard';

type Enrolment = { factorId: string; qrCode: string; secret: string };

/** `factorId` có = đã có TOTP đã xác minh (chỉ nhập mã). Không có = thiết lập mới (hiện QR sau khi bấm bắt đầu). */
export function MfaForm({ factorId }: { factorId: string | null }) {
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeFactor = factorId ?? enrolment?.factorId ?? null;

  async function start() {
    setBusy(true);
    setError(null);
    const r = await opsFetch<Enrolment>('/api/ops/auth/mfa/enroll', { method: 'POST', body: {} });
    setBusy(false);
    if (r.ok) setEnrolment(r.data);
    else if (r.code === 'ALREADY_ENROLLED') window.location.reload();
    else setError(s.common.errors['generic'] ?? '');
  }

  async function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!activeFactor) return;
    const code = String(new FormData(e.currentTarget).get('code') ?? '');
    setBusy(true);
    setError(null);
    const r = await opsFetch<{ next: string }>('/api/ops/auth/mfa/verify', {
      method: 'POST',
      body: { factorId: activeFactor, code },
    });
    setBusy(false);
    if (r.ok) window.location.assign(r.data.next);
    else
      setError(
        r.code === 'INVALID_CODE' || r.code === 'VALIDATION'
          ? s.mfa.invalid
          : (s.common.errors['generic'] ?? ''),
      );
  }

  if (!activeFactor)
    return (
      <div className="space-y-4">
        <p className="text-base text-neutral-600">{s.mfa.enrolBody}</p>
        {error && (
          <p role="alert" className="text-sm font-bold text-danger-fg">
            {error}
          </p>
        )}
        <button type="button" disabled={busy} onClick={start} className={primaryButton}>
          {s.mfa.enrolStart}
        </button>
      </div>
    );

  return (
    <form onSubmit={verify} className="space-y-4">
      {enrolment ? (
        <div className="space-y-2">
          {/* data: URI do Supabase Auth sinh (SVG); CSP img-src cho phép data: */}
          <img
            src={enrolment.qrCode}
            alt={s.mfa.qrAlt}
            width={200}
            height={200}
            className="mx-auto rounded-inner bg-white p-2"
          />
          <p className="text-sm text-neutral-600">{s.mfa.secretLabel}</p>
          <code className="block break-all rounded-inner bg-secondary p-3 text-sm">
            {enrolment.secret}
          </code>
        </div>
      ) : (
        <p className="text-base text-neutral-600">{s.mfa.verifyBody}</p>
      )}
      <label className="block text-sm font-bold text-neutral-800">
        {s.mfa.code}
        <input
          name="code"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoComplete="one-time-code"
          className={inputClass}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm font-bold text-danger-fg">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={primaryButton}>
        {s.mfa.submit}
      </button>
    </form>
  );
}
