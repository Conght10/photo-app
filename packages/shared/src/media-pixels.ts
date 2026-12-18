/**
 * Xử lý ảnh thuần (không phụ thuộc wasm/Deno/React): nhận diện định dạng bằng magic bytes, đọc kích thước từ header,
 * đọc hướng EXIF, xoay/lật pixel, thu nhỏ, dHash (BR-62), blurhash, và kiểm WebP đầu ra không còn metadata (BR-58).
 * Edge Function `media-process` nối với codec wasm (giải mã/mã hoá) rồi gọi các hàm này; mọi thứ ở đây chạy được ở Node/Deno.
 */

export type Rgba = { data: Uint8ClampedArray | Uint8Array; width: number; height: number };
export type ImageFormat = 'jpeg' | 'png' | 'webp';

export const FORMAT_MIME: Record<ImageFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const ascii = (b: Uint8Array, off: number, len: number): string => {
  let s = '';
  for (let i = 0; i < len; i++) s += String.fromCharCode(b[off + i] ?? 0);
  return s;
};
const u16be = (b: Uint8Array, o: number): number => ((b[o] ?? 0) << 8) | (b[o + 1] ?? 0);
const u32be = (b: Uint8Array, o: number): number =>
  (((b[o] ?? 0) << 24) | ((b[o + 1] ?? 0) << 16) | ((b[o + 2] ?? 0) << 8) | (b[o + 3] ?? 0)) >>> 0;
const u32le = (b: Uint8Array, o: number): number =>
  ((b[o] ?? 0) | ((b[o + 1] ?? 0) << 8) | ((b[o + 2] ?? 0) << 16) | ((b[o + 3] ?? 0) << 24)) >>> 0;

/** Nhận diện bằng magic bytes (không tin phần mở rộng hay mime khai báo). */
export function sniffImageFormat(b: Uint8Array): ImageFormat | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 3) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a)
    return 'png';
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
  return null;
}

type RiffChunk = { fourcc: string; start: number; size: number };

function* riffChunks(b: Uint8Array): Generator<RiffChunk> {
  let o = 12;
  while (o + 8 <= b.length) {
    const size = u32le(b, o + 4);
    yield { fourcc: ascii(b, o, 4), start: o + 8, size };
    o += 8 + size + (size & 1);
  }
}

/** Ảnh động (từ chối GIF/WebP động/APNG): WebP có cờ animation hoặc chunk ANIM/ANMF; PNG có chunk acTL. */
export function isAnimatedImage(b: Uint8Array, format: ImageFormat): boolean {
  if (format === 'webp') {
    for (const c of riffChunks(b)) {
      if (c.fourcc === 'ANIM' || c.fourcc === 'ANMF') return true;
      if (c.fourcc === 'VP8X' && ((b[c.start] ?? 0) & 0x02) !== 0) return true;
    }
    return false;
  }
  if (format === 'png') {
    let o = 8;
    while (o + 8 <= b.length) {
      const len = u32be(b, o);
      const type = ascii(b, o + 4, 4);
      if (type === 'acTL') return true;
      if (type === 'IDAT') return false; // acTL luôn đứng trước IDAT
      o += 12 + len;
    }
  }
  return false;
}

/** Đọc rộng × cao từ header, không giải mã (để từ chối ảnh quá lớn trước khi tốn bộ nhớ). */
export function readImageSize(b: Uint8Array, format: ImageFormat): { width: number; height: number } | null {
  if (format === 'png') {
    if (b.length < 24 || ascii(b, 12, 4) !== 'IHDR') return null;
    return { width: u32be(b, 16), height: u32be(b, 20) };
  }
  if (format === 'jpeg') {
    let o = 2;
    while (o + 4 <= b.length) {
      if (b[o] !== 0xff) return null;
      const marker = b[o + 1] ?? 0;
      if (marker === 0xff) {
        o += 1;
        continue;
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        o += 2;
        continue;
      }
      const len = u16be(b, o + 2);
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) return { height: u16be(b, o + 5), width: u16be(b, o + 7) };
      o += 2 + len;
    }
    return null;
  }
  for (const c of riffChunks(b)) {
    if (c.fourcc === 'VP8X') {
      const w = 1 + ((b[c.start + 4] ?? 0) | ((b[c.start + 5] ?? 0) << 8) | ((b[c.start + 6] ?? 0) << 16));
      const h = 1 + ((b[c.start + 7] ?? 0) | ((b[c.start + 8] ?? 0) << 8) | ((b[c.start + 9] ?? 0) << 16));
      return { width: w, height: h };
    }
    if (c.fourcc === 'VP8L') {
      const v = u32le(b, c.start + 1);
      return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 };
    }
    if (c.fourcc === 'VP8 ') {
      return { width: ((b[c.start + 6] ?? 0) | ((b[c.start + 7] ?? 0) << 8)) & 0x3fff, height: ((b[c.start + 8] ?? 0) | ((b[c.start + 9] ?? 0) << 8)) & 0x3fff };
    }
  }
  return null;
}

// ---------------------------------------------------------------- EXIF orientation
/** Đọc tag Orientation (0x0112) từ một khối TIFF (bắt đầu bằng "II"/"MM"). Trả 1..8, hoặc 1 nếu thiếu/lỗi. */
export function parseTiffOrientation(t: Uint8Array): number {
  if (t.length < 8) return 1;
  const le = ascii(t, 0, 2) === 'II';
  if (!le && ascii(t, 0, 2) !== 'MM') return 1;
  const r16 = (o: number): number => (le ? (t[o] ?? 0) | ((t[o + 1] ?? 0) << 8) : u16be(t, o));
  const r32 = (o: number): number => (le ? u32le(t, o) : u32be(t, o));
  if (r16(2) !== 42) return 1;
  const ifd = r32(4);
  if (ifd + 2 > t.length) return 1;
  const n = r16(ifd);
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > t.length) break;
    if (r16(e) === 0x0112) {
      const v = r16(e + 8);
      return v >= 1 && v <= 8 ? v : 1;
    }
  }
  return 1;
}

/** Hướng EXIF của tệp gốc (JPEG APP1, PNG eXIf, WebP EXIF). 1 = bình thường. */
export function readExifOrientation(b: Uint8Array, format: ImageFormat): number {
  if (format === 'jpeg') {
    let o = 2;
    while (o + 4 <= b.length && b[o] === 0xff) {
      const marker = b[o + 1] ?? 0;
      if (marker === 0xda || marker === 0xd9) break;
      const len = u16be(b, o + 2);
      if (marker === 0xe1 && ascii(b, o + 4, 6) === 'Exif\0\0') return parseTiffOrientation(b.subarray(o + 10, o + 2 + len));
      o += 2 + len;
    }
    return 1;
  }
  if (format === 'png') {
    let o = 8;
    while (o + 8 <= b.length) {
      const len = u32be(b, o);
      const type = ascii(b, o + 4, 4);
      if (type === 'eXIf') return parseTiffOrientation(b.subarray(o + 8, o + 8 + len));
      if (type === 'IDAT') break;
      o += 12 + len;
    }
    return 1;
  }
  for (const c of riffChunks(b)) {
    if (c.fourcc === 'EXIF') {
      const s = ascii(b, c.start, 6) === 'Exif\0\0' ? 6 : 0;
      return parseTiffOrientation(b.subarray(c.start + s, c.start + c.size));
    }
  }
  return 1;
}

/** WebP đầu ra có chunk metadata nào không (EXIF, XMP, ICCP)? Dùng làm kiểm "không còn metadata" (BR-58). */
export function webpMetadataChunks(b: Uint8Array): string[] {
  if (sniffImageFormat(b) !== 'webp') return ['NOT_WEBP'];
  const found: string[] = [];
  for (const c of riffChunks(b)) {
    if (c.fourcc === 'EXIF' || c.fourcc === 'XMP ' || c.fourcc === 'ICCP') found.push(c.fourcc.trim());
  }
  return found;
}

/** PNG/JPEG có metadata nhúng không (để test kiểm tra đầu vào giả lập); JPEG: APP1 Exif/XMP, APP13; PNG: eXIf/iTXt/tEXt/zTXt/iCCP. */
export function containsEmbeddedMetadata(b: Uint8Array): boolean {
  const f = sniffImageFormat(b);
  if (f === 'webp') return webpMetadataChunks(b).length > 0;
  if (f === 'png') {
    let o = 8;
    while (o + 8 <= b.length) {
      const len = u32be(b, o);
      const type = ascii(b, o + 4, 4);
      if (['eXIf', 'iTXt', 'tEXt', 'zTXt', 'iCCP'].includes(type)) return true;
      if (type === 'IEND') break;
      o += 12 + len;
    }
    return false;
  }
  if (f === 'jpeg') {
    let o = 2;
    while (o + 4 <= b.length && b[o] === 0xff) {
      const marker = b[o + 1] ?? 0;
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0xe1 || marker === 0xed || marker === 0xe2 || marker === 0xfe) return true;
      o += 2 + u16be(b, o + 2);
    }
  }
  return false;
}

// ---------------------------------------------------------------- pixel
/** Áp hướng EXIF 1..8 để ảnh hiển thị đúng chiều (sau đó không còn tag nào cần giữ). */
export function applyOrientation(img: Rgba, orientation: number): Rgba {
  if (orientation <= 1 || orientation > 8) return { data: img.data, width: img.width, height: img.height };
  const { width: w, height: h } = img;
  const swap = orientation >= 5;
  const nw = swap ? h : w;
  const nh = swap ? w : h;
  const out = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let dx: number;
      let dy: number;
      switch (orientation) {
        case 2: dx = w - 1 - x; dy = y; break; // lật ngang
        case 3: dx = w - 1 - x; dy = h - 1 - y; break; // xoay 180
        case 4: dx = x; dy = h - 1 - y; break; // lật dọc
        case 5: dx = y; dy = x; break; // transpose
        case 6: dx = h - 1 - y; dy = x; break; // xoay 90 CW
        case 7: dx = h - 1 - y; dy = w - 1 - x; break; // transverse
        default: dx = y; dy = w - 1 - x; break; // 8: xoay 90 CCW
      }
      const s = (y * w + x) * 4;
      const d = (dy * nw + dx) * 4;
      out[d] = img.data[s] ?? 0;
      out[d + 1] = img.data[s + 1] ?? 0;
      out[d + 2] = img.data[s + 2] ?? 0;
      out[d + 3] = img.data[s + 3] ?? 255;
    }
  }
  return { data: out, width: nw, height: nh };
}

/** Thu nhỏ bằng trung bình theo diện tích (box filter, tách trục); không phóng to. Alpha được nhân trước khi lấy trung bình. */
export function resizeRgba(img: Rgba, targetWidth: number, targetHeight: number): Rgba {
  const { width: sw, height: sh } = img;
  const tw = Math.max(1, Math.min(targetWidth, sw));
  const th = Math.max(1, Math.min(targetHeight, sh));
  if (tw === sw && th === sh) return { data: img.data, width: sw, height: sh };
  // ngang: sw → tw, lưu float 4 kênh (đã nhân alpha)
  const tmp = new Float32Array(tw * sh * 4);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < tw; x++) {
      const x0 = (x * sw) / tw;
      const x1 = ((x + 1) * sw) / tw;
      let r = 0, g = 0, b = 0, a = 0, wsum = 0;
      for (let sx = Math.floor(x0); sx < Math.ceil(x1) && sx < sw; sx++) {
        const wgt = Math.min(sx + 1, x1) - Math.max(sx, x0);
        const i = (y * sw + sx) * 4;
        const al = (img.data[i + 3] ?? 255) / 255;
        r += (img.data[i] ?? 0) * al * wgt;
        g += (img.data[i + 1] ?? 0) * al * wgt;
        b += (img.data[i + 2] ?? 0) * al * wgt;
        a += al * wgt;
        wsum += wgt;
      }
      const o = (y * tw + x) * 4;
      tmp[o] = r / wsum; tmp[o + 1] = g / wsum; tmp[o + 2] = b / wsum; tmp[o + 3] = a / wsum;
    }
  }
  const out = new Uint8ClampedArray(tw * th * 4);
  for (let y = 0; y < th; y++) {
    const y0 = (y * sh) / th;
    const y1 = ((y + 1) * sh) / th;
    for (let x = 0; x < tw; x++) {
      let r = 0, g = 0, b = 0, a = 0, wsum = 0;
      for (let sy = Math.floor(y0); sy < Math.ceil(y1) && sy < sh; sy++) {
        const wgt = Math.min(sy + 1, y1) - Math.max(sy, y0);
        const i = (sy * tw + x) * 4;
        r += (tmp[i] ?? 0) * wgt; g += (tmp[i + 1] ?? 0) * wgt; b += (tmp[i + 2] ?? 0) * wgt; a += (tmp[i + 3] ?? 0) * wgt;
        wsum += wgt;
      }
      const o = (y * tw + x) * 4;
      const alpha = a / wsum;
      out[o] = alpha > 0 ? r / wsum / alpha : 0;
      out[o + 1] = alpha > 0 ? g / wsum / alpha : 0;
      out[o + 2] = alpha > 0 ? b / wsum / alpha : 0;
      out[o + 3] = Math.round(alpha * 255);
    }
  }
  return { data: out, width: tw, height: th };
}

/** Ghép lên nền trắng (ảnh PNG trong suốt) — WebP đầu ra giữ alpha nên chỉ dùng cho hash/blurhash. */
function luma(data: ArrayLike<number>, i: number): number {
  const a = (data[i + 3] ?? 255) / 255;
  const f = (v: number): number => v * a + 255 * (1 - a);
  return 0.299 * f(data[i] ?? 0) + 0.587 * f(data[i + 1] ?? 0) + 0.114 * f(data[i + 2] ?? 0);
}

/** dHash 64-bit (9×8, so sánh điểm ảnh kề nhau theo hàng) → số nguyên có dấu 64-bit (bigint) để lưu bigint của Postgres. */
export function dHash64(img: Rgba): bigint {
  const s = resizeRgbaExact(img, 9, 8);
  let bits = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const l = luma(s.data, (y * 9 + x) * 4);
      const r = luma(s.data, (y * 9 + x + 1) * 4);
      bits = (bits << 1n) | (l > r ? 1n : 0n);
    }
  }
  return BigInt.asIntN(64, bits);
}

/** Thu/phóng về đúng kích thước (cho hash, kể cả ảnh nhỏ hơn 9×8: lấy mẫu gần nhất). */
function resizeRgbaExact(img: Rgba, tw: number, th: number): Rgba {
  if (img.width >= tw && img.height >= th) return resizeRgba(img, tw, th);
  const out = new Uint8ClampedArray(tw * th * 4);
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const sx = Math.min(img.width - 1, Math.floor(((x + 0.5) * img.width) / tw));
      const sy = Math.min(img.height - 1, Math.floor(((y + 0.5) * img.height) / th));
      for (let c = 0; c < 4; c++) out[(y * tw + x) * 4 + c] = img.data[(sy * img.width + sx) * 4 + c] ?? 0;
    }
  }
  return { data: out, width: tw, height: th };
}

/** Khoảng cách Hamming giữa hai dHash 64-bit. */
export function hamming64(a: bigint, b: bigint): number {
  let x = BigInt.asUintN(64, a ^ b);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

// ---------------------------------------------------------------- blurhash (thuật toán chuẩn, Wolt/BlurHash)
const B83 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';
const enc83 = (value: number, length: number): string => {
  let s = '';
  for (let i = 1; i <= length; i++) s += B83[Math.floor(value / 83 ** (length - i)) % 83];
  return s;
};
const sRGBToLinear = (v: number): number => {
  const x = v / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
const linearToSRGB = (v: number): number => {
  const x = Math.max(0, Math.min(1, v));
  return Math.round((x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055) * 255);
};
const signPow = (v: number, e: number): number => Math.sign(v) * Math.abs(v) ** e;

export function encodeBlurhash(img: Rgba, componentX = 4, componentY = 3): string {
  if (componentX < 1 || componentX > 9 || componentY < 1 || componentY > 9) throw new Error('INVALID_COMPONENTS');
  // chỉ cần ảnh nhỏ: thu về ≤ 32 px mỗi cạnh trước khi lấy thành phần
  const s = resizeRgba(img, Math.min(32, img.width), Math.min(32, Math.round((32 * img.height) / Math.max(img.width, 1)) || 1));
  const { width, height } = s;
  const factors: [number, number, number][] = [];
  for (let j = 0; j < componentY; j++) {
    for (let i = 0; i < componentX; i++) {
      const norm = i === 0 && j === 0 ? 1 : 2;
      let r = 0, g = 0, b = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const basis = norm * Math.cos((Math.PI * i * x) / width) * Math.cos((Math.PI * j * y) / height);
          const p = (y * width + x) * 4;
          const al = (s.data[p + 3] ?? 255) / 255;
          r += basis * sRGBToLinear((s.data[p] ?? 0) * al + 255 * (1 - al));
          g += basis * sRGBToLinear((s.data[p + 1] ?? 0) * al + 255 * (1 - al));
          b += basis * sRGBToLinear((s.data[p + 2] ?? 0) * al + 255 * (1 - al));
        }
      }
      const scale = 1 / (width * height);
      factors.push([r * scale, g * scale, b * scale]);
    }
  }
  const dc = factors[0] as [number, number, number];
  const ac = factors.slice(1);
  let hash = enc83(componentX - 1 + (componentY - 1) * 9, 1);
  let maxValue = 1;
  if (ac.length > 0) {
    const actualMax = Math.max(...ac.map((f) => Math.max(Math.abs(f[0]), Math.abs(f[1]), Math.abs(f[2]))));
    const quantised = Math.max(0, Math.min(82, Math.floor(actualMax * 166 - 0.5)));
    maxValue = (quantised + 1) / 166;
    hash += enc83(quantised, 1);
  } else {
    hash += enc83(0, 1);
  }
  hash += enc83((linearToSRGB(dc[0]) << 16) + (linearToSRGB(dc[1]) << 8) + linearToSRGB(dc[2]), 4);
  for (const f of ac) {
    const q = (v: number): number => Math.max(0, Math.min(18, Math.floor(signPow(v / maxValue, 0.5) * 9 + 9.5)));
    hash += enc83(q(f[0]) * 19 * 19 + q(f[1]) * 19 + q(f[2]), 2);
  }
  return hash;
}
