import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { customerRepo } from '@/data/customer-repository';
import { runGated, signInHref } from '@/lib/sign-in-gate';
import { useToast } from '@/ui/Toast';
import { saveErrorText } from './social-errors';
import { socialStrings } from './social-strings';
import { useCustomerAccess } from './use-customer-access';

/**
 * Tim ở K2: chưa đăng nhập → K4 (reason=save, quay lại trang thợ). Đã vào → đổi ngay (lạc quan), lỗi thì hoàn lại
 * và báo toast. Bấm liên tiếp trong lúc đang gửi bị bỏ qua.
 */
export function useSaveToggle(slug: string, initial: boolean) {
  const { out } = useCustomerAccess();
  const toast = useToast();
  const [saved, setSaved] = useState(initial);
  const busy = useRef(false);
  useEffect(() => setSaved(initial), [initial]);

  const toggle = () =>
    runGated(out, 'save', `/p/${slug}`, router.push, () => {
      if (busy.current) return;
      busy.current = true;
      const next = !saved;
      setSaved(next);
      const repo = customerRepo();
      void (next ? repo.savePhotographer(slug) : repo.unsavePhotographer(slug)).then((r) => {
        busy.current = false;
        if (r.ok) return toast.show(next ? socialStrings.save.saved : socialStrings.save.unsaved);
        setSaved(!next);
        if (r.error === 'ACCOUNT_REQUIRED') router.push(signInHref('save', `/p/${slug}`));
        else toast.show(saveErrorText(r));
      });
    });
  return { saved, toggle };
}
