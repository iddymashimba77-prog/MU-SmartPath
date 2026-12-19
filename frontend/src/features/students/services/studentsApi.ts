import { apiClient } from '@/lib/api/client'
import { endpoints } from '@/lib/api/endpoints'
import type { PaginatedResponse, UserRecord } from '../types'

export const studentsApi = {
  listUsers: async (params?: Record<string, string | number | undefined>): Promise<PaginatedResponse<UserRecord>> => {
    const { data } = await apiClient.get<PaginatedResponse<UserRecord>>(endpoints.users.list, { params })
    return data
  },
  getUser: async (id: number): Promise<UserRecord> => {
    const { data } = await apiClient.get<UserRecord>(endpoints.users.detail(id))
    return data
  },
}
