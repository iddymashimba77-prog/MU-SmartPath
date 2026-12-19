import { apiClient } from '@/lib/api/client'
import { endpoints } from '@/lib/api/endpoints'
import { tokenStore } from './tokenStore'
import {
  loginResponseSchema,
  messageResponseSchema,
  refreshResponseSchema,
  userSchema,
  type AuthUser,
  type LoginCredentials,
  type LoginResponse,
  type RefreshResponse,
} from './types'

export const authApi = {
  async login(credentials: LoginCredentials): Promise<LoginResponse> {
    const { data } = await apiClient.post(endpoints.auth.login, credentials, {
      skipAuth: true,
      skipAuthRefresh: true,
    })
    return loginResponseSchema.parse(data)
  },

  async refresh(): Promise<RefreshResponse> {
    const { data } = await apiClient.post(endpoints.auth.refresh, {}, {
      skipAuth: true,
      skipAuthRefresh: true,
    })
    return refreshResponseSchema.parse(data)
  },

  async me(): Promise<AuthUser> {
    const { data } = await apiClient.get(endpoints.auth.me)
    return userSchema.parse(data)
  },

  async logout(): Promise<string> {
    const { data } = await apiClient.post(endpoints.auth.logout, {})
    return messageResponseSchema.parse(data).detail
  },
}

export async function refreshAccessToken(): Promise<string> {
  const { access } = await authApi.refresh()
  tokenStore.set(access)
  return access
}
