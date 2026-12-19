import { dataSource } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { createMockVerificationRepository } from './verification-mock';
import { createSupabaseVerificationRepository } from './verification-supabase';
import type { VerificationRepository } from './verification-types';

const mock = createMockVerificationRepository();
let override: VerificationRepository | null = null;
let live: VerificationRepository | null = null;

export { createSupabaseVerificationRepository };
/** Mock hoặc Supabase theo EXPO_PUBLIC_DATA_SOURCE (như các repository khác). */
export const verificationRepo = (): VerificationRepository => {
  if (override) return override;
  if (dataSource !== 'supabase') return mock.repo;
  live ??= createSupabaseVerificationRepository(supabase());
  return live;
};
export const setVerificationRepository = (repo: VerificationRepository): void => { override = repo; };
export const verificationMock = mock;
