import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { endpoints } from '@/lib/api/endpoints'
import { useAuth } from '@/hooks/useAuth'
import { dashboardApi } from './api'
import type { ServiceRequest } from './types'

export const dashboardKeys = {
  all: ['dashboards'] as const,
  admin: {
    overview: ['dashboards', 'admin', 'overview'] as const,
    users: ['dashboards', 'admin', 'users'] as const,
    activity: ['dashboards', 'admin', 'activity'] as const,
    health: ['dashboards', 'admin', 'health'] as const,
  },
  requests: {
    all: ['dashboards', 'requests'] as const,
    list: ['dashboards', 'requests', 'list'] as const,
    categories: ['dashboards', 'requests', 'categories'] as const,
  },
  appointments: ['dashboards', 'appointments'] as const,
  notifications: ['dashboards', 'notifications'] as const,
  timetable: ['dashboards', 'timetable'] as const,
  enrolments: ['dashboards', 'enrolments'] as const,
  lecturerAssignments: ['dashboards', 'lecturer-assignments'] as const,
  classRepresentatives: ['dashboards', 'class-representatives'] as const,
  attendance: ['dashboards', 'attendance'] as const,
  library: ['dashboards', 'library'] as const,
  events: ['dashboards', 'events'] as const,
  studyPlanner: ['dashboards', 'study-planner'] as const,
  announcements: ['dashboards', 'announcements'] as const,
  officeHours: ['dashboards', 'office-hours'] as const,
}

interface DashboardQueryOptions {
  enabled?: boolean
  staleTime?: number
  refetchInterval?: number | false
}

export function useDashboardQuery<T>(
  queryKey: QueryKey,
  queryFn: () => Promise<T>,
  options: DashboardQueryOptions = {},
) {
  const { status } = useAuth()

  return useQuery<T, Error>({
    enabled: status === 'authenticated' && options.enabled !== false,
    queryFn,
    queryKey,
    refetchInterval: options.refetchInterval ?? 60_000,
    retry: 1,
    staleTime: options.staleTime ?? 60_000,
  })
}

type RequestWorkflowAction =
  | 'crReview'
  | 'forward'
  | 'returnToStudent'
  | 'respond'
  | 'startReview'
  | 'resolve'
  | 'reject'

interface RequestWorkflowVariables {
  action: RequestWorkflowAction
  id: number
  payload?: Record<string, unknown>
}

export function useRequestWorkflowMutation() {
  const queryClient = useQueryClient()

  return useMutation<ServiceRequest, Error, RequestWorkflowVariables>({
    mutationFn: ({ action, id, payload }) =>
      dashboardApi.post<ServiceRequest>(endpoints.requests[action](id), payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
    },
  })
}
