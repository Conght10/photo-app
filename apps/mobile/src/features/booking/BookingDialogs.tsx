// Hộp xác nhận của chi tiết lịch: huỷ/từ chối (BF-08), khách không đến (BF-10), gửi lại link cọc (BF-04).
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { CancelDialog, type CancelResult } from './CancelDialog';
import { bookingStrings as s } from './strings';

export type OpenDialog = 'cancel' | 'reject' | 'noShow' | 'resend' | null;

type Props = {
  open: OpenDialog;
  paidVnd: number;
  busy: boolean;
  onClose: () => void;
  onCancelBooking: (result: CancelResult) => void;
  onNoShow: () => void;
  onResend: () => void;
};

export function BookingDialogs({
  open,
  paidVnd,
  busy,
  onClose,
  onCancelBooking,
  onNoShow,
  onResend,
}: Props) {
  return (
    <>
      <CancelDialog
        visible={open === 'cancel' || open === 'reject'}
        kind={open === 'reject' ? 'reject' : 'cancel'}
        paidVnd={paidVnd}
        loading={busy}
        onCancel={onClose}
        onConfirm={onCancelBooking}
      />
      <ConfirmDialog
        visible={open === 'noShow'}
        title={s.noShowConfirmTitle}
        body={s.noShowConfirmBody}
        confirmLabel={s.noShowConfirmYes}
        cancelLabel={s.noShowKeep}
        tone="danger"
        loading={busy}
        onConfirm={onNoShow}
        onCancel={onClose}
      />
      <ConfirmDialog
        visible={open === 'resend'}
        title={s.resendTitle}
        body={s.resendBody}
        confirmLabel={s.resendYes}
        cancelLabel={s.resendNo}
        loading={busy}
        onConfirm={onResend}
        onCancel={onClose}
      />
    </>
  );
}
