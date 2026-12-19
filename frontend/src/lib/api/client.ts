import { tokenStore } from '@/features/auth/tokenStore'
import { toApiError } from './errors'
import { appConfig } from '@/app/config/appConfig'
import type { AxiosError, InternalAxiosRequestConfig } from 'axios'
import axios from 'axios'

declare module 'axios' {
  interface AxiosRequestConfig {
    skipAuth?: boolean
    skipAuthRefresh?: boolean
    _retry?: boolean
  }

  interface InternalAxiosRequestConfig {
    skipAuth?: boolean
    skipAuthRefresh?: boolean
    _retry?: boolean
  }
}

type RefreshHandler = () => Promise<string | null>
type RetryableRequestConfig = InternalAxiosRequestConfig & { _retry?: boolean }

let refreshHandler: RefreshHandler | null = null
let refreshRequest: Promise<string | null> | null = null

const authEndpoints = ['/auth/login/', '/auth/refresh/']

function isAuthEndpoint(url: string | undefined): boolean {
  return authEndpoints.some((endpoint) => url?.includes(endpoint) ?? false)
}

export function setRefreshHandler(handler: RefreshHandler | null): void {
  refreshHandler = handler
}

export const apiClient = axios.create({
  baseURL: appConfig.apiBaseUrl,
  withCredentials: true,
  timeout: 15000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  if (!config.skipAuth && !isAuthEndpoint(config.url)) {
    const token = tokenStore.get()

    if (token) {
      config.headers = axios.AxiosHeaders.from(config.headers).set(
        'Authorization',
        `Bearer ${token}`,
      )
    }
  }

  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetryableRequestConfig | undefined

    if (
      error.response?.status === 401 &&
      config &&
      !config._retry &&
      !config.skipAuthRefresh &&
      !isAuthEndpoint(config.url) &&
      refreshHandler
    ) {
      config._retry = true
      refreshRequest ??= refreshHandler().finally(() => {
        refreshRequest = null
      })

      const refreshedToken = await refreshRequest

      if (refreshedToken) {
        config.headers = axios.AxiosHeaders.from(config.headers).set(
          'Authorization',
          `Bearer ${refreshedToken}`,
        )
        return apiClient(config)
      }
    }

    return Promise.reject(toApiError(error))
  },
)
