import { apiClient } from '@/lib/api/client'
import { endpoints } from '@/lib/api/endpoints'
import type { LibraryCategory, LibraryCourse, LibraryMaterial, ListParams, Paginated } from '../types'

async function list<T>(url: string, params?: ListParams): Promise<Paginated<T>> { const { data } = await apiClient.get<Paginated<T>>(url, { params }); return data }
async function arr<T>(url: string, params?: ListParams): Promise<T[]> { const { data } = await apiClient.get<T[]>(url, { params }); return data }
async function one<T>(url: string): Promise<T> { const { data } = await apiClient.get<T>(url); return data }
async function post<T>(url: string, payload?: unknown): Promise<T> { const { data } = await apiClient.post<T>(url, payload); return data }

export const libraryApi = {
  listCategories: (params?: ListParams) => list<LibraryCategory>(endpoints.library.categories, params),
  myCourses: () => arr<LibraryCourse>(endpoints.library.myCourses),
  listMaterials: (params?: ListParams) => list<LibraryMaterial>(endpoints.library.materials, params),
  myLibrary: (params?: ListParams) => arr<LibraryMaterial>(endpoints.library.myLibrary, params),
  getMaterial: (id: number) => one<LibraryMaterial>(`${endpoints.library.materials}${id}/`),
  createMaterial: (payload: Record<string, unknown>) => post<LibraryMaterial>(endpoints.library.materials, payload),
  updateMaterial: async (id: number, payload: Record<string, unknown>) => { const { data } = await apiClient.patch<LibraryMaterial>(`${endpoints.library.materials}${id}/`, payload); return data },
  deleteMaterial: async (id: number) => { await apiClient.delete(`${endpoints.library.materials}${id}/`) },
  uploadAttachment: async (id: number, file: File) => { const fd = new FormData(); fd.append('file', file); const { data } = await apiClient.post(`${endpoints.library.materials}${id}/upload-attachment/`, fd); return data },
  submit: (id: number) => post<LibraryMaterial>(`${endpoints.library.materials}${id}/submit/`, {}),
  review: (id: number, approve: boolean, reason?: string) => post<LibraryMaterial>(`${endpoints.library.materials}${id}/review/`, { approve, reason: reason || '' }),
  publish: (id: number) => post<LibraryMaterial>(`${endpoints.library.materials}${id}/publish/`, {}),
  unpublish: (id: number) => post<LibraryMaterial>(`${endpoints.library.materials}${id}/unpublish/`, {}),
  archive: (id: number) => post<LibraryMaterial>(`${endpoints.library.materials}${id}/archive/`, {}),
  downloadAttachment: async (attachmentId: number, courseId: number) => {
    const res = await apiClient.get(endpoints.library.attachmentDownload(attachmentId), { params: { course: courseId }, responseType: 'blob' })
    return res
  },
}
