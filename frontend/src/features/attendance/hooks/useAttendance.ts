import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { attendanceApi } from '../services/attendanceApi'
import type { ListParams } from '../types'

export const attKeys = {
  all: ['attendance'] as const,
  classrooms: (p?: ListParams) => ['attendance','classrooms',p] as const,
  sessions: (p?: ListParams) => ['attendance','sessions',p] as const,
  session: (id?: number) => ['attendance','session',id] as const,
  eligible: (id?: number) => ['attendance','eligible',id] as const,
  progress: (id?: number) => ['attendance','progress',id] as const,
  attempts: (id?: number) => ['attendance','attempts',id] as const,
  records: (p?: ListParams) => ['attendance','records',p] as const,
  mine: (p?: ListParams) => ['attendance','mine',p] as const,
  summary: (p?: ListParams) => ['attendance','summary',p] as const,
  active: () => ['attendance','active-sessions'] as const,
  report: (p?: ListParams) => ['attendance','report',p] as const,
}
function useInv() { const qc = useQueryClient(); return () => { void qc.invalidateQueries({queryKey: attKeys.all}); void qc.invalidateQueries({queryKey:['dashboards']}); void qc.invalidateQueries({queryKey:['notifications']}) } }

export function useClassrooms(params?: ListParams, enabled=true) { return useQuery({ queryKey: attKeys.classrooms(params), queryFn: () => attendanceApi.listClassrooms(params), enabled }) }
export function useSessions(params?: ListParams, enabled=true) { return useQuery({ queryKey: attKeys.sessions(params), queryFn: () => attendanceApi.listSessions(params), enabled }) }
export function useSessionDetail(id: number | null) { return useQuery({ queryKey: attKeys.session(id ?? undefined), queryFn: () => attendanceApi.sessionDetail(id as number), enabled: id !== null }) }
export function useEligibleStudents(id: number | null, enabled=true) { return useQuery({ queryKey: attKeys.eligible(id ?? undefined), queryFn: () => attendanceApi.eligibleStudents(id as number), enabled: enabled && id !== null }) }
export function useSessionProgress(id: number | null, enabled=true) { return useQuery({ queryKey: attKeys.progress(id ?? undefined), queryFn: () => attendanceApi.progress(id as number), enabled: enabled && id !== null }) }
export function useSessionAttempts(id: number | null, enabled=true) { return useQuery({ queryKey: attKeys.attempts(id ?? undefined), queryFn: () => attendanceApi.attempts(id as number), enabled: enabled && id !== null }) }
export function useAttendanceRecords(params?: ListParams, enabled=true) { return useQuery({ queryKey: attKeys.records(params), queryFn: () => attendanceApi.listRecords(params), enabled }) }
export function useMyAttendance(params?: ListParams, enabled=true) { return useQuery({ queryKey: attKeys.mine(params), queryFn: () => attendanceApi.myAttendance(params), enabled }) }
export function useMyAttendanceSummary(params?: ListParams, enabled=true) { return useQuery({ queryKey: attKeys.summary(params), queryFn: () => attendanceApi.mySummary(params as ListParams), enabled: enabled && !!params && !!params.course }) }
export function useMyActiveSessions(enabled=true) { return useQuery({ queryKey: attKeys.active(), queryFn: () => attendanceApi.myActiveSessions(), enabled }) }
export function useAttendanceReport(params?: ListParams, enabled=true) { return useQuery({ queryKey: attKeys.report(params), queryFn: () => attendanceApi.report(params as ListParams), enabled }) }

export function useCreateClassroom() { const inv = useInv(); return useMutation({ mutationFn: attendanceApi.createClassroom, onSuccess: inv }) }
export function useUpdateClassroom() { const inv = useInv(); return useMutation({ mutationFn: ({id,payload}:{id:number;payload:Record<string,unknown>}) => attendanceApi.updateClassroom(id,payload), onSuccess: inv }) }
export function useCreateSession() { const inv = useInv(); return useMutation({ mutationFn: attendanceApi.createSession, onSuccess: inv }) }
export function useUpdateSession() { const inv = useInv(); return useMutation({ mutationFn: ({id,payload}:{id:number;payload:Record<string,unknown>}) => attendanceApi.updateSession(id,payload), onSuccess: inv }) }
export function useDeleteSession() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => attendanceApi.deleteSession(id), onSuccess: inv }) }
export function useOpenSession() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => attendanceApi.openSession(id), onSuccess: inv }) }
export function useCloseSession() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => attendanceApi.closeSession(id), onSuccess: inv }) }
export function useCompleteSession() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => attendanceApi.completeSession(id), onSuccess: inv }) }
export function useLockSession() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => attendanceApi.lockSession(id), onSuccess: inv }) }
export function useCancelSession() { const inv = useInv(); return useMutation({ mutationFn: ({id,reason}:{id:number;reason:string}) => attendanceApi.cancelSession(id,reason), onSuccess: inv }) }
export function useMarkAttendance() { const inv = useInv(); return useMutation({ mutationFn: ({id,payload}:{id:number;payload:{records:Array<Record<string,unknown>>;correction_reason?:string}}) => attendanceApi.mark(id,payload), onSuccess: inv }) }
export function useCheckIn() { const inv = useInv(); return useMutation({ mutationFn: ({id,payload}:{id:number;payload:{latitude:number;longitude:number;accuracy_m:number;client_metadata?:Record<string,unknown>}}) => attendanceApi.checkIn(id,payload), onSuccess: inv }) }
