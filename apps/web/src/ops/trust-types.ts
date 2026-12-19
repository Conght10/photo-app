import { adminReportsListSchema, adminVerificationsListSchema } from '@shotbook/shared';
import { z } from 'zod';

export { adminReportsListSchema, adminVerificationsListSchema };
export type { AdminReport, AdminVerificationItem } from '@shotbook/shared';

export const verificationPathsSchema = z.object({
  frontPath: z.string().min(1),
  selfiePath: z.string().min(1),
  verificationCode: z.string().optional(),
});

export const statusResultSchema = z.object({ status: z.string() });
export const actionResultSchema = z.object({
  actionId: z.number().optional(),
  duplicate: z.boolean().optional(),
});
export const okOnlySchema = z.object({});

/** Bằng chứng booking đã che SĐT/tên ở RPC; chỉ chuyển tiếp nguyên cấu trúc cho người vận hành. */
export const evidenceResultSchema = z.object({ evidence: z.record(z.string(), z.unknown()) });

export type VerificationFiles = {
  front: string;
  selfie: string;
  verificationCode?: string;
  expiresIn: number;
};
