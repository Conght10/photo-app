import { appUrl, dataSource } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { createMockCustomerRepository } from './customer-mock';
import { createSupabaseCustomerRepository } from './customer-supabase';
import type { CustomerRepository } from './customer-types';

/**
 * Điểm chọn repository phía khách theo EXPO_PUBLIC_DATA_SOURCE (như `ownerStore`/`auth`): `mock` (mặc định) hoặc
 * `supabase` (RPC `customer_*`, docs/28 §5.3; trang thợ/giờ trống qua API web công khai). `setCustomerRepository`
 * để test hoặc thay thế.
 */
const mock = createMockCustomerRepository();
let override: CustomerRepository | null = null;
let live: CustomerRepository | null = null;

export const customerRepo = (): CustomerRepository => {
  if (override) return override;
  if (dataSource !== 'supabase') return mock.repo;
  live ??= createSupabaseCustomerRepository(supabase(), {
    publicApi: { baseUrl: appUrl(), fetch: (url) => fetch(url) },
  });
  return live;
};

export function setCustomerRepository(repo: CustomerRepository): void {
  override = repo;
}

/** Chỉ dùng trong test / khi đăng xuất bản mock. */
export const customerMock = mock;
