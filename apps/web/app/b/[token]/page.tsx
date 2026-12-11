import { formatVnd } from '@shotbook/shared';
import QRCode from 'qrcode';
import { ClaimPaidButton } from '../../../src/components/ClaimPaidButton';
import { Countdown } from '../../../src/components/Countdown';
import { CopyRow } from '../../../src/components/CopyRow';
import { LiveRefresh } from '../../../src/components/LiveRefresh';
import { loadBooking } from '../../../src/server/queries';
import { paymentStrings as s } from '../../../src/strings/payment';

export const dynamic = 'force-dynamic';

function dateTime(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}

// UI: W4 — điểm nhấn: số tiền + QR + nội dung CK (docs/19 §5). Header no-referrer/noindex ở next.config.ts.
export default async function PaymentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const booking = await loadBooking(token);
  const d = booking.details;
  const payment = d?.payment ?? null;
  const claimed = d?.clientClaimedPaid ?? false;
  const statusText =
    booking.status === 'awaiting_deposit' && claimed
      ? s.status.awaiting_claimed
      : s.status[booking.status];
  const holding = booking.status === 'awaiting_deposit' && d?.holdExpiresAt;
  const qrSvg = payment
    ? await QRCode.toString(payment.qrPayload, { type: 'svg', margin: 2, width: 240 })
    : null;
  const canClaim = booking.status === 'awaiting_deposit' && payment !== null && !claimed;
  // Còn chờ thợ → tự cập nhật khi thợ xác nhận/huỷ hoặc khi hết hạn giữ chỗ.
  const waiting =
    booking.status === 'awaiting_deposit' || booking.status === 'pending_confirmation';

  return (
    <>
      <main className={`mx-auto max-w-xl space-y-5 p-4 sm:p-6 ${canClaim ? 'pb-32' : ''}`}>
        <header className="pt-2">
          <p className="text-sm font-semibold uppercase tracking-wide text-neutral-600">
            {payment ? s.eyebrow : s.eyebrowBooking}
          </p>
          {payment && d ? (
            <p className="mt-1 font-display text-4xl tabular-nums">{formatVnd(d.depositVnd)}</p>
          ) : null}
          <p className="mt-2 text-neutral-800">
            {booking.packageName} · {dateTime(booking.startsAt)} ·{' '}
            {s.withPhotographer(booking.photographerName)}
          </p>
          {holding && d?.holdExpiresAt ? (
            <p className="mt-3 inline-block rounded-pill bg-warning/10 px-3 py-1 text-sm font-medium text-neutral-900">
              {s.holdUntil} {dateTime(d.holdExpiresAt)} <Countdown expiresAt={d.holdExpiresAt} />
            </p>
          ) : null}
        </header>

        {/* Không bao giờ nói "đã thanh toán" trước khi thợ xác nhận (CLAUDE.md §3). */}
        <p className="text-sm text-neutral-600" aria-live="polite">
          {statusText}
        </p>

        {payment && d && qrSvg ? (
          <>
            <section className="rounded-card border border-neutral-200 bg-white p-4 text-center">
              <h2 className="font-semibold">{s.scanTitle}</h2>
              <div className="mx-auto mt-3 max-w-60" role="img" aria-label={s.qrAlt}>
                {/* Safe: SVG do thư viện qrcode sinh từ payload VietQR server tự tạo; không chèn HTML người dùng. */}
                <div dangerouslySetInnerHTML={{ __html: qrSvg }} />
              </div>
              <p className="mt-2 text-sm text-neutral-600">{s.saveQr}</p>
            </section>

            <section className="rounded-card border border-neutral-200 bg-white p-4">
              <h2 className="font-semibold">{s.manualTitle}</h2>
              <div className="mt-3 rounded-button bg-warning/10 px-3 py-1">
                <CopyRow
                  label={s.amount}
                  value={formatVnd(d.depositVnd)}
                  copyText={String(d.depositVnd)}
                  emphasis
                />
                <CopyRow label={s.content} value={d.depositCode} emphasis />
                <p className="pb-2 text-sm text-neutral-800">{s.mustMatch}</p>
              </div>
              <div className="mt-2 divide-y divide-neutral-200">
                <CopyRow label={s.account} value={payment.accountNo} />
                <CopyRow label={s.recipient} value={payment.accountName} copyable={false} />
                <CopyRow label={s.bank} value={payment.bankShortName} copyable={false} />
              </div>
              <p className="mt-3 text-sm text-neutral-600">{s.recipientWarning}</p>
            </section>
          </>
        ) : null}

        {d?.cancelPolicy ? (
          <details className="rounded-card border border-neutral-200 bg-white p-4">
            <summary className="min-h-touch cursor-pointer font-semibold">{s.cancelPolicy}</summary>
            <p className="mt-2 whitespace-pre-line text-neutral-600">{d.cancelPolicy}</p>
          </details>
        ) : null}
        {d?.photographerPhone ? (
          <p className="text-sm text-neutral-600">
            {s.contact}{' '}
            <a className="text-link underline" href={`tel:${d.photographerPhone}`}>
              {d.photographerPhone}
            </a>
          </p>
        ) : null}
        <p className="text-center text-sm text-neutral-600">{s.noCustody}</p>
      </main>

      {canClaim ? <ClaimPaidButton token={token} /> : null}
      {waiting ? <LiveRefresh holdExpiresAt={d?.holdExpiresAt ?? null} /> : null}
    </>
  );
}
