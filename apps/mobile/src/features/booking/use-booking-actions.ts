// Hành động của chi tiết lịch (M5): mọi chuyển trạng thái đi qua ownerStore.setBookingStatus.
import { cancelNote, formatVnd } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Share } from 'react-native';
import { ownerStore } from '@/data/store';
import type { BookingAction } from '@/lib/booking-actions';
import type { OwnerBooking } from '@/lib/booking-model';
import { commonStrings } from '@/ui/strings';
import { useToast } from '@/ui/Toast';
import type { OpenDialog } from './BookingDialogs';
import type { CancelResult } from './CancelDialog';
import { cancelStrings as cs } from './cancel-strings';
import { copyAndOpenZalo } from './contact';
import { bookingStrings as s } from './strings';

const ZALO_TOAST_MS = 8000;

export function useBookingActions(booking: OwnerBooking, appUrl: string, whenAbsolute: string) {
  const toast = useToast();
  const [depositOpen, setDepositOpen] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bookingLink = `${appUrl}/b/${booking.publicToken}`;

  /** Ghi qua RPC; lỗi thì nói rõ, không giả như đã xong. */
  const change = async (
    to: 'confirmed' | 'completed' | 'no_show' | 'cancelled',
    extra: { amountVnd?: number; refundVnd?: number; note?: string } = {},
  ): Promise<boolean> => {
    setBusy(true);
    setError(null);
    const r = await ownerStore.setBookingStatus(booking.id, to, extra);
    setBusy(false);
    if (r.ok) return true;
    if (r.error !== 'NETWORK') void ownerStore.refresh();
    setError(commonStrings.repoErrors[r.error]);
    return false;
  };

  const sendZaloConfirmation = async (amountVnd: number) => {
    await copyAndOpenZalo(
      booking.clientPhone,
      s.zaloMessage(booking.clientName, formatVnd(amountVnd), whenAbsolute, bookingLink),
    );
    toast.show(s.zaloCopied);
  };

  const confirmDeposit = async (amountVnd: number) => {
    const ok = await change('confirmed', { amountVnd });
    setDepositOpen(false);
    if (!ok) return;
    toast.show(s.depositDone, {
      actionLabel: s.zaloSuggest,
      onAction: () => void sendZaloConfirmation(amountVnd),
      durationMs: ZALO_TOAST_MS,
    });
  };

  const confirmNoShow = async () => {
    const ok = await change('no_show');
    setDialog(null);
    if (ok) toast.show(s.done.noShow);
  };

  /** BF-08: huỷ/từ chối, kèm số tiền hoàn (thợ tự chuyển ngoài app) nếu đã nhận tiền. */
  const confirmCancel = async ({ reason, refundVnd }: CancelResult) => {
    const ok = await change('cancelled', {
      note: cancelNote(reason),
      ...(booking.paidVnd > 0 ? { refundVnd } : {}),
    });
    setDialog(null);
    if (!ok) return;
    toast.show(
      refundVnd > 0 ? cs.doneWithRefund : dialog === 'reject' ? cs.doneRejected : s.done.cancelled,
    );
  };

  /** BF-04: tạo token mới (link cũ hết hiệu lực) rồi mở bảng chia sẻ của hệ điều hành. */
  const resendLink = async () => {
    setBusy(true);
    setError(null);
    const r = await ownerStore.rotateBookingToken(booking.id);
    setBusy(false);
    if (!r.ok) {
      if (r.error !== 'NETWORK') void ownerStore.refresh();
      setDialog(null);
      setError(commonStrings.repoErrors[r.error]);
      return;
    }
    setDialog(null);
    toast.show(s.resendDone);
    try {
      await Share.share({
        message: s.resendMessage(
          booking.clientName,
          whenAbsolute,
          formatVnd(booking.depositVnd),
          `${appUrl}/b/${r.value.publicToken}`,
        ),
      });
    } catch {
      // Đóng bảng chia sẻ không phải lỗi; thợ bấm "Gửi lại link cọc" lần nữa nếu cần.
    }
  };

  const run = async (action: BookingAction) => {
    switch (action) {
      case 'confirmDeposit':
        setDepositOpen(true);
        return;
      case 'approve':
      {
        setBusy(true);
        setError(null);
        const approved = await ownerStore.approveBooking(booking.id);
        setBusy(false);
        if (!approved.ok) { setError(commonStrings.repoErrors[approved.error]); return; }
        // A7: lịch web cần gửi lại link /b/<token> (token cũ) để khách chuyển cọc; lịch app khách tự thấy trong app.
        if (booking.source === 'web' && booking.depositVnd > 0) {
          toast.show(s.approvedLinkToast);
          try { await Share.share({ message: `${appUrl}/b/${booking.publicToken}` }); } catch { /* share sheet closed */ }
        } else {
          toast.show(s.done.approved);
        }
        return;
      }
      case 'complete':
        if (await change('completed')) toast.show(s.done.completed);
        return;
      case 'noShow':
        setDialog('noShow');
        return;
      case 'sendZaloConfirmation':
        await sendZaloConfirmation(booking.paidVnd || booking.depositVnd);
        return;
      case 'cancel':
      case 'reject':
        setDialog(action);
        return;
      case 'reschedule':
        router.push({ pathname: '/booking/reschedule', params: { id: booking.id } });
        return;
      case 'sendPaymentLink':
        setDialog('resend');
        return;
    }
  };

  return {
    depositOpen,
    setDepositOpen,
    dialog,
    setDialog,
    busy,
    error,
    run,
    confirmDeposit,
    confirmNoShow,
    confirmCancel,
    resendLink,
  };
}
