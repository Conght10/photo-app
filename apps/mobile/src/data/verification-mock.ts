import { failure } from './media-result';
import type { Verification, VerificationRepository } from './verification-types';
const seed: Verification = { id: null, status: 'not_started', rejectCode: null, declaredName: '', docFrontPath: null, selfiePath: null, verificationCode: null, codeExpiresAt: null, transferClaimedAt: null };
export function createMockVerificationRepository(initial: Verification = seed) {
 let value = { ...initial };
 const repo: VerificationRepository = {
  get: async () => ({ ok: true, value: { ...value } }),
  start: async () => { if (['draft','pending'].includes(value.status)) return failure('ALREADY_EXISTS'); value = { ...seed, id: `verification-${Date.now()}`, status: 'draft', verificationCode: '483921', codeExpiresAt: new Date(Date.now()+86400000).toISOString() }; return { ok: true, value: { ...value } }; },
  uploadDocument: async (kind) => { if (value.status !== 'draft' || !value.id) return failure('INVALID_TRANSITION'); const path = `mock/${value.id}/${kind}.jpg`; value = { ...value, [kind === 'doc_front' ? 'docFrontPath' : 'selfiePath']: path }; return { ok: true, value: { path } }; },
  submit: async (id, declaredName) => { if (id !== value.id || !value.docFrontPath || !value.selfiePath || !declaredName.trim()) return failure('VALIDATION'); value = { ...value, declaredName: declaredName.trim(), status: 'pending' }; return { ok: true, value: undefined }; },
  cancel: async (id) => { if (id !== value.id || value.status !== 'draft') return failure('INVALID_TRANSITION'); value = { ...seed, status: 'expired' }; return { ok: true, value: undefined }; },
  markTransfer: async (id) => { if (id !== value.id || value.status !== 'pending') return failure('INVALID_TRANSITION'); value = { ...value, transferClaimedAt: new Date().toISOString() }; return { ok: true, value: undefined }; },
 };
 return { repo, reset: (next: Verification = seed) => { value = { ...next }; } };
}
