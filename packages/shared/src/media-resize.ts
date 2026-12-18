/**
 * Cỡ ảnh sau khi thu nhỏ ở máy trước khi tải lên (UC-T03 bước 2): cạnh dài ≤ `maxLongEdge`, giữ tỉ lệ, không phóng to.
 * Logic thuần; app dùng để đặt kích thước đích cho bộ xử lý ảnh gốc của máy.
 */
export const UPLOAD_MAX_LONG_EDGE = 2560;

export function fitLongEdge(
  width: number,
  height: number,
  maxLongEdge: number = UPLOAD_MAX_LONG_EDGE,
): { width: number; height: number } {
  if (!(width > 0) || !(height > 0) || !(maxLongEdge > 0)) throw new Error('INVALID_SIZE');
  const long = Math.max(width, height);
  if (long <= maxLongEdge) return { width: Math.round(width), height: Math.round(height) };
  const k = maxLongEdge / long;
  return {
    width: Math.max(1, Math.round(width * k)),
    height: Math.max(1, Math.round(height * k)),
  };
}
