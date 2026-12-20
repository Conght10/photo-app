import type { LocalDate } from '@shotbook/shared';
import { epochToLocalDate } from '@shotbook/shared';
import { customerRepo } from '@/data/customer-repository';
import { DEFAULT_TZ } from '@/lib/datetime';
import type { Catalog } from '@/data/customer-discovery-types';
import { useCustomerQuery } from './use-customer-query';

/** Khu vực khách chọn lần trước, giữ trong phiên (không lưu máy: chưa có quyết định về lưu cục bộ). */
let lastRegionId: number | null = null;
export const rememberedRegion = (): number | null => lastRegionId;
export const rememberRegion = (id: number | null): void => {
  lastRegionId = id;
};

/** Danh mục vùng/thể loại dùng chung K1/K1a/K1b. */
export function useCatalog(): { catalog: Catalog | null; failed: boolean; reload: () => void } {
  const q = useCustomerQuery(() => customerRepo().getCatalog(), []);
  return {
    catalog: q.status === 'success' ? q.data : null,
    failed: q.status === 'error',
    reload: q.reload,
  };
}

export const todayLocal = (): LocalDate => epochToLocalDate(Date.now(), DEFAULT_TZ);
