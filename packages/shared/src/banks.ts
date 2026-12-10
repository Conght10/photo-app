import { z } from 'zod';

/**
 * Danh sách ngân hàng hỗ trợ VietQR (BIN 6 số).
 * ⚠️ Phải đối chiếu với danh sách chính thức của NAPAS trước khi phát hành (docs/06-vietqr.md).
 */
export type Bank = {
  readonly bin: string;
  readonly shortName: string;
  readonly name: string;
};

export const BANKS: readonly Bank[] = [
  { bin: '970436', shortName: 'Vietcombank', name: 'Ngân hàng TMCP Ngoại thương Việt Nam' },
  { bin: '970415', shortName: 'VietinBank', name: 'Ngân hàng TMCP Công thương Việt Nam' },
  { bin: '970418', shortName: 'BIDV', name: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam' },
  {
    bin: '970405',
    shortName: 'Agribank',
    name: 'Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam',
  },
  { bin: '970407', shortName: 'Techcombank', name: 'Ngân hàng TMCP Kỹ thương Việt Nam' },
  { bin: '970422', shortName: 'MB', name: 'Ngân hàng TMCP Quân đội' },
  { bin: '970416', shortName: 'ACB', name: 'Ngân hàng TMCP Á Châu' },
  { bin: '970432', shortName: 'VPBank', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng' },
  { bin: '970423', shortName: 'TPBank', name: 'Ngân hàng TMCP Tiên Phong' },
  { bin: '970403', shortName: 'Sacombank', name: 'Ngân hàng TMCP Sài Gòn Thương Tín' },
  { bin: '970441', shortName: 'VIB', name: 'Ngân hàng TMCP Quốc tế Việt Nam' },
  { bin: '970443', shortName: 'SHB', name: 'Ngân hàng TMCP Sài Gòn - Hà Nội' },
  { bin: '970437', shortName: 'HDBank', name: 'Ngân hàng TMCP Phát triển TP.HCM' },
  { bin: '970448', shortName: 'OCB', name: 'Ngân hàng TMCP Phương Đông' },
  { bin: '970426', shortName: 'MSB', name: 'Ngân hàng TMCP Hàng Hải Việt Nam' },
  { bin: '970440', shortName: 'SeABank', name: 'Ngân hàng TMCP Đông Nam Á' },
  { bin: '970431', shortName: 'Eximbank', name: 'Ngân hàng TMCP Xuất Nhập khẩu Việt Nam' },
  { bin: '970449', shortName: 'LPBank', name: 'Ngân hàng TMCP Lộc Phát Việt Nam' },
  { bin: '970428', shortName: 'Nam A Bank', name: 'Ngân hàng TMCP Nam Á' },
];

const BY_BIN = new Map(BANKS.map((b) => [b.bin, b]));

export function findBank(bin: string): Bank | undefined {
  return BY_BIN.get(bin);
}

/** Tên chủ TK như ngân hàng in: bỏ dấu, viết hoa, chỉ [A-Z0-9 ], tối đa 50 ký tự (khớp check DB). */
export function normalizeAccountName(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50)
    .trim();
}

/** Input đổi tài khoản nhận cọc (RPC owner_update_bank). */
export const bankAccountSchema = z.object({
  bin: z.string().refine((bin) => BY_BIN.has(bin), 'Ngân hàng không hợp lệ'),
  accountNo: z.string().regex(/^[0-9]{4,19}$/),
  accountName: z.string().regex(/^[A-Z0-9 ]{1,50}$/),
});

export type BankAccountInput = z.infer<typeof bankAccountSchema>;
