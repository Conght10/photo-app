import { dataSource } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { createMockPortfolioRepository } from './portfolio-mock';
import { createSupabasePortfolioRepository } from './portfolio-repository';
import type { PortfolioRepository } from './portfolio-types';
import { createMockPublicProfileRepository } from './public-profile-mock';
import { createSupabasePublicProfileRepository } from './public-profile-repository';
import type { PublicProfileRepository } from './public-profile-types';

/** Điểm vào cho M11/M12: mock hoặc Supabase theo EXPO_PUBLIC_DATA_SOURCE (như ownerStore). */
export const mockPortfolio = createMockPortfolioRepository();
export const mockPublicProfile = createMockPublicProfileRepository();

let portfolio: PortfolioRepository | null = null;
let profile: PublicProfileRepository | null = null;

export const portfolioRepo = (): PortfolioRepository =>
  (portfolio ??=
    dataSource === 'supabase' ? createSupabasePortfolioRepository(supabase()) : mockPortfolio.repo);

export const publicProfileRepo = (): PublicProfileRepository =>
  (profile ??=
    dataSource === 'supabase'
      ? createSupabasePublicProfileRepository(supabase())
      : mockPublicProfile.repo);
