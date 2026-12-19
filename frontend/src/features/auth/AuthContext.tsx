import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { appConfig } from '@/app/config/appConfig'
import { setRefreshHandler } from '@/lib/api/client'
import { ApiError, toApiError } from '@/lib/api/errors'
import { AuthContext, type AuthContextValue, type AuthState } from './authContext'
import { authApi, refreshAccessToken } from './authService'
import {
  hasAnyRole as checkAnyRole,
  hasRole as checkRole,
} from './permissions'
import { tokenStore } from './tokenStore'
import type { AuthUser, LoginCredentials } from './types'

const initialState: AuthState = appConfig.authBootstrap
  ? { status: 'loading', user: null, error: null }
  : { status: 'unauthenticated', user: null, error: null }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(initialState)
  const hasBootstrapped = useRef(false)
  const queryClient = useQueryClient()

  const establishSession = useCallback((access: string, user: AuthUser) => {
    tokenStore.set(access)
    setState({ status: 'authenticated', user, error: null })
  }, [])

  const clearSession = useCallback((error: ApiError | null = null) => {
    tokenStore.clear()
    queryClient.clear()
    setState({ status: 'unauthenticated', user: null, error })
  }, [queryClient])

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      try {
        const result = await authApi.login(credentials)
        establishSession(result.access, result.user)
        return result.user
      } catch (error) {
        const apiError = toApiError(error)
        setState((previous) => ({ ...previous, error: apiError }))
        throw apiError
      }
    },
    [establishSession],
  )

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
      clearSession()
    } catch (error) {
      const apiError = toApiError(error)
      clearSession(apiError)
      throw apiError
    }
  }, [clearSession])

  const refreshSession = useCallback(async () => {
    try {
      const access = await refreshAccessToken()
      const user = await authApi.me()
      establishSession(access, user)
      return user
    } catch (error) {
      const apiError = toApiError(error)
      clearSession(apiError)
      throw apiError
    }
  }, [clearSession, establishSession])

  useEffect(() => {
    setRefreshHandler(async () => {
      try {
        return await refreshAccessToken()
      } catch {
        clearSession()
        return null
      }
    })

    return () => {
      setRefreshHandler(null)
    }
  }, [clearSession])

  useEffect(() => {
    if (!appConfig.authBootstrap || hasBootstrapped.current) {
      return
    }

    hasBootstrapped.current = true

    void refreshSession().catch(() => {
      clearSession()
    })
  }, [clearSession, refreshSession])

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      login,
      logout,
      refreshSession,
      hasRole: (role) => checkRole(state.user?.roles, role),
      hasAnyRole: (roles) => checkAnyRole(state.user?.roles, roles),
    }),
    [state, login, logout, refreshSession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
