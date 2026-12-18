'use client';
import { useState, type FormEvent } from 'react';
import { opsFetch } from '../../ops/client-fetch';
import { opsStrings as s } from '../../strings/ops';
import { inputClass, primaryButton } from './AuthCard';

export function LoginForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const r = await opsFetch<{ next: string }>('/api/ops/auth/login', {
      method: 'POST',
      body: {
        email: String(form.get('email') ?? ''),
        password: String(form.get('password') ?? ''),
      },
    });
    setBusy(false);
    if (r.ok) window.location.assign(r.data.next);
    else
      setError(
        r.code === 'INVALID_CREDENTIALS' ? s.login.invalid : (s.common.errors['generic'] ?? ''),
      );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-bold text-neutral-800">
        {s.login.email}
        <input
          name="email"
          type="email"
          required
          autoComplete="username"
          maxLength={254}
          className={inputClass}
        />
      </label>
      <label className="block text-sm font-bold text-neutral-800">
        {s.login.password}
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          maxLength={200}
          className={inputClass}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm font-bold text-danger-fg">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={primaryButton}>
        {s.login.submit}
      </button>
    </form>
  );
}
