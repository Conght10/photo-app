import { router } from 'expo-router';
import { useState } from 'react';
import { customerRepo } from '@/data/customer-repository';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { useToast } from '@/ui/Toast';
import type { DetailAction } from './detail-view';
import { markShootErrorText } from './social-errors';
import { socialStrings } from './social-strings';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.detail;

type Action = Exclude<DetailAction, null>;

/** Nút đáy K8 (BottomBar): Chuyển cọc · Viết/Sửa đánh giá (→ K9) · "Đã chụp xong" (mở quyền viết đánh giá). */
export function DetailBottomBar({
  action,
  bookingId,
  onChanged,
}: {
  action: Action;
  bookingId: string;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const label: Record<Action, string> = {
    pay: s.pay,
    review: s.review,
    editReview: socialStrings.shoot.edit,
    markShoot: socialStrings.shoot.mark,
  };
  const press = async () => {
    if (action === 'pay') return router.push(`/pay/${bookingId}`);
    if (action !== 'markShoot') return router.push(`/review/${bookingId}`);
    if (busy) return;
    setBusy(true);
    const r = await customerRepo().markShootHappened(bookingId);
    setBusy(false);
    if (!r.ok) return toast.show(markShootErrorText(r));
    toast.show(socialStrings.shoot.marked);
    onChanged();
  };
  return (
    <BottomBar>
      <Button size="lg" label={label[action]} loading={busy} onPress={() => void press()} />
    </BottomBar>
  );
}
