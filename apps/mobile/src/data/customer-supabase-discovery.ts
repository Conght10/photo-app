import type { CustomerDiscoveryRepository } from './customer-discovery-types';
import type { CustomerResult } from './customer-types';

const notImplemented = <T>(): Promise<CustomerResult<T>> =>
  Promise.resolve({ ok: false, error: 'NOT_IMPLEMENTED' });

/** Phần Khám phá / ảnh mẫu / xoá & xuất dữ liệu chưa nối RPC (P6c): mọi lệnh trả `NOT_IMPLEMENTED`. */
export const supabaseDiscoveryStubs: CustomerDiscoveryRepository = {
  getCatalog: () => notImplemented(),
  searchPhotographers: () => notImplemented(),
  getDiscoverHome: () => notImplemented(),
  getMedia: () => notImplemented(),
  getDeletionPreview: () => notImplemented(),
  requestAccountDeletion: () => notImplemented(),
  exportMyData: () => notImplemented(),
};
