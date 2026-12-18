'use client';
import { useEffect, useRef, type ReactNode } from 'react';

type Props = {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** ConfirmDialog (T7) bằng <dialog> gốc: khoá focus, Esc đóng, nền mờ phía sau. Nút phá huỷ = dangerText. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel,
  danger,
  busy,
  onConfirm,
  onCancel,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="w-full max-w-md rounded-card bg-card-solid p-6 shadow-card backdrop:bg-ink/40"
    >
      <h2 id="confirm-title" className="font-display text-xl text-neutral-900">
        {title}
      </h2>
      <div className="mt-2 text-base text-neutral-600">{children}</div>
      <div className="mt-5 flex justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-touch rounded-pill bg-secondary px-5 font-bold text-neutral-900"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={`min-h-touch rounded-pill px-5 font-bold disabled:opacity-50 ${danger ? 'bg-status-danger-bg text-status-danger-fg' : 'bg-ink text-white'}`}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
