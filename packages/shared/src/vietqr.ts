import { z } from 'zod';
import { AppError } from './errors';

/**
 * Sinh payload VietQR (EMVCo/NAPAS) cục bộ. Đặc tả: docs/06-vietqr.md.
 * CHƯA kiểm chứng với app ngân hàng thật — xem bảng kiểm thử thực tế trong docs.
 */

export const NAPAS_GUID = 'A000000727';
export const SERVICE_TO_ACCOUNT = 'QRIBFTTA';
export const ADD_INFO_MAX_LENGTH = 25;

export const vietQrInputSchema = z.object({
  bankBin: z.string().regex(/^\d{6}$/),
  accountNo: z.string().regex(/^\d{4,19}$/),
  amountVnd: z.number().int().positive().max(9_999_999_999_999),
  addInfo: z
    .string()
    .min(1)
    .max(ADD_INFO_MAX_LENGTH)
    .regex(/^[A-Z0-9 ]+$/),
});

export type VietQrInput = z.infer<typeof vietQrInputSchema>;

/** CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF, không reflect, không xorout. */
export function crc16(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function tlv(id: string, value: string): string {
  if (!/^\d{2}$/.test(id)) throw new AppError('VALIDATION', `invalid TLV id ${id}`);
  if (value.length === 0 || value.length > 99) {
    throw new AppError('VALIDATION', `TLV ${id} length must be 1..99`);
  }
  return `${id}${value.length.toString().padStart(2, '0')}${value}`;
}

/** Bỏ dấu tiếng Việt, viết hoa, chỉ giữ [A-Z0-9 ], gộp khoảng trắng, cắt 25 ký tự. */
export function sanitizeAddInfo(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, ADD_INFO_MAX_LENGTH)
    .trim();
}

export function buildVietQrPayload(input: VietQrInput): string {
  const parsed = vietQrInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(
      'VALIDATION',
      `invalid VietQR input: ${parsed.error.issues[0]?.path.join('.')}`,
    );
  }
  const { bankBin, accountNo, amountVnd, addInfo } = parsed.data;

  const beneficiary = tlv('00', bankBin) + tlv('01', accountNo);
  const merchantAccount =
    tlv('00', NAPAS_GUID) + tlv('01', beneficiary) + tlv('02', SERVICE_TO_ACCOUNT);

  const body =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('38', merchantAccount) +
    tlv('53', '704') +
    tlv('54', amountVnd.toString()) +
    tlv('58', 'VN') +
    tlv('62', tlv('08', addInfo)) +
    '6304';

  return body + crc16(body);
}
