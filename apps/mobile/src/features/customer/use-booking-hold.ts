import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { customerMe, type MeStatus } from '@/data/customer-me-store';
import { customerRepo } from '@/data/customer-repository';
import type {
  CustomerMe,
  PhotographerPage,
  PublicPackage,
  TrustLevel,
} from '@/data/customer-types';
import { CUSTOMER_PRIVACY_VERSION } from '@/lib/customer-constants';
import { bookingDraftStore, signInHref } from '@/lib/sign-in-gate';
import { useToast } from '@/ui/Toast';
import {
  holdFailureView,
  holdOutcome,
  needsApproval,
  toBookingContact,
  type BookingDraft,
  type ContactCheck,
  type HoldFailureView,
} from './booking-form';
import type { ContactValue } from './ContactSheet';

/** Mã chống gửi lặp (`p_client_request_id`): đủ ngẫu nhiên, sinh một lần cho mỗi lần nhấn "Giữ lịch". */
const newRequestId = (): string =>
  `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;

/**
 * Luồng "Giữ lịch" của K3 (docs/25 K3 "Hành động"): chưa đăng nhập → lưu bản nháp rồi K4; đã đăng nhập → RPC.
 * Mất mạng thì giữ nguyên `clientRequestId` để bấm lại không giữ trùng; lỗi khác → lần sau là yêu cầu mới.
 */
export function useBookingHold(args: {
  page: PhotographerPage;
  pkg: PublicPackage | undefined;
  draft: BookingDraft;
  contact: ContactValue;
  contactCheck: ContactCheck;
  signedIn: boolean;
  meStatus: MeStatus;
  me: CustomerMe | null;
  trust: TrustLevel | null;
  clearSlot: () => void;
}) {
  const { page, pkg, draft, contact, contactCheck, signedIn, meStatus, me, trust } = args;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<HoldFailureView | null>(null);
  const requestId = useRef<string | null>(null);

  const hold = async () => {
    if (busy || !pkg || !draft.startsAt || !contactCheck.ok) return;
    if (!signedIn || meStatus === 'none') {
      bookingDraftStore.set({ ...draft, ...contact });
      router.push(signInHref('hold', `/book/${page.slug}?package=${encodeURIComponent(pkg.id)}`));
      return;
    }
    setBusy(true);
    setFailure(null);
    requestId.current ??= newRequestId();
    if (me && !me.phone) await customerMe.update({ phone: contactCheck.value.phone });
    const r = await customerRepo().createBooking({
      slug: page.slug,
      packageId: pkg.id,
      startsAt: draft.startsAt,
      contact: toBookingContact(contactCheck.value),
      location: draft.location.trim(),
      note: draft.note.trim(),
      privacyVersion: CUSTOMER_PRIVACY_VERSION,
      clientRequestId: requestId.current,
    });
    setBusy(false);
    if (!r.ok) {
      const view = holdFailureView(r, { minNoticeHours: page.minNoticeHours, trust });
      if (view.clearSlot) args.clearSlot();
      if (r.error === 'ACCOUNT_REQUIRED') bookingDraftStore.set({ ...draft, ...contact });
      setFailure(view);
      if (r.error !== 'NETWORK') requestId.current = null;
      return;
    }
    bookingDraftStore.clear();
    const next = holdOutcome(r.value, pkg.depositPercent, {
      packageApproval: pkg.requiresApproval === true,
      tier: needsApproval(trust),
    });
    if (next.kind === 'pay') router.replace(`/pay/${next.bookingId}`);
    else {
      router.replace(`/appointments/${next.bookingId}`);
      toast.show(next.toast);
    }
  };

  return { busy, failure, hold, resetRequest: () => (requestId.current = null) };
}
