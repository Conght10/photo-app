import { auth } from '@/data/auth';
import { customerMe } from '@/data/customer-me-store';
import { customerPushDevice } from '@/data/customer-push';
import { bookingDraftStore } from '@/lib/sign-in-gate';

/** Đăng xuất ở chế độ Khách: gỡ push của máy, xoá bản nháp + hồ sơ khách khỏi bộ nhớ (docs/25 §1.4). */
export async function leaveCustomerSession(): Promise<void> {
  await customerPushDevice.release();
  await auth.signOut();
  customerMe.clear();
  bookingDraftStore.clear();
}
