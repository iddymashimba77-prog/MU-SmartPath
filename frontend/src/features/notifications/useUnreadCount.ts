import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import { notificationsApi } from './api'

export const unreadNotificationsQueryKey = ['notifications', 'unread-count'] as const

export function useUnreadNotificationsCount() {
  const { status } = useAuth()

  return useQuery({
    queryKey: unreadNotificationsQueryKey,
    queryFn: notificationsApi.getUnreadCount,
    enabled: status === 'authenticated',
    staleTime: 30_000,
    retry: 1,
  })
}
