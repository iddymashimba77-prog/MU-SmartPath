import { useQuery, useQueryClient } from '@tanstack/react-query'
import { academicsApi } from '../services/academicsApi'
import type { ListParams } from '../types'

export const academicsKeys = {
  campuses: (p?: ListParams) => ['academics', 'campuses', p] as const,
  faculties: (p?: ListParams) => ['academics', 'faculties', p] as const,
  departments: (p?: ListParams) => ['academics', 'departments', p] as const,
  programmes: (p?: ListParams) => ['academics', 'programmes', p] as const,
  periods: (p?: ListParams) => ['academics', 'periods', p] as const,
  courses: (p?: ListParams) => ['academics', 'courses', p] as const,
  classGroups: (p?: ListParams) => ['academics', 'class-groups', p] as const,
  enrolments: (p?: ListParams) => ['academics', 'enrolments', p] as const,
  assignments: (p?: ListParams) => ['academics', 'lecturer-assignments', p] as const,
}

export function useCampuses(params?: ListParams) {
  return useQuery({ queryKey: academicsKeys.campuses(params), queryFn: () => academicsApi.listCampuses(params) })
}
export function useFaculties(params?: ListParams) {
  return useQuery({ queryKey: academicsKeys.faculties(params), queryFn: () => academicsApi.listFaculties(params) })
}
export function useDepartments(params?: ListParams) {
  return useQuery({ queryKey: academicsKeys.departments(params), queryFn: () => academicsApi.listDepartments(params) })
}
export function useProgrammes(params?: ListParams) {
  return useQuery({ queryKey: academicsKeys.programmes(params), queryFn: () => academicsApi.listProgrammes(params) })
}
export function useAcademicPeriods(params?: ListParams) {
  return useQuery({ queryKey: academicsKeys.periods(params), queryFn: () => academicsApi.listAcademicPeriods(params) })
}
export function useCourses(params?: ListParams) {
  return useQuery({ queryKey: academicsKeys.courses(params), queryFn: () => academicsApi.listCourses(params) })
}
export function useClassGroups(params?: ListParams) {
  return useQuery({ queryKey: academicsKeys.classGroups(params), queryFn: () => academicsApi.listClassGroups(params) })
}
export function useEnrolments(params?: ListParams) {
  return useQuery({ queryKey: academicsKeys.enrolments(params), queryFn: () => academicsApi.listEnrolments(params) })
}
export function useLecturerAssignments(params?: ListParams) {
  return useQuery({ queryKey: academicsKeys.assignments(params), queryFn: () => academicsApi.listLecturerAssignments(params) })
}

export function useInvalidateAcademics() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['academics'] })
}
