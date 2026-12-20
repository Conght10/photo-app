import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import { webBookingUrl } from '@/lib/booking-link';
import { appUrl } from '@/lib/env';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.bookingLink;

/**
 * Deep link `/b/<token>` (K5/K8 dạng token, docs/25 §1.4). Chưa có API web đọc lịch theo token cho app
 * (chờ route `/api/public/booking/:token`), nên màn này mở trang web của lịch (W4) trong trình duyệt trong app.
 * Không đăng nhập, không gắn lịch vào tài khoản (D12).
 */
export function BookingLinkScreen({ token }: { token: string }) {
  const open = () => {
    void WebBrowser.openBrowserAsync(webBookingUrl(appUrl(), token)).catch(() => undefined);
  };
  return (
    <Screen eyebrow={s.title.toUpperCase()} title={s.title}>
      <EmptyState
        text={s.body}
        action={
          <>
            <Button label={s.open} onPress={open} />
            <Button label={s.home} variant="secondary" onPress={() => router.replace('/')} />
          </>
        }
      />
    </Screen>
  );
}
