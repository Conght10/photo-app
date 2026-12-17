'use client';

import { useState } from 'react';
import { paymentStrings } from '../strings/payment';

type Props = {
  label: string;
  value: string;
  /** Trường khách BẮT BUỘC nhập đúng (số tiền, nội dung CK) — chữ lớn hơn (docs/19 §5). */
  emphasis?: boolean;
  /** Tên ngân hàng/người nhận chỉ cần đọc để đối chiếu, không cần nút sao chép. */
  copyable?: boolean;
  /** Giá trị chép khác giá trị hiển thị (vd. số tiền chỉ chép chữ số "450000" để dán vào app ngân hàng). */
  copyText?: string;
};

export function CopyRow({ label, value, emphasis = false, copyable = true, copyText }: Props) {
  const [message, setMessage] = useState('');
  async function copyValue() {
    try {
      await navigator.clipboard.writeText(copyText ?? value);
      setMessage(paymentStrings.copied);
    } catch {
      setMessage(paymentStrings.copyFailed);
    }
  }
  return (
    <div className="flex min-h-touch items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <div className="text-sm font-medium text-neutral-600">{label}</div>
        <div
          className={`break-all font-bold tabular-nums ${emphasis ? 'font-display text-xl' : ''}`}
        >
          {value}
        </div>
        {message && (
          <div aria-live="polite" className="text-sm font-medium text-neutral-600">
            {message}
          </div>
        )}
      </div>
      {copyable && (
        <button
          type="button"
          onClick={copyValue}
          aria-label={`${paymentStrings.copy} ${label.toLowerCase()}`}
          className="min-h-touch min-w-touch shrink-0 rounded-pill bg-secondary px-4 font-bold text-neutral-900"
        >
          {paymentStrings.copy}
        </button>
      )}
    </div>
  );
}
