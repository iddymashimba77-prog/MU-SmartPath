import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { appointmentsApi } from '../services/appointmentsApi'
import type { ListParams } from '../types'

export const apptKeys = {
  all: ['appointments'] as const,
  list: (p?: ListParams) => ['appointments','list',p] as const,
  detail: (id:number) => ['appointments','detail',id] as const,
  availability: (p?: ListParams) => ['appointments','availability',p] as const,
  slots: (p?: ListParams) => ['appointments','slots',p] as const,
  queue: (p?: ListParams) => ['appointments','queue',p] as const,
}

export function useAppointments(params?: ListParams) { return useQuery({ queryKey: apptKeys.list(params), queryFn: () => appointmentsApi.listAppointments(params) }) }
export function useAppointment(id: number | null) { return useQuery({ queryKey: apptKeys.detail(id as number), queryFn: () => appointmentsApi.getAppointment(id as number), enabled: id !== null }) }
export function useAvailability(params?: ListParams) { return useQuery({ queryKey: apptKeys.availability(params), queryFn: () => appointmentsApi.listAvailability(params) }) }
export function useSlots(params?: ListParams, enabled = true) { return useQuery({ queryKey: apptKeys.slots(params), queryFn: () => appointmentsApi.listSlots(params), enabled }) }
export function useQueue(params?: ListParams) { return useQuery({ queryKey: apptKeys.queue(params), queryFn: () => appointmentsApi.listQueue(params) }) }

function useInv() { const qc = useQueryClient(); return () => { void qc.invalidateQueries({ queryKey: apptKeys.all }); void qc.invalidateQueries({ queryKey:['dashboards'] }) } }
export function useCreateAppointment() { const inv = useInv(); return useMutation({ mutationFn: appointmentsApi.createAppointment, onSuccess: inv }) }
export function useApptAction() {
  const inv = useInv();
  return {
    crReview: useMutation({ mutationFn: ({id,note}:{id:number;note?:string}) => appointmentsApi.crReview(id,{note}), onSuccess: inv }),
    forward: useMutation({ mutationFn: ({id,note}:{id:number;note?:string}) => appointmentsApi.forward(id,{note}), onSuccess: inv }),
    approve: useMutation({ mutationFn: ({id,note,booking_mode}:{id:number;note?:string;booking_mode?:string}) => appointmentsApi.approve(id,{note,booking_mode}), onSuccess: inv }),
    assignSlot: useMutation({ mutationFn: ({id,slot_id,note}:{id:number;slot_id:number;note?:string}) => appointmentsApi.assignSlot(id,{slot_id,note}), onSuccess: inv }),
    selectSlot: useMutation({ mutationFn: ({id,slot_id,note}:{id:number;slot_id:number;note?:string}) => appointmentsApi.selectSlot(id,{slot_id,note}), onSuccess: inv }),
    reschedule: useMutation({ mutationFn: ({id,slot_id,note}:{id:number;slot_id:number;note?:string}) => appointmentsApi.reschedule(id,{slot_id,note}), onSuccess: inv }),
    cancel: useMutation({ mutationFn: ({id,note}:{id:number;note?:string}) => appointmentsApi.cancel(id,{note}), onSuccess: inv }),
    complete: useMutation({ mutationFn: ({id,note}:{id:number;note?:string}) => appointmentsApi.complete(id,{note}), onSuccess: inv }),
    noShow: useMutation({ mutationFn: ({id,note}:{id:number;note?:string}) => appointmentsApi.noShow(id,{note}), onSuccess: inv }),
    reject: useMutation({ mutationFn: ({id,note}:{id:number;note?:string}) => appointmentsApi.reject(id,{note}), onSuccess: inv }),
  }
}
export function useCreateAvailability() { const inv = useInv(); return useMutation({ mutationFn: appointmentsApi.createAvailability, onSuccess: inv }) }
export function useGenerateSlots() { const inv = useInv(); return useMutation({ mutationFn: ({id,start_date,end_date}:{id:number;start_date:string;end_date:string}) => appointmentsApi.generateSlots(id,{start_date,end_date}), onSuccess: inv }) }
export function useMarkSlotUnavailable() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => appointmentsApi.markSlotUnavailable(id), onSuccess: inv }) }
export function useQueueActions() {
  const inv = useInv()
  return {
    checkIn: useMutation({ mutationFn: (appointment_id:number) => appointmentsApi.checkIn({appointment_id}), onSuccess: inv }),
    callNext: useMutation({ mutationFn: (p:{staff_id?:number;service_date?:string}) => appointmentsApi.callNext(p), onSuccess: inv }),
    startServing: useMutation({ mutationFn: (id:number) => appointmentsApi.queueStartServing(id), onSuccess: inv }),
    complete: useMutation({ mutationFn: (id:number) => appointmentsApi.queueComplete(id), onSuccess: inv }),
    skip: useMutation({ mutationFn: (id:number) => appointmentsApi.queueSkip(id), onSuccess: inv }),
    noShow: useMutation({ mutationFn: (id:number) => appointmentsApi.queueNoShow(id), onSuccess: inv }),
    cancel: useMutation({ mutationFn: (id:number) => appointmentsApi.queueCancel(id), onSuccess: inv }),
  }
}
