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
  const payment = booking.status === 'awaiting_deposit' ? d?.payment ?? null : null;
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
      <main className="backdrop-customer min-h-screen">
        <div className={`mx-auto max-w-xl space-y-5 px-6 pb-10 pt-8 ${canClaim ? 'pb-36' : ''}`}>
          <header>
            <p className="text-eyebrow">{payment ? s.eyebrow : s.eyebrowBooking}</p>
            {payment && d ? (
              <p className="mt-1 font-display text-bigNumber leading-[44px] tabular-nums">
                {formatVnd(d.depositVnd)}
              </p>
            ) : null}
            <p className="mt-2 font-medium text-neutral-600">
              {booking.packageName} · {dateTime(booking.startsAt)} ·{' '}
              {s.withPhotographer(booking.photographerName)}
            </p>
            {holding && d?.holdExpiresAt ? (
              <p className="mt-3 inline-block rounded-pill bg-status-warning-bg px-3 py-1 text-sm font-semibold tabular-nums text-status-warning-fg">
                {s.holdUntil} {dateTime(d.holdExpiresAt)} <Countdown expiresAt={d.holdExpiresAt} />
              </p>
            ) : null}
          </header>

          {/* Không bao giờ nói "đã thanh toán" trước khi thợ xác nhận (CLAUDE.md §3). */}
          <p className="text-sm font-medium text-neutral-600" aria-live="polite">
            {booking.status === 'pending_confirmation' && (d?.depositVnd ?? 0) > 0
              ? s.status.pendingApproval
              : statusText}
          </p>

          {payment && d && qrSvg ? (
            <>
              <section className="rounded-card border border-white bg-[#FFFFFF] p-4 text-center shadow-card">
                <h2 className="font-bold">{s.scanTitle}</h2>
                <div className="mx-auto mt-3 max-w-60 bg-[#FFFFFF]" role="img" aria-label={s.qrAlt}>
                  {/* Safe: SVG do thư viện qrcode sinh từ payload VietQR server tự tạo; không chèn HTML người dùng. */}
                  <div dangerouslySetInnerHTML={{ __html: qrSvg }} />
                </div>
                <p className="mt-2 text-sm font-medium text-neutral-600">{s.saveQr}</p>
              </section>

              <section className="card-soft p-4">
                <h2 className="font-bold">{s.manualTitle}</h2>
                <div className="mt-3 rounded-inner bg-status-warning-bg px-3 py-1">
                  <CopyRow
                    label={s.amount}
                    value={formatVnd(d.depositVnd)}
                    copyText={String(d.depositVnd)}
                    emphasis
                  />
                  <CopyRow label={s.content} value={d.depositCode} emphasis />
                  <p className="pb-2 text-sm font-medium text-status-warning-fg">{s.mustMatch}</p>
                </div>
                <div className="mt-2 divide-y divide-divider">
                  <CopyRow label={s.account} value={payment.accountNo} />
                  <CopyRow label={s.recipient} value={payment.accountName} copyable={false} />
                  <CopyRow label={s.bank} value={payment.bankShortName} copyable={false} />
                </div>
                <p className="mt-3 text-sm font-medium text-neutral-600">{s.recipientWarning}</p>
              </section>
            </>
          ) : null}

          {booking.status === 'confirmed' && d ? (
            <section className="card-soft p-4">
              <a
                href={`/api/public/bookings/${encodeURIComponent(token)}/ics`}
                download
                className="inline-flex min-h-touch items-center justify-center rounded-pill bg-ink px-6 font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:bg-inkPressed"
              >
                {s.addToCalendar}
              </a>
              <p className="mt-2 text-sm font-medium text-neutral-600">{s.addToCalendarHint}</p>
            </section>
          ) : null}

          {d?.cancelPolicy ? (
            <details className="card-soft p-4">
              <summary className="min-h-touch cursor-pointer font-bold">{s.cancelPolicy}</summary>
              <p className="mt-2 whitespace-pre-line font-medium text-neutral-600">
                {d.cancelPolicy}
              </p>
            </details>
          ) : null}
          {d?.photographerPhone ? (
            <p className="text-sm font-medium text-neutral-600">
              {s.contact}{' '}
              <a className="font-bold text-accent underline" href={`tel:${d.photographerPhone}`}>
                {d.photographerPhone}
              </a>
            </p>
          ) : null}
          <p className="card-soft p-4 text-center text-sm font-medium text-neutral-900">
            {s.noCustody}
          </p>
        </div>
      </main>

      {canClaim ? <ClaimPaidButton token={token} /> : null}
      {waiting ? <LiveRefresh holdExpiresAt={d?.holdExpiresAt ?? null} /> : null}
    </>
  );
}
