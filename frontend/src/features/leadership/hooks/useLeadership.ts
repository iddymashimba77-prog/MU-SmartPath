import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { leadershipApi } from '../services/leadershipApi'
import type { ListParams } from '../types'

export const leadershipKeys = {
  positions: (p?: ListParams) => ['leadership', 'positions', p] as const,
  assignments: (p?: ListParams) => ['leadership', 'assignments', p] as const,
  classReps: (p?: ListParams) => ['leadership', 'class-reps', p] as const,
}

export function useLeadershipPositions(params?: ListParams) {
  return useQuery({ queryKey: leadershipKeys.positions(params), queryFn: () => leadershipApi.listPositions(params) })
}
export function useLeadershipAssignments(params?: ListParams) {
  return useQuery({ queryKey: leadershipKeys.assignments(params), queryFn: () => leadershipApi.listAssignments(params) })
}
export function useClassRepAssignments(params?: ListParams) {
  return useQuery({ queryKey: leadershipKeys.classReps(params), queryFn: () => leadershipApi.listClassReps(params) })
}
export function useInvalidateLeadership() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['leadership'] })
}
export function useCreatePosition() {
  const inv = useInvalidateLeadership()
  return useMutation({ mutationFn: leadershipApi.createPosition, onSuccess: inv })
}
export function useUpdatePosition() {
  const inv = useInvalidateLeadership()
  return useMutation({ mutationFn: ({ id, payload }: { id: number; payload: any }) => leadershipApi.updatePosition(id, payload), onSuccess: inv })
}
export function useCreateLeadershipAssignment() {
  const inv = useInvalidateLeadership()
  return useMutation({ mutationFn: leadershipApi.createAssignment, onSuccess: inv })
}
export function useUpdateLeadershipAssignment() {
  const inv = useInvalidateLeadership()
  return useMutation({ mutationFn: ({ id, payload }: { id: number; payload: any }) => leadershipApi.updateAssignment(id, payload), onSuccess: inv })
}
export function useCreateClassRep() {
  const inv = useInvalidateLeadership()
  return useMutation({ mutationFn: leadershipApi.createClassRep, onSuccess: inv })
}
export function useUpdateClassRep() {
  const inv = useInvalidateLeadership()
  return useMutation({ mutationFn: ({ id, payload }: { id: number; payload: any }) => leadershipApi.updateClassRep(id, payload), onSuccess: inv })
}
