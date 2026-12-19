import { apiClient } from '@/lib/api/client'
import { endpoints } from '@/lib/api/endpoints'
import type { ListParams, PaginatedResponse, RequestCategory, ServiceRequest, RequestAttachment } from '../types'

async function list<T>(url: string, params?: ListParams): Promise<PaginatedResponse<T>> { const { data } = await apiClient.get<PaginatedResponse<T>>(url, { params }); return data }
async function getOne<T>(url: string): Promise<T> { const { data } = await apiClient.get<T>(url); return data }
async function post<T>(url: string, payload?: unknown): Promise<T> { const { data } = await apiClient.post<T>(url, payload); return data }

export const requestsApi = {
  listCategories: (params?: ListParams) => list<RequestCategory>(endpoints.requests.categories, params),
  listRequests: (params?: ListParams) => list<ServiceRequest>(endpoints.requests.root, params),
  getRequest: (id: number) => getOne<ServiceRequest>(endpoints.requests.detail(id)),
  createRequest: (payload: Partial<ServiceRequest>) => post<ServiceRequest>(endpoints.requests.root, payload),
  crReview: (id: number, payload: { note?: string }) => post<ServiceRequest>(endpoints.requests.crReview(id), payload),
  forward: (id: number, payload: { responsible_officer_id: number; note?: string }) => post<ServiceRequest>(endpoints.requests.forward(id), payload),
  startReview: (id: number, payload: { note?: string }) => post<ServiceRequest>(endpoints.requests.startReview(id), payload),
  respond: (id: number, payload: { response_text: string }) => post<ServiceRequest>(endpoints.requests.respond(id), payload),
  returnToStudent: (id: number, payload: { note?: string }) => post<ServiceRequest>(endpoints.requests.returnToStudent(id), payload),
  resolve: (id: number, payload: { note?: string }) => post<ServiceRequest>(endpoints.requests.resolve(id), payload),
  reject: (id: number, payload: { note?: string }) => post<ServiceRequest>(endpoints.requests.reject(id), payload),
  listAttachments: (id: number) => getOne<RequestAttachment[]>(endpoints.requests.attachments(id)),
  uploadAttachment: async (id: number, file: File): Promise<RequestAttachment> => {
    const form = new FormData(); form.append('file', file)
    const { data } = await apiClient.post<RequestAttachment>(endpoints.requests.attachments(id), form)
    return data
  },
}
