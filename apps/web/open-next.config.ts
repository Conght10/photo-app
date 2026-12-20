import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Tối giản: chưa bật R2 incremental cache (web hiện chưa dùng ISR/revalidate; thêm khi cần).
export default defineCloudflareConfig();
