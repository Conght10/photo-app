import { dataSource } from '@/lib/env';
import { failure, type MediaResult } from './media-result';
import { createMockVerificationRepository } from './verification-mock';
import type { Verification, VerificationRepository } from './verification-types';
const mock = createMockVerificationRepository(); const unimplemented = <T>(): MediaResult<T> => failure('NETWORK', 'NOT_IMPLEMENTED');
export const createSupabaseVerificationRepository = (): VerificationRepository => ({ get: async () => unimplemented<Verification>(), start: async () => unimplemented<Verification>(), uploadDocument: async () => unimplemented<{path:string}>(), submit: async () => unimplemented(), cancel: async () => unimplemented(), markTransfer: async () => unimplemented() });
let override: VerificationRepository | null = null; let live: VerificationRepository | null = null;
export const verificationRepo = (): VerificationRepository => { if (override) return override; if (dataSource !== 'supabase') return mock.repo; live ??= createSupabaseVerificationRepository(); return live; };
export const setVerificationRepository = (repo: VerificationRepository): void => { override = repo; }; export const verificationMock = mock;
