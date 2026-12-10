/**
 * Chuẩn hoá số điện thoại về E.164.
 * - Việt Nam: chỉ nhận số di động 10 số (0[35789]xxxxxxxx), các dạng 0…, 84…, +84….
 * - Nước ngoài: phải bắt đầu bằng "+" và mã nước khác 84, 8–15 chữ số.
 * Trả về null nếu không hợp lệ.
 */
const VN_MOBILE_NATIONAL = /^[35789]\d{8}$/;
const E164 = /^\+[1-9]\d{7,14}$/;

export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/[\s.\-()]/g, '').replace(/^\+/, '');
  if (!/^\d+$/.test(digits)) return null;

  let national: string | null = null;
  if (digits.startsWith('84') && (hasPlus || digits.length === 11)) {
    national = digits.slice(2);
  } else if (!hasPlus && digits.startsWith('0')) {
    national = digits.slice(1);
  }

  if (national !== null) {
    return VN_MOBILE_NATIONAL.test(national) ? `+84${national}` : null;
  }
  if (hasPlus) {
    const e164 = `+${digits}`;
    return E164.test(e164) ? e164 : null;
  }
  return null;
}

/** +84901234567 → "0901 234 567"; số nước ngoài giữ nguyên. */
export function formatPhoneVn(e164: string): string {
  const m = /^\+84(\d{3})(\d{3})(\d{3})$/.exec(e164);
  if (!m) return e164;
  return `0${m[1]} ${m[2]} ${m[3]}`;
}

/** Link mở chat Zalo theo số điện thoại (chỉ số Việt Nam). */
export function zaloLink(e164: string): string | null {
  const m = /^\+84(\d{9})$/.exec(e164);
  return m ? `https://zalo.me/0${m[1]}` : null;
}
