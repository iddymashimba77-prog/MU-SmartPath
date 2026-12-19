import { apiClient } from '@/lib/api/client'
import type { Paginated } from './types'

type QueryParams = Record<string, string | number | boolean | null | undefined>

export const dashboardApi = {
  async get<T>(url: string, params?: QueryParams): Promise<T> {
    const { data } = await apiClient.get<T>(url, { params })
    return data
  },

  async getList<T>(url: string, params?: QueryParams): Promise<Paginated<T>> {
    return dashboardApi.get<Paginated<T>>(url, params)
  },

  async post<T>(url: string, payload?: Record<string, unknown>): Promise<T> {
    const { data } = await apiClient.post<T>(url, payload ?? {})
    return data
  },
}

export function unwrapList<T>(value: T[] | Paginated<T>): T[] {
  return Array.isArray(value) ? value : value.results
}
