import { useAuth } from '@/data/auth';
import { useCustomerMe } from '@/data/customer-me-store';

/**
 * Khách "đã vào" khi có phiên **và** có hồ sơ khách. Có phiên mà chưa có hồ sơ (vd. tài khoản thợ lần đầu sang
 * chế độ khách) coi như chưa đăng nhập: các tab hiện trạng thái đăng nhập, K4 tạo hồ sơ (`customer_ensure_profile`).
 */
export function useCustomerAccess() {
  const signedIn = useAuth().status === 'signedIn';
  const meState = useCustomerMe(signedIn);
  return {
    signedIn,
    meState,
    me: meState.me,
    /** Chưa có phiên, hoặc có phiên nhưng chưa có hồ sơ khách. */
    out: !signedIn || meState.status === 'none',
  };
}
