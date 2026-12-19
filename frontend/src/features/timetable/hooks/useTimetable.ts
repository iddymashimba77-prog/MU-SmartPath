import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { timetableApi } from '../services/timetableApi'
import type { ListParams } from '../types'

export const ttKeys = {
  all: ['timetable'] as const,
  list: (p?: ListParams) => ['timetable','list',p] as const,
  my: (p?: ListParams) => ['timetable','my',p] as const,
  lecturer: (p?: ListParams) => ['timetable','lecturer',p] as const,
  classGroup: (id?: number) => ['timetable','class-group',id] as const,
  detail: (id: number) => ['timetable','detail',id] as const,
}
function useInv() { const qc = useQueryClient(); return () => { void qc.invalidateQueries({queryKey: ttKeys.all}); void qc.invalidateQueries({queryKey:['dashboards']}) } }

export function useTimetableList(params?: ListParams, enabled=true) { return useQuery({ queryKey: ttKeys.list(params), queryFn: () => timetableApi.list(params), enabled }) }
export function useMyTimetable(params?: ListParams, enabled=true) { return useQuery({ queryKey: ttKeys.my(params), queryFn: () => timetableApi.my(params), enabled }) }
export function useLecturerTimetable(params?: ListParams, enabled=true) { return useQuery({ queryKey: ttKeys.lecturer(params), queryFn: () => timetableApi.lecturer(params), enabled }) }
export function useClassGroupTimetable(classGroupId?: number, enabled=true) { return useQuery({ queryKey: ttKeys.classGroup(classGroupId), queryFn: () => timetableApi.byClassGroup(classGroupId as number), enabled: enabled && typeof classGroupId === 'number' }) }
export function useTimetableDetail(id: number | null) { return useQuery({ queryKey: ttKeys.detail(id as number), queryFn: () => timetableApi.detail(id as number), enabled: id !== null }) }

export function useCreateTimetable() { const inv = useInv(); return useMutation({ mutationFn: timetableApi.create, onSuccess: inv }) }
export function useUpdateTimetable() { const inv = useInv(); return useMutation({ mutationFn: ({id,payload}:{id:number;payload:any}) => timetableApi.update(id,payload), onSuccess: inv }) }
export function useDeleteTimetable() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => timetableApi.remove(id), onSuccess: inv }) }
export function usePublishTimetable() { const inv = useInv(); return useMutation({ mutationFn: ({id,note}:{id:number;note?:string}) => timetableApi.publish(id,note), onSuccess: inv }) }
export function useUnpublishTimetable() { const inv = useInv(); return useMutation({ mutationFn: ({id,note}:{id:number;note?:string}) => timetableApi.unpublish(id,note), onSuccess: inv }) }
export function useCancelTimetable() { const inv = useInv(); return useMutation({ mutationFn: ({id,note}:{id:number;note?:string}) => timetableApi.cancel(id,note), onSuccess: inv }) }
export function useImportPreview() { return useMutation({ mutationFn: (file: File) => timetableApi.importPreview(file) }) }
export function useImportCommit() { const inv = useInv(); return useMutation({ mutationFn: (file: File) => timetableApi.importCommit(file), onSuccess: inv }) }
