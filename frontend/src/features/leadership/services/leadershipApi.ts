import { apiClient } from '@/lib/api/client'
import { endpoints } from '@/lib/api/endpoints'
import type { ClassRepresentativeAssignment, LeadershipAssignment, LeadershipPosition, ListParams, PaginatedResponse } from '../types'

async function list<T>(url: string, params?: ListParams): Promise<PaginatedResponse<T>> {
  const { data } = await apiClient.get<PaginatedResponse<T>>(url, { params })
  return data
}
async function getOne<T>(url: string): Promise<T> { const { data } = await apiClient.get<T>(url); return data }
async function create<T>(url: string, payload: unknown): Promise<T> { const { data } = await apiClient.post<T>(url, payload); return data }
async function patch<T>(url: string, payload: unknown): Promise<T> { const { data } = await apiClient.patch<T>(url, payload); return data }

export const leadershipApi = {
  listPositions: (params?: ListParams) => list<LeadershipPosition>(endpoints.leadership.positions, params),
  getPosition: (id: number) => getOne<LeadershipPosition>(`${endpoints.leadership.positions}${id}/`),
  createPosition: (p: Partial<LeadershipPosition>) => create<LeadershipPosition>(endpoints.leadership.positions, p),
  updatePosition: (id: number, p: Partial<LeadershipPosition>) => patch<LeadershipPosition>(`${endpoints.leadership.positions}${id}/`, p),

  listAssignments: (params?: ListParams) => list<LeadershipAssignment>(endpoints.leadership.assignments, params),
  getAssignment: (id: number) => getOne<LeadershipAssignment>(`${endpoints.leadership.assignments}${id}/`),
  createAssignment: (p: Partial<LeadershipAssignment>) => create<LeadershipAssignment>(endpoints.leadership.assignments, p),
  updateAssignment: (id: number, p: Partial<LeadershipAssignment>) => patch<LeadershipAssignment>(`${endpoints.leadership.assignments}${id}/`, p),

  listClassReps: (params?: ListParams) => list<ClassRepresentativeAssignment>(endpoints.leadership.classRepresentatives, params),
  getClassRep: (id: number) => getOne<ClassRepresentativeAssignment>(`${endpoints.leadership.classRepresentatives}${id}/`),
  createClassRep: (p: Partial<ClassRepresentativeAssignment>) => create<ClassRepresentativeAssignment>(endpoints.leadership.classRepresentatives, p),
  updateClassRep: (id: number, p: Partial<ClassRepresentativeAssignment>) => patch<ClassRepresentativeAssignment>(`${endpoints.leadership.classRepresentatives}${id}/`, p),
}
