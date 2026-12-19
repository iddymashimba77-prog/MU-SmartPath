import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { notificationsApi } from '../services/notificationsApi'
import type { ListParams } from '../types'

export const notifKeys = {
  all: ['notifications'] as const,
  list: (p?: ListParams) => ['notifications', 'list', p] as const,
  unread: (p?: ListParams) => ['notifications', 'unread', p] as const,
  count: ['notifications', 'unread-count'] as const,
}
function useInv() {
  const qc = useQueryClient()
  return () => { void qc.invalidateQueries({ queryKey: notifKeys.all }) }
}
export function useNotifications(params?: ListParams) {
  return useQuery({ queryKey: notifKeys.list(params), queryFn: () => notificationsApi.list(params) })
}
export function useUnreadNotifications(params?: ListParams, enabled=true) {
  return useQuery({ queryKey: notifKeys.unread(params), queryFn: () => notificationsApi.unread(params), enabled })
}
export function useMarkRead() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => notificationsApi.markRead(id), onSuccess: inv }) }
export function useMarkAllRead() { const inv = useInv(); return useMutation({ mutationFn: () => notificationsApi.markAllRead(), onSuccess: inv }) }
