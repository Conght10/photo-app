/**
 * Lưu phiên Supabase vào kho bảo mật của máy (Keychain/Keystore — docs/14 §3), chia nhỏ vì
 * SecureStore giới hạn ~2 KB mỗi giá trị còn phiên (JWT + refresh token + user) thường lớn hơn.
 * Phần lõi nhận backend qua tham số để test được không cần thiết bị.
 */
export type KeyValueBackend = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
};

/** Dưới giới hạn 2048 byte kể cả khi mọi ký tự là UTF-8 nhiều byte (JSON phiên chủ yếu là ASCII). */
export const CHUNK_SIZE = 1800;

const countKey = (key: string) => `${key}.n`;
const partKey = (key: string, i: number) => `${key}.${i}`;

export function createChunkedStorage(backend: KeyValueBackend, chunkSize = CHUNK_SIZE) {
  async function removeItem(key: string): Promise<void> {
    const raw = await backend.getItem(countKey(key));
    const n = raw === null ? 0 : Number(raw);
    await Promise.all(
      Array.from({ length: Number.isInteger(n) ? n : 0 }, (_, i) =>
        backend.deleteItem(partKey(key, i)),
      ),
    );
    await backend.deleteItem(countKey(key));
  }

  return {
    async getItem(key: string): Promise<string | null> {
      const raw = await backend.getItem(countKey(key));
      if (raw === null) return null;
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 0) return null;
      const parts = await Promise.all(
        Array.from({ length: n }, (_, i) => backend.getItem(partKey(key, i))),
      );
      // Thiếu một mảnh (ghi dở khi app bị tắt) → coi như chưa đăng nhập, không ghép chuỗi hỏng.
      return parts.every((p): p is string => p !== null) ? parts.join('') : null;
    },
    async setItem(key: string, value: string): Promise<void> {
      await removeItem(key);
      const parts: string[] = [];
      for (let i = 0; i < value.length; i += chunkSize) parts.push(value.slice(i, i + chunkSize));
      await Promise.all(parts.map((p, i) => backend.setItem(partKey(key, i), p)));
      // Ghi số mảnh sau cùng: nếu bị ngắt giữa chừng, getItem không thấy dữ liệu dở.
      await backend.setItem(countKey(key), String(parts.length));
    },
    removeItem,
  };
}
