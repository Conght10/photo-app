import { describe, expect, it } from 'vitest';
import {
  applyOrientation,
  containsEmbeddedMetadata,
  dHash64,
  encodeBlurhash,
  hamming64,
  isAnimatedImage,
  parseTiffOrientation,
  readExifOrientation,
  readImageSize,
  resizeRgba,
  sniffImageFormat,
  webpMetadataChunks,
  type Rgba,
} from './media-pixels';

const bytes = (...parts: (number[] | string)[]): Uint8Array =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
const be32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le32 = (n: number): number[] => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const be16 = (n: number): number[] => [(n >>> 8) & 255, n & 255];

/** Khối TIFF có đúng một tag Orientation. */
function tiff(orientation: number, littleEndian: boolean): number[] {
  const e16 = (n: number): number[] => (littleEndian ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const e32 = (n: number): number[] => (littleEndian ? le32(n) : be32(n));
  return [...(littleEndian ? [0x49, 0x49] : [0x4d, 0x4d]), ...e16(42), ...e32(8), ...e16(1), ...e16(0x0112), ...e16(3), ...e32(1), ...e16(orientation), 0, 0, ...e32(0)];
}
function jpegWithExif(orientation: number, littleEndian = true): Uint8Array {
  const t = tiff(orientation, littleEndian);
  const app1 = [...bytes('Exif\0\0'), ...t];
  const sof = [0xff, 0xc0, ...be16(17), 8, ...be16(1600), ...be16(2400), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return bytes([0xff, 0xd8], [0xff, 0xe1, ...be16(app1.length + 2)], app1, sof, [0xff, 0xda, 0, 2, 0xff, 0xd9]);
}
function pngWith(...chunks: [string, number[]][]): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return bytes(sig, ...chunks.map(([t, d]) => [...be32(d.length), ...bytes(t), ...d, 0, 0, 0, 0]));
}
const ihdr = (w: number, h: number): [string, number[]] => ['IHDR', [...be32(w), ...be32(h), 8, 6, 0, 0, 0]];
function riff(...chunks: [string, number[]][]): Uint8Array {
  const body = chunks.flatMap(([t, d]) => [...bytes(t), ...le32(d.length), ...d, ...(d.length & 1 ? [0] : [])]);
  return bytes('RIFF', le32(body.length + 4), 'WEBP', body);
}

describe('nhận diện định dạng bằng magic bytes', () => {
  it('jpeg / png / webp', () => {
    expect(sniffImageFormat(jpegWithExif(1))).toBe('jpeg');
    expect(sniffImageFormat(pngWith(ihdr(2, 2)))).toBe('png');
    expect(sniffImageFormat(riff(['VP8X', new Array(10).fill(0)]))).toBe('webp');
  });
  it('không phải ảnh', () => {
    expect(sniffImageFormat(bytes('<html>'))).toBeNull();
    expect(sniffImageFormat(bytes('GIF89a'))).toBeNull();
    expect(sniffImageFormat(new Uint8Array(0))).toBeNull();
  });
});

describe('kích thước từ header', () => {
  it('png IHDR', () => expect(readImageSize(pngWith(ihdr(4000, 3000)), 'png')).toEqual({ width: 4000, height: 3000 }));
  it('jpeg SOF0', () => expect(readImageSize(jpegWithExif(1), 'jpeg')).toEqual({ width: 2400, height: 1600 }));
  it('webp VP8X (canvas − 1)', () => {
    const vp8x = [0, 0, 0, 0, ...[3999 & 255, 3999 >> 8, 0], ...[2999 & 255, 2999 >> 8, 0]];
    expect(readImageSize(riff(['VP8X', vp8x]), 'webp')).toEqual({ width: 4000, height: 3000 });
  });
  it('header hỏng → null', () => expect(readImageSize(bytes([0xff, 0xd8, 0xff]), 'jpeg')).toBeNull());
});

describe('ảnh động bị từ chối (ANIMATED)', () => {
  it('webp có cờ animation hoặc ANIM', () => {
    expect(isAnimatedImage(riff(['VP8X', [0x02, 0, 0, 0, 0, 0, 0, 0, 0, 0]]), 'webp')).toBe(true);
    expect(isAnimatedImage(riff(['VP8X', [0x00, 0, 0, 0, 0, 0, 0, 0, 0, 0]], ['ANIM', [0, 0, 0, 0, 0, 0]]), 'webp')).toBe(true);
    expect(isAnimatedImage(riff(['VP8X', [0x10, 0, 0, 0, 0, 0, 0, 0, 0, 0]]), 'webp')).toBe(false);
  });
  it('apng có acTL trước IDAT', () => {
    expect(isAnimatedImage(pngWith(ihdr(2, 2), ['acTL', [0, 0, 0, 2, 0, 0, 0, 0]], ['IDAT', [0]]), 'png')).toBe(true);
    expect(isAnimatedImage(pngWith(ihdr(2, 2), ['IDAT', [0]]), 'png')).toBe(false);
  });
  it('jpeg không bao giờ động', () => expect(isAnimatedImage(jpegWithExif(1), 'jpeg')).toBe(false));
});

describe('hướng EXIF', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('jpeg little-endian orientation %i', (o) => expect(readExifOrientation(jpegWithExif(o, true), 'jpeg')).toBe(o));
  it('jpeg big-endian', () => expect(readExifOrientation(jpegWithExif(6, false), 'jpeg')).toBe(6));
  it('thiếu EXIF → 1', () => expect(readExifOrientation(bytes([0xff, 0xd8, 0xff, 0xd9]), 'jpeg')).toBe(1));
  it('giá trị ngoài 1..8 → 1', () => expect(parseTiffOrientation(Uint8Array.from(tiff(9, true)))).toBe(1));
  it('png eXIf và webp EXIF', () => {
    expect(readExifOrientation(pngWith(ihdr(2, 2), ['eXIf', tiff(8, true)], ['IDAT', [0]]), 'png')).toBe(8);
    expect(readExifOrientation(riff(['EXIF', tiff(3, false)]), 'webp')).toBe(3);
  });
  it('dữ liệu cắt cụt không ném lỗi', () => {
    expect(parseTiffOrientation(Uint8Array.from(tiff(6, true)).subarray(0, 12))).toBe(1);
    expect(readExifOrientation(jpegWithExif(6).subarray(0, 14), 'jpeg')).toBe(1);
  });
});

// Ảnh 3×2: A B C / D E F (mỗi pixel một giá trị R khác nhau)
const img32: Rgba = { width: 3, height: 2, data: Uint8ClampedArray.from([10, 20, 30, 40, 50, 60].flatMap((v) => [v, 0, 0, 255])) };
const grid = (r: Rgba): number[][] =>
  Array.from({ length: r.height }, (_, y) => Array.from({ length: r.width }, (_, x) => r.data[(y * r.width + x) * 4] as number));

describe('applyOrientation (docs/28 §3.4: bắt buộc áp hướng trước khi bỏ EXIF)', () => {
  it.each([
    [1, [[10, 20, 30], [40, 50, 60]]],
    [2, [[30, 20, 10], [60, 50, 40]]],
    [3, [[60, 50, 40], [30, 20, 10]]],
    [4, [[40, 50, 60], [10, 20, 30]]],
    [5, [[10, 40], [20, 50], [30, 60]]],
    [6, [[40, 10], [50, 20], [60, 30]]],
    [7, [[60, 30], [50, 20], [40, 10]]],
    [8, [[30, 60], [20, 50], [10, 40]]],
  ])('orientation %i', (o, expected) => {
    expect(grid(applyOrientation(img32, o))).toEqual(expected);
  });
  it('hướng 5..8 đổi chiều rộng/cao', () => {
    const r = applyOrientation(img32, 6);
    expect([r.width, r.height]).toEqual([2, 3]);
  });
  it('giá trị lạ giữ nguyên', () => expect(grid(applyOrientation(img32, 0))).toEqual(grid(img32)));
});

const solid = (w: number, h: number, r: number, g: number, b: number): Rgba => ({
  width: w, height: h, data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => [r, g, b, 255][i % 4] as number),
});
const gradient = (w: number, h: number, reverse = false): Rgba => ({
  width: w, height: h,
  data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => {
    if (i % 4 === 3) return 255;
    const x = Math.floor(i / 4) % w;
    const v = Math.round((255 * (reverse ? w - 1 - x : x)) / (w - 1));
    return v;
  }),
});

describe('resizeRgba', () => {
  it('trung bình theo diện tích', () => {
    const src: Rgba = { width: 2, height: 2, data: Uint8ClampedArray.from([0, 0, 0, 255, 100, 100, 100, 255, 200, 200, 200, 255, 100, 100, 100, 255]) };
    const r = resizeRgba(src, 1, 1);
    expect(Array.from(r.data)).toEqual([100, 100, 100, 255]);
  });
  it('ảnh một màu giữ nguyên màu', () => {
    expect(Array.from(resizeRgba(solid(100, 60, 12, 34, 56), 10, 6).data.slice(0, 4))).toEqual([12, 34, 56, 255]);
  });
  it('không phóng to', () => {
    const r = resizeRgba(solid(4, 4, 1, 2, 3), 100, 100);
    expect([r.width, r.height]).toEqual([4, 4]);
  });
  it('bề rộng không chia hết vẫn đủ kích thước', () => {
    const r = resizeRgba(gradient(1000, 700), 333, 233);
    expect([r.width, r.height]).toEqual([333, 233]);
  });
});

describe('dHash64 / hamming64 (BR-62)', () => {
  it('bản thu nhỏ của cùng ảnh gần nhau', () => {
    const big = gradient(640, 480);
    const small = resizeRgba(big, 160, 120);
    expect(hamming64(dHash64(big), dHash64(small))).toBeLessThanOrEqual(6);
  });
  it('ảnh khác nhau xa nhau', () => {
    expect(hamming64(dHash64(gradient(200, 100)), dHash64(gradient(200, 100, true)))).toBeGreaterThan(40);
  });
  it('kết quả nằm trong khoảng bigint có dấu 64-bit của Postgres', () => {
    const h = dHash64(gradient(200, 100, true));
    expect(h >= -(2n ** 63n) && h < 2n ** 63n).toBe(true);
  });
  it('ảnh nhỏ hơn 9×8 vẫn băm được', () => expect(typeof dHash64(solid(3, 3, 9, 9, 9))).toBe('bigint'));
  it('hamming64', () => {
    expect(hamming64(0n, 0n)).toBe(0);
    expect(hamming64(0n, -1n)).toBe(64);
    expect(hamming64(0b1010n, 0b0110n)).toBe(2);
  });
});

describe('blurhash', () => {
  it('4×3 thành phần → 28 ký tự base83, bắt đầu "L"', () => {
    const h = encodeBlurhash(gradient(64, 48));
    expect(h).toHaveLength(28);
    expect(h[0]).toBe('L');
    expect(h).toMatch(/^[0-9A-Za-z#$%*+,\-.:;=?@[\]^_{|}~]+$/);
  });
  it('ảnh một màu: thành phần DC đúng màu, độc lập độ phân giải', () => {
    const a = encodeBlurhash(solid(32, 32, 255, 255, 255));
    const b = encodeBlurhash(solid(96, 64, 255, 255, 255));
    expect(a.slice(2, 6)).toBe(b.slice(2, 6));
    expect(a.slice(2, 6)).not.toBe(encodeBlurhash(solid(32, 32, 0, 0, 0)).slice(2, 6));
  });
  it('khác ảnh → khác hash; ổn định giữa các lần chạy', () => {
    expect(encodeBlurhash(gradient(64, 48))).toBe(encodeBlurhash(gradient(64, 48)));
    expect(encodeBlurhash(gradient(64, 48))).not.toBe(encodeBlurhash(gradient(64, 48, true)));
  });
  it('số thành phần ngoài 1..9 bị từ chối', () => expect(() => encodeBlurhash(solid(4, 4, 0, 0, 0), 10, 3)).toThrow('INVALID_COMPONENTS'));
});

describe('kiểm "không còn metadata" (BR-58)', () => {
  it('webp sạch', () => {
    const clean = riff(['VP8 ', [1, 2, 3, 4]]);
    expect(webpMetadataChunks(clean)).toEqual([]);
    expect(containsEmbeddedMetadata(clean)).toBe(false);
  });
  it('webp còn EXIF/XMP/ICCP bị phát hiện', () => {
    expect(webpMetadataChunks(riff(['VP8X', new Array(10).fill(0)], ['EXIF', [1, 2]], ['VP8 ', [1]]))).toEqual(['EXIF']);
    expect(webpMetadataChunks(riff(['ICCP', [1, 2]], ['XMP ', [1]]))).toEqual(['ICCP', 'XMP']);
  });
  it('jpeg có APP1 và png có eXIf/tEXt bị phát hiện', () => {
    expect(containsEmbeddedMetadata(jpegWithExif(1))).toBe(true);
    expect(containsEmbeddedMetadata(pngWith(ihdr(2, 2), ['tEXt', [65, 0, 66]], ['IDAT', [0]], ['IEND', []]))).toBe(true);
    expect(containsEmbeddedMetadata(pngWith(ihdr(2, 2), ['IDAT', [0]], ['IEND', []]))).toBe(false);
  });
  it('không phải webp → NOT_WEBP', () => expect(webpMetadataChunks(bytes('nope'))).toEqual(['NOT_WEBP']));
});
