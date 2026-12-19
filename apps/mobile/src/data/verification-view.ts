import type { VerificationStatus } from './verification-types';
export type VerificationViewState = 'unstarted' | 'draft' | 'pending' | 'verified' | 'resubmit' | 'expired';
export function verificationViewOf(status: VerificationStatus): { state: VerificationViewState; action: boolean } {
 const state: Record<VerificationStatus, VerificationViewState> = { not_started: 'unstarted', draft: 'draft', pending: 'pending', approved: 'verified', rejected: 'resubmit', needs_recheck: 'resubmit', revoked: 'resubmit', expired: 'expired' };
 return { state: state[status], action: ['not_started','draft','rejected','needs_recheck','revoked','expired'].includes(status) };
}
