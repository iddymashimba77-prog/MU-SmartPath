import { apiClient } from '@/lib/api/client'
import { endpoints } from '@/lib/api/endpoints'
import type { ListParams, Paginated, TimetableEntry, TimetableImportCommit, TimetableImportPreview } from '../types'

async function list<T>(url: string, params?: ListParams): Promise<Paginated<T>> { const { data } = await apiClient.get<Paginated<T>>(url, { params }); return data }
async function arr<T>(url: string, params?: ListParams): Promise<T[]> { const { data } = await apiClient.get<T[]>(url, { params }); return data }
async function one<T>(url: string): Promise<T> { const { data } = await apiClient.get<T>(url); return data }
async function post<T>(url: string, payload?: unknown): Promise<T> { const { data } = await apiClient.post<T>(url, payload); return data }

export const timetableApi = {
  list: (params?: ListParams) => list<TimetableEntry>(endpoints.timetable.root, params),
  detail: (id: number) => one<TimetableEntry>(endpoints.timetable.detail(id)),
  my: (params?: ListParams) => arr<TimetableEntry>(endpoints.timetable.my, params),
  lecturer: (params?: ListParams) => arr<TimetableEntry>(endpoints.timetable.lecturer, params),
  byClassGroup: (classGroupId: number, params?: ListParams) => arr<TimetableEntry>(endpoints.timetable.classGroup(classGroupId), params),
  create: (payload: any) => post<TimetableEntry>(endpoints.timetable.root, payload),
  update: async (id: number, payload: any) => { const { data } = await apiClient.patch<TimetableEntry>(endpoints.timetable.detail(id), payload); return data },
  remove: async (id: number) => { await apiClient.delete(endpoints.timetable.detail(id)) },
  publish: (id: number, note?: string) => post<TimetableEntry>(endpoints.timetable.publish(id), note ? { note } : {}),
  unpublish: (id: number, note?: string) => post<TimetableEntry>(endpoints.timetable.unpublish(id), note ? { note } : {}),
  cancel: (id: number, note?: string) => post<TimetableEntry>(endpoints.timetable.cancel(id), note ? { note } : {}),
  importPreview: async (file: File) => { const fd = new FormData(); fd.append('file', file); const { data } = await apiClient.post<TimetableImportPreview>(endpoints.timetable.importCsvPreview, fd); return data },
  importCommit: async (file: File) => { const fd = new FormData(); fd.append('file', file); const { data } = await apiClient.post<TimetableImportCommit>(endpoints.timetable.importCsvCommit, fd); return data },
}
