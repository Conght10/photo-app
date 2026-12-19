import { dataSource } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { createMockOwnerReviewsRepository } from './owner-reviews-mock';
import { createSupabaseOwnerReviewsRepository } from './owner-reviews-supabase';
import type { OwnerReviewsRepository } from './owner-reviews-types';

const mock = createMockOwnerReviewsRepository();
let override: OwnerReviewsRepository | null = null;
let live: OwnerReviewsRepository | null = null;

export { createSupabaseOwnerReviewsRepository };
/** Mock hoặc Supabase theo EXPO_PUBLIC_DATA_SOURCE (như các repository khác). */
export const ownerReviewsRepo = (): OwnerReviewsRepository => {
  if (override) return override;
  if (dataSource !== 'supabase') return mock.repo;
  live ??= createSupabaseOwnerReviewsRepository(supabase());
  return live;
};
export const setOwnerReviewsRepository = (repo: OwnerReviewsRepository): void => { override = repo; };
export const ownerReviewsMock = mock;
