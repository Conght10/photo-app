import { auditListHandler, catalogListHandler, catalogUpsertHandler } from './handlers-admin';
import { loginHandler, logoutHandler, mfaEnrollHandler, mfaVerifyHandler } from './handlers-auth';
import {
  appealDecisionHandler,
  appealsHandler,
  claimHandler,
  mediaBatchHandler,
  mediaDecisionHandler,
  mediaDetailHandler,
  mediaPreviewHandler,
  queueHandler,
} from './handlers-media';

export * from './handlers-admin';
export * from './handlers-auth';
export * from './handlers-media';

/** Mọi handler cần operator + aal (không gồm login/logout). Test 401/403 duyệt qua danh sách này. */
export const OPERATOR_HANDLERS = [
  mfaEnrollHandler,
  mfaVerifyHandler,
  queueHandler,
  mediaDetailHandler,
  mediaPreviewHandler,
  mediaDecisionHandler,
  mediaBatchHandler,
  claimHandler,
  appealsHandler,
  appealDecisionHandler,
  catalogListHandler,
  catalogUpsertHandler,
  auditListHandler,
];
export const ANONYMOUS_HANDLERS = [loginHandler, logoutHandler];
