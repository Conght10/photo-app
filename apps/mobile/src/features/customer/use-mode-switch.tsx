import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useAuth } from '@/data/auth';
import { hasSeenSwitchSheet, markSwitchSheetSeen, setAppMode } from '@/data/app-mode-store';
import { homeRoute } from '@/data/session';
import { destinationFor, type AppMode } from '@/lib/app-mode';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { useToast } from '@/ui/Toast';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.mode;

/**
 * M17 — chuyển chế độ (docs/25 §1.5). Lần đầu trên máy: hộp giải thích; các lần sau: chuyển ngay + toast.
 * Chỉ đổi `app_mode` cục bộ (không RPC). Không giữ ngăn xếp màn của chế độ cũ (`router.replace`).
 */
export function useModeSwitch(): { request: (to: AppMode) => void; dialog: ReactNode } {
  const toast = useToast();
  const signedIn = useAuth().status === 'signedIn';
  const [pending, setPending] = useState<AppMode | null>(null);

  const run = async (to: AppMode) => {
    setPending(null);
    markSwitchSheetSeen(to);
    setAppMode(to);
    const home = to === 'owner' && signedIn ? await homeRoute() : null;
    router.replace(destinationFor(to, signedIn, home));
    toast.show(to === 'customer' ? s.toastCustomer : s.toastOwner);
  };
  const request = (to: AppMode) => {
    if (hasSeenSwitchSheet(to)) void run(to);
    else setPending(to);
  };

  const toCustomer = pending === 'customer';
  const dialog = (
    <ConfirmDialog
      visible={pending !== null}
      title={toCustomer ? s.toCustomerTitle : s.toOwnerTitle}
      body={toCustomer ? s.toCustomerBody : s.toOwnerBody}
      confirmLabel={toCustomer ? s.toCustomerYes : s.toOwnerYes}
      cancelLabel={s.stay}
      onConfirm={() => pending && void run(pending)}
      onCancel={() => setPending(null)}
    />
  );
  return { request, dialog };
}
