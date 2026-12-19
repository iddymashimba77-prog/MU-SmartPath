import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { requestsApi } from '../services/requestsApi'
import type { ListParams } from '../types'

export const requestKeys = {
  all: ['requests'] as const,
  categories: (p?: ListParams) => ['requests', 'categories', p] as const,
  list: (p?: ListParams) => ['requests', 'list', p] as const,
  detail: (id: number) => ['requests', 'detail', id] as const,
}

export function useRequestCategories(params?: ListParams) { return useQuery({ queryKey: requestKeys.categories(params), queryFn: () => requestsApi.listCategories(params) }) }
export function useRequests(params?: ListParams) { return useQuery({ queryKey: requestKeys.list(params), queryFn: () => requestsApi.listRequests(params) }) }
export function useRequest(id: number | null) { return useQuery({ queryKey: requestKeys.detail(id as number), queryFn: () => requestsApi.getRequest(id as number), enabled: id !== null }) }

export function useInvalidateRequests() { const qc = useQueryClient(); return () => { void qc.invalidateQueries({ queryKey: requestKeys.all }); void qc.invalidateQueries({ queryKey: ['dashboards'] }) } }

export function useCreateRequest() { const inv = useInvalidateRequests(); return useMutation({ mutationFn: requestsApi.createRequest, onSuccess: inv }) }
export function useCrReview() { const inv = useInvalidateRequests(); return useMutation({ mutationFn: ({ id, note }: { id: number; note?: string }) => requestsApi.crReview(id, { note }), onSuccess: inv }) }
export function useForwardRequest() { const inv = useInvalidateRequests(); return useMutation({ mutationFn: ({ id, responsible_officer_id, note }: { id: number; responsible_officer_id: number; note?: string }) => requestsApi.forward(id, { responsible_officer_id, note }), onSuccess: inv }) }
export function useStartReview() { const inv = useInvalidateRequests(); return useMutation({ mutationFn: ({ id, note }: { id: number; note?: string }) => requestsApi.startReview(id, { note }), onSuccess: inv }) }
export function useRespondRequest() { const inv = useInvalidateRequests(); return useMutation({ mutationFn: ({ id, response_text }: { id: number; response_text: string }) => requestsApi.respond(id, { response_text }), onSuccess: inv }) }
export function useReturnToStudent() { const inv = useInvalidateRequests(); return useMutation({ mutationFn: ({ id, note }: { id: number; note?: string }) => requestsApi.returnToStudent(id, { note }), onSuccess: inv }) }
export function useResolveRequest() { const inv = useInvalidateRequests(); return useMutation({ mutationFn: ({ id, note }: { id: number; note?: string }) => requestsApi.resolve(id, { note }), onSuccess: inv }) }
export function useRejectRequest() { const inv = useInvalidateRequests(); return useMutation({ mutationFn: ({ id, note }: { id: number; note?: string }) => requestsApi.reject(id, { note }), onSuccess: inv }) }
export function useUploadRequestAttachment() { const inv = useInvalidateRequests(); return useMutation({ mutationFn: ({ id, file }: { id: number; file: File }) => requestsApi.uploadAttachment(id, file), onSuccess: inv }) }
