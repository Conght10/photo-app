'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { paymentStrings as s } from '../strings/payment';

/** BF-03: khách báo đã chuyển. Không đổi trạng thái booking — thợ vẫn phải tự xác nhận. */
export function ClaimPaidButton({ token }: { token: string }) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const claim = async () => {
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/bookings/${encodeURIComponent(token)}/claim-paid`, {
        method: 'POST',
      });
      if (res.ok) {
        router.refresh();
        return;
      }
      const json: unknown = await res.json().catch(() => null);
      const code = (json as { error?: { code?: unknown } } | null)?.error?.code;
      setError(
        code === 'RATE_LIMITED'
          ? s.claimRateLimited
          : code === 'INVALID_TRANSITION'
            ? s.claimTooLate
            : s.claimFailed,
      );
    } catch {
      setError(s.claimFailed);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-0 px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
      <div className="glass mx-auto max-w-xl rounded-bar p-2">
        {error ? (
          <p role="alert" className="px-3 pb-2 pt-1 text-sm font-medium text-danger-fg">
            {error}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => void claim()}
          disabled={sending}
          aria-busy={sending}
          className="h-14 w-full rounded-pill bg-ink px-4 font-bold text-white active:bg-inkPressed disabled:opacity-60"
        >
          {sending ? s.claiming : s.claim}
        </button>
      </div>
    </div>
  );
}
