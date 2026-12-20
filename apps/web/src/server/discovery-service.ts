import 'server-only';
import type { DiscoveryCard, DiscoveryQuery, DiscoveryReader } from './discovery-types';

/**
 * Server read boundary cho /discover. Chưa nối reader thật (P6c) hoặc reader lỗi → danh sách rỗng.
 * Không bao giờ trả thợ mẫu/bịa ra cho khách (CLAUDE.md §3 "Trung thực").
 */
export async function readDiscovery(query: DiscoveryQuery, reader?: DiscoveryReader): Promise<DiscoveryCard[]> {
  if (!reader) return [];
  try {
    return await reader(query);
  } catch {
    return [];
  }
}
