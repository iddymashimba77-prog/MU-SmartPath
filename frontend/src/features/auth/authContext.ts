import { createContext } from 'react'
import type { ApiError } from '@/lib/api/errors'
import type { AuthUser, LoginCredentials, RoleCode } from './types'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

export interface AuthState {
  status: AuthStatus
  user: AuthUser | null
  error: ApiError | null
}

export interface AuthContextValue extends AuthState {
  login: (credentials: LoginCredentials) => Promise<AuthUser>
  logout: () => Promise<void>
  refreshSession: () => Promise<AuthUser>
  hasRole: (role: RoleCode) => boolean
  hasAnyRole: (roles: readonly RoleCode[]) => boolean
}

export const AuthContext = createContext<AuthContextValue | null>(null)
