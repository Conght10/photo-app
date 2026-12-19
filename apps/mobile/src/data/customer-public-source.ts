import { fetchPhotographerPage, fetchSlots, type PublicReads } from './customer-public';
import {
  fetchPhotographerPage as fetchPageWeb,
  fetchSlots as fetchSlotsWeb,
  type PublicApi,
} from './customer-public-web';
import type { CustomerResult, PhotographerPage, SlotsQuery, SlotsResult } from './customer-types';

export type PublicSource = {
  getPhotographerPage(slug: string): Promise<CustomerResult<PhotographerPage>>;
  getSlots(query: SlotsQuery): Promise<CustomerResult<SlotsResult>>;
};

/**
 * Chọn đường đọc công khai MỖI LẦN gọi theo phiên hiện tại: có phiên (kể cả ẩn danh) → RPC
 * `customer_get_*` (đủ hold/notice/daysOff, biết `isSelf`); không phiên (guest) → API web `/api/public/*`.
 */
export function createPublicSource(deps: {
  hasSession: () => Promise<boolean>;
  rpc: PublicReads;
  web: PublicApi;
  isSelf: (slug: string) => Promise<boolean>;
}): PublicSource {
  return {
    async getPhotographerPage(slug) {
      return (await deps.hasSession())
        ? fetchPhotographerPage(deps.rpc, slug, deps.isSelf)
        : fetchPageWeb(deps.web, slug, async () => false);
    },
    async getSlots(query) {
      return (await deps.hasSession())
        ? fetchSlots(deps.rpc, query)
        : fetchSlotsWeb(deps.web, query);
    },
  };
}
