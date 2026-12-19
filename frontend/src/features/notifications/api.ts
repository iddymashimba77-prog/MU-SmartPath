import { apiClient } from '@/lib/api/client'
import { endpoints } from '@/lib/api/endpoints'
import { notificationSchema, paginatedNotificationsSchema, getUnreadCount, type ListParams, type NotificationRecord, type Paginated } from './types'

export const notificationsApi = {
  async getUnreadCount(): Promise<number> {
    const { data } = await apiClient.get(endpoints.notifications.unread)
    return getUnreadCount(paginatedNotificationsSchema.or(notificationSchema.array()).parse(data))
  },
  async list(params?: ListParams): Promise<Paginated<NotificationRecord>> {
    const { data } = await apiClient.get(endpoints.notifications.root, { params })
    return paginatedNotificationsSchema.parse(data)
  },
  async unread(params?: ListParams): Promise<Paginated<NotificationRecord>> {
    const { data } = await apiClient.get(endpoints.notifications.unread, { params })
    if (Array.isArray(data)) return { count: data.length, next: null, previous: null, results: data.map((n) => notificationSchema.parse(n)) }
    return paginatedNotificationsSchema.parse(data)
  },
  async markRead(id: number): Promise<NotificationRecord> {
    const { data } = await apiClient.post(endpoints.notifications.markRead(id), {})
    return notificationSchema.parse(data)
  },
  async markAllRead(): Promise<{ updated: number }> {
    const { data } = await apiClient.post(endpoints.notifications.markAllRead, {})
    return data as { updated: number }
  },
}
