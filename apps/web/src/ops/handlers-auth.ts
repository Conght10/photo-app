import { readJsonBody } from '../server/http';
import { failureResponse, jsonOf, opsOk } from './result';
import type { AnonymousHandlerDef, OpsHandlerDef } from './route-factory';
import { loginBodySchema, mfaVerifyBodySchema } from './schemas';

const validation = () => failureResponse(400, 'VALIDATION');

/** POST /api/ops/auth/login — email + mật khẩu (bước 1). Người không phải operator bị đăng xuất ngay và nhận cùng lỗi như sai mật khẩu. */
export const loginHandler: AnonymousHandlerDef<Record<string, never>> = {
  name: 'auth.login',
  async run({ request, deps }) {
    const body = loginBodySchema.safeParse(await readJsonBody(request));
    if (!body.success) return validation();
    const session = await deps.auth.signIn(body.data.email, body.data.password);
    if (!session) return failureResponse(401, 'INVALID_CREDENTIALS');
    const role = await deps.rpc('admin_get_operator_role', { p_user_id: session.uid });
    if (role !== 'moderator' && role !== 'admin') {
      await deps.auth.signOut();
      return failureResponse(401, 'INVALID_CREDENTIALS');
    }
    return jsonOf(opsOk({ next: '/ops/mfa' }));
  },
};

export const logoutHandler: AnonymousHandlerDef<Record<string, never>> = {
  name: 'auth.logout',
  async run({ deps }) {
    await deps.auth.signOut();
    return jsonOf(opsOk({ ok: true }));
  },
};

/** POST /api/ops/auth/mfa/enroll — chỉ khi chưa có factor TOTP đã xác minh (mật khẩu đơn lẻ không thêm được TOTP của kẻ tấn công). */
export const mfaEnrollHandler: OpsHandlerDef<Record<string, never>> = {
  name: 'auth.mfa.enroll',
  minAal: 'aal1',
  async run({ deps }) {
    if (await deps.auth.verifiedTotpFactorId()) return failureResponse(409, 'ALREADY_ENROLLED');
    const enrollment = await deps.auth.enrollTotp();
    if (!enrollment) return failureResponse(500, 'INTERNAL');
    return jsonOf(opsOk(enrollment));
  },
};

/** POST /api/ops/auth/mfa/verify — xác minh TOTP lần đầu (kết thúc thiết lập) hoặc mỗi lần đăng nhập; thành công → phiên aal2. */
export const mfaVerifyHandler: OpsHandlerDef<Record<string, never>> = {
  name: 'auth.mfa.verify',
  minAal: 'aal1',
  async run({ request, deps }) {
    const body = mfaVerifyBodySchema.safeParse(await readJsonBody(request));
    if (!body.success) return validation();
    if (!(await deps.auth.verifyTotp(body.data.factorId, body.data.code)))
      return failureResponse(400, 'INVALID_CODE');
    return jsonOf(opsOk({ next: '/ops/media' }));
  },
};
