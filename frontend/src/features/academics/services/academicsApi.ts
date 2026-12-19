import { apiClient } from '@/lib/api/client'
import { endpoints } from '@/lib/api/endpoints'
import type {
  AcademicPeriod,
  Campus,
  ClassGroup,
  Course,
  Department,
  Faculty,
  LecturerCourseAssignment,
  ListParams,
  PaginatedResponse,
  Programme,
  StudentCourseEnrolment,
} from '../types'

async function list<T>(url: string, params?: ListParams): Promise<PaginatedResponse<T>> {
  const { data } = await apiClient.get<PaginatedResponse<T>>(url, { params })
  return data
}
async function getOne<T>(url: string): Promise<T> {
  const { data } = await apiClient.get<T>(url)
  return data
}
async function create<T>(url: string, payload: unknown): Promise<T> {
  const { data } = await apiClient.post<T>(url, payload)
  return data
}
async function update<T>(url: string, payload: unknown): Promise<T> {
  const { data } = await apiClient.patch<T>(url, payload)
  return data
}

export const academicsApi = {
  listCampuses: (params?: ListParams) => list<Campus>(endpoints.academics.campuses, params),
  getCampus: (id: number) => getOne<Campus>(`${endpoints.academics.campuses}${id}/`),
  createCampus: (p: Partial<Campus>) => create<Campus>(endpoints.academics.campuses, p),
  updateCampus: (id: number, p: Partial<Campus>) => update<Campus>(`${endpoints.academics.campuses}${id}/`, p),

  listFaculties: (params?: ListParams) => list<Faculty>(endpoints.academics.faculties, params),
  getFaculty: (id: number) => getOne<Faculty>(`${endpoints.academics.faculties}${id}/`),
  createFaculty: (p: Partial<Faculty>) => create<Faculty>(endpoints.academics.faculties, p),
  updateFaculty: (id: number, p: Partial<Faculty>) => update<Faculty>(`${endpoints.academics.faculties}${id}/`, p),

  listDepartments: (params?: ListParams) => list<Department>(endpoints.academics.departments, params),
  getDepartment: (id: number) => getOne<Department>(`${endpoints.academics.departments}${id}/`),
  createDepartment: (p: Partial<Department>) => create<Department>(endpoints.academics.departments, p),
  updateDepartment: (id: number, p: Partial<Department>) => update<Department>(`${endpoints.academics.departments}${id}/`, p),

  listProgrammes: (params?: ListParams) => list<Programme>(endpoints.academics.programmes, params),
  getProgramme: (id: number) => getOne<Programme>(`${endpoints.academics.programmes}${id}/`),
  createProgramme: (p: Partial<Programme>) => create<Programme>(endpoints.academics.programmes, p),
  updateProgramme: (id: number, p: Partial<Programme>) => update<Programme>(`${endpoints.academics.programmes}${id}/`, p),

  listAcademicPeriods: (params?: ListParams) => list<AcademicPeriod>(endpoints.academics.academicPeriods, params),
  getAcademicPeriod: (id: number) => getOne<AcademicPeriod>(`${endpoints.academics.academicPeriods}${id}/`),
  createAcademicPeriod: (p: Partial<AcademicPeriod>) => create<AcademicPeriod>(endpoints.academics.academicPeriods, p),
  updateAcademicPeriod: (id: number, p: Partial<AcademicPeriod>) => update<AcademicPeriod>(`${endpoints.academics.academicPeriods}${id}/`, p),

  listCourses: (params?: ListParams) => list<Course>(endpoints.academics.courses, params),
  getCourse: (id: number) => getOne<Course>(`${endpoints.academics.courses}${id}/`),
  createCourse: (p: Partial<Course>) => create<Course>(endpoints.academics.courses, p),
  updateCourse: (id: number, p: Partial<Course>) => update<Course>(`${endpoints.academics.courses}${id}/`, p),

  listClassGroups: (params?: ListParams) => list<ClassGroup>(endpoints.academics.classGroups, params),
  getClassGroup: (id: number) => getOne<ClassGroup>(`${endpoints.academics.classGroups}${id}/`),
  createClassGroup: (p: Partial<ClassGroup>) => create<ClassGroup>(endpoints.academics.classGroups, p),
  updateClassGroup: (id: number, p: Partial<ClassGroup>) => update<ClassGroup>(`${endpoints.academics.classGroups}${id}/`, p),

  listEnrolments: (params?: ListParams) => list<StudentCourseEnrolment>(endpoints.academics.enrolments, params),
  getEnrolment: (id: number) => getOne<StudentCourseEnrolment>(`${endpoints.academics.enrolments}${id}/`),
  createEnrolment: (p: Partial<StudentCourseEnrolment>) => create<StudentCourseEnrolment>(endpoints.academics.enrolments, p),
  updateEnrolment: (id: number, p: Partial<StudentCourseEnrolment>) => update<StudentCourseEnrolment>(`${endpoints.academics.enrolments}${id}/`, p),

  listLecturerAssignments: (params?: ListParams) => list<LecturerCourseAssignment>(endpoints.academics.lecturerAssignments, params),
  getLecturerAssignment: (id: number) => getOne<LecturerCourseAssignment>(`${endpoints.academics.lecturerAssignments}${id}/`),
  createLecturerAssignment: (p: Partial<LecturerCourseAssignment>) => create<LecturerCourseAssignment>(endpoints.academics.lecturerAssignments, p),
  updateLecturerAssignment: (id: number, p: Partial<LecturerCourseAssignment>) => update<LecturerCourseAssignment>(`${endpoints.academics.lecturerAssignments}${id}/`, p),
}
