import 'server-only';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { getOpsDeps } from './deps';
import { authorizeOperator } from './guard';
import type { Aal, Operator, OpsDeps, OpsRole } from './types';

/**
 * Kiểm quyền cho trang vận hành (cùng authorizeOperator với API). Không phiên → /ops/login; chưa aal2 → /ops/mfa;
 * không phải operator / thiếu vai trò → /ops/khong-co-quyen; sai host → 404.
 */
export async function guardPage(
  opts: { minRole?: OpsRole; minAal?: Aal } = {},
): Promise<{ operator: Operator; deps: OpsDeps }> {
  const deps = await getOpsDeps();
  const host = (await headers()).get('host');
  const g = await authorizeOperator(deps, {
    host,
    ...(opts.minRole ? { minRole: opts.minRole } : {}),
    ...(opts.minAal ? { minAal: opts.minAal } : {}),
  });
  if (g.ok) return { operator: g.operator, deps };
  if (g.status === 404) notFound();
  if (g.code === 'UNAUTHENTICATED') redirect('/ops/login');
  if (g.code === 'MFA_REQUIRED') redirect('/ops/mfa');
  redirect('/ops/khong-co-quyen');
}
