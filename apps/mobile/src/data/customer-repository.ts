import { createMockCustomerRepository } from './customer-mock';
import type { CustomerRepository } from './customer-types';

/**
 * Điểm chọn repository phía khách. Hiện chỉ có bản mock; bản Supabase (RPC `customer_*`, docs/28 §5.3)
 * sẽ được nối bằng `setCustomerRepository` / thay thế ở đây khi migration E/K sẵn sàng.
 */
const mock = createMockCustomerRepository();
let current: CustomerRepository = mock.repo;

export const customerRepo = (): CustomerRepository => current;

export function setCustomerRepository(repo: CustomerRepository): void {
  current = repo;
}

/** Chỉ dùng trong test / khi đăng xuất bản mock. */
export const customerMock = mock;
