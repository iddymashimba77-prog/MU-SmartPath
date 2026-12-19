import { useQuery } from '@tanstack/react-query'
import { studentsApi } from '../services/studentsApi'

export function useUsers(params?: Record<string, string | number | undefined>) {
  return useQuery({ queryKey: ['users', params], queryFn: () => studentsApi.listUsers(params) })
}
export function useUser(id: number | null) {
  return useQuery({ queryKey: ['users', id], queryFn: () => studentsApi.getUser(id as number), enabled: id !== null })
}
