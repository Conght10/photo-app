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
import {
  actionApplyHandler,
  actionRevokeHandler,
  evidenceHandler,
  reportResolveHandler,
  reportsListHandler,
  reviewActionHandler,
  suspensionHandler,
  verificationDecisionHandler,
  verificationFileHandler,
  verificationRevokeHandler,
  verificationsListHandler,
} from './handlers-trust';

export * from './handlers-admin';
export * from './handlers-auth';
export * from './handlers-media';
export * from './handlers-trust';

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
  verificationsListHandler,
  verificationFileHandler,
  verificationDecisionHandler,
  verificationRevokeHandler,
  reportsListHandler,
  reportResolveHandler,
  actionApplyHandler,
  actionRevokeHandler,
  reviewActionHandler,
  suspensionHandler,
  evidenceHandler,
];
export const ANONYMOUS_HANDLERS = [loginHandler, logoutHandler];
