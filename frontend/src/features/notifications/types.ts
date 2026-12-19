import { z } from 'zod'

export type NotificationCategory = 'APPOINTMENT'|'QUEUE'|'TIMETABLE'|'REQUEST'|'ANNOUNCEMENT'|'SYSTEM' | (string & {})

export interface NotificationRecord {
  id: number
  title: string
  message: string
  notification_type: string
  category: NotificationCategory
  related_object_type: string
  related_object_id: string
  is_read: boolean
  read_at: string | null
  delivery_channel: string
  delivery_status: string
  retry_count: number
  metadata: Record<string, unknown>
  created_at: string
}

export interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export type ListParams = Record<string, string | number | boolean | undefined>

export const notificationSchema = z.object({
  id: z.number(),
  title: z.string(),
  message: z.string(),
  notification_type: z.string(),
  category: z.string(),
  related_object_type: z.string().nullable().optional().transform(v => v ?? ''),
  related_object_id: z.union([z.string(), z.number()]).nullable().optional().transform(v => v == null ? '' : String(v)),
  is_read: z.boolean(),
  read_at: z.string().nullable(),
  delivery_channel: z.string(),
  delivery_status: z.string(),
  retry_count: z.number(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
  created_at: z.string(),
})

export const paginatedNotificationsSchema = z.object({
  count: z.number(),
  next: z.string().nullable(),
  previous: z.string().nullable(),
  results: z.array(notificationSchema),
})

export const unreadNotificationsSchema = z.union([
  paginatedNotificationsSchema,
  z.array(notificationSchema),
])

export function getUnreadCount(data: z.infer<typeof unreadNotificationsSchema>): number {
  if (Array.isArray(data)) return data.length
  return data.count
}
