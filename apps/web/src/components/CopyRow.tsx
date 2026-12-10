'use client';

import { useState } from 'react';
import { paymentStrings } from '../strings/payment';

export function CopyRow({ label, value }: { label: string; value: string }) {
  const [message, setMessage] = useState('');
  async function copyValue() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(paymentStrings.copied);
    } catch {
      setMessage(paymentStrings.copyFailed);
    }
  }
  return (
    <div className="flex min-h-touch items-center justify-between gap-3 border-b border-neutral-200 py-2">
      <div>
        <div className="text-sm text-neutral-600">{label}</div>
        <div className="break-all font-semibold">{value}</div>
        {message && (
          <div aria-live="polite" className="text-sm text-neutral-600">
            {message}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={copyValue}
        className="min-h-touch min-w-touch rounded-button border border-neutral-200 px-3 text-primary"
      >
        {paymentStrings.copy}
      </button>
    </div>
  );
}
