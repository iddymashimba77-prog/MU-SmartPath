import { apiClient } from '@/lib/api/client'
import { endpoints } from '@/lib/api/endpoints'
import type { AttendanceRecordItem, AttendanceSession, AttendanceSummary, CheckInAttempt, CheckInResponse, ClassGroupReport, Classroom, CourseReport, EligibleStudent, ListParams, Paginated, SessionProgress, StudentReportRow } from '../types'

async function list<T>(url: string, params?: ListParams): Promise<Paginated<T>> { const { data } = await apiClient.get<Paginated<T>>(url, { params }); return data }
async function arr<T>(url: string, params?: ListParams): Promise<T[]> { const { data } = await apiClient.get<T[]>(url, { params }); return data }
async function one<T>(url: string, params?: ListParams): Promise<T> { const { data } = await apiClient.get<T>(url, { params }); return data }
async function post<T>(url: string, payload?: unknown): Promise<T> { const { data } = await apiClient.post<T>(url, payload); return data }

export const attendanceApi = {
  listClassrooms: (params?: ListParams) => list<Classroom>(endpoints.attendance.classrooms, params),
  createClassroom: (payload: Record<string, unknown>) => post<Classroom>(endpoints.attendance.classrooms, payload),
  updateClassroom: async (id: number, payload: Record<string, unknown>) => { const { data } = await apiClient.patch<Classroom>(`${endpoints.attendance.classrooms}${id}/`, payload); return data },

  listSessions: (params?: ListParams) => list<AttendanceSession>(endpoints.attendance.sessions, params),
  sessionDetail: (id: number) => one<AttendanceSession>(`${endpoints.attendance.sessions}${id}/`),
  createSession: (payload: Record<string, unknown>) => post<AttendanceSession>(endpoints.attendance.sessions, payload),
  updateSession: async (id: number, payload: Record<string, unknown>) => { const { data } = await apiClient.patch<AttendanceSession>(`${endpoints.attendance.sessions}${id}/`, payload); return data },
  deleteSession: async (id: number) => { await apiClient.delete(`${endpoints.attendance.sessions}${id}/`) },
  openSession: (id: number) => post<AttendanceSession>(`${endpoints.attendance.sessions}${id}/open/`),
  closeSession: (id: number) => post<AttendanceSession>(`${endpoints.attendance.sessions}${id}/close/`),
  completeSession: (id: number) => post<AttendanceSession>(`${endpoints.attendance.sessions}${id}/complete/`),
  lockSession: (id: number) => post<AttendanceSession>(`${endpoints.attendance.sessions}${id}/lock/`),
  cancelSession: (id: number, reason: string) => post<AttendanceSession>(`${endpoints.attendance.sessions}${id}/cancel/`, { reason }),
  eligibleStudents: (id: number) => arr<EligibleStudent>(`${endpoints.attendance.sessions}${id}/eligible-students/`),
  progress: (id: number) => one<SessionProgress>(`${endpoints.attendance.sessions}${id}/progress/`),
  attempts: (id: number) => arr<CheckInAttempt>(`${endpoints.attendance.sessions}${id}/check-in-attempts/`),
  mark: (id: number, payload: { records: Array<Record<string, unknown>>; correction_reason?: string }) => post<AttendanceRecordItem[]>(`${endpoints.attendance.sessions}${id}/mark/`, payload),
  checkIn: (id: number, payload: { latitude: number; longitude: number; accuracy_m: number; client_metadata?: Record<string, unknown> }) => post<CheckInResponse>(`${endpoints.attendance.sessions}${id}/check-in/`, payload),

  listRecords: (params?: ListParams) => list<AttendanceRecordItem>(endpoints.attendance.records, params),
  myAttendance: (params?: ListParams) => arr<AttendanceRecordItem>(endpoints.attendance.mine, params),
  mySummary: (params: ListParams) => one<AttendanceSummary>(endpoints.attendance.summary, params),
  myActiveSessions: () => arr<AttendanceSession>(`${endpoints.attendance.mine}active-sessions/`),
  report: (params: ListParams) => one<StudentReportRow | CourseReport | ClassGroupReport>(endpoints.attendance.reports, params),
}
