import { dataSource } from '@/lib/env';
import { failure, type MediaResult } from './media-result';
import { createMockOwnerReviewsRepository } from './owner-reviews-mock';
import type { OwnerReviewsRepository, ReviewSnapshot } from './owner-reviews-types';
const mock = createMockOwnerReviewsRepository(); const unimplemented = <T>(): MediaResult<T> => failure('NETWORK', 'NOT_IMPLEMENTED');
export const createSupabaseOwnerReviewsRepository = (): OwnerReviewsRepository => ({ list: async () => unimplemented<ReviewSnapshot>(), reply: async () => unimplemented(), report: async () => unimplemented() });
let override: OwnerReviewsRepository | null = null; let live: OwnerReviewsRepository | null = null;
export const ownerReviewsRepo = (): OwnerReviewsRepository => { if (override) return override; if (dataSource !== 'supabase') return mock.repo; live ??= createSupabaseOwnerReviewsRepository(); return live; };
export const setOwnerReviewsRepository = (repo: OwnerReviewsRepository): void => { override = repo; }; export const ownerReviewsMock = mock;

