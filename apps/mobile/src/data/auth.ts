import { useSyncExternalStore } from 'react';
import { dataSource } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { createMockAuth } from './auth-mock';
import { createSupabaseAuth } from './auth-supabase';
import type { AuthService, AuthState } from './auth-types';

export type { AuthError, AuthResult, AuthState, AuthUser } from './auth-types';

const mockAuth = createMockAuth();

/** Dịch vụ đăng nhập theo EXPO_PUBLIC_DATA_SOURCE (mock mặc định). */
export const auth: AuthService =
  dataSource === 'supabase' ? createSupabaseAuth(supabase) : mockAuth;

export function useAuth(): AuthState {
  return useSyncExternalStore(auth.subscribe, auth.getState);
}

/** Chỉ dùng trong test. */
export const resetMockAuth = () => mockAuth.reset();
