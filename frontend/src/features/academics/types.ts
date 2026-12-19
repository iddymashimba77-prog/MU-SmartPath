export interface Campus {
  id: number
  name: string
  code: string
  address: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Faculty {
  id: number
  campus: number
  name: string
  code: string
  description: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Department {
  id: number
  faculty: number
  name: string
  code: string
  description: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Programme {
  id: number
  department: number
  name: string
  code: string
  description: string
  duration_years: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface AcademicPeriod {
  id: number
  name: string
  academic_year: string
  period_type: 'SEMESTER' | 'TRIMESTER' | 'QUARTER' | 'ANNUAL'
  start_date: string
  end_date: string
  is_current: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Course {
  id: number
  department: number
  name: string
  code: string
  description: string
  credit_units: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface ClassGroup {
  id: number
  programme: number
  academic_period: number
  name: string
  year_of_study: number
  group_code: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface StudentCourseEnrolment {
  id: number
  student: number
  course: number
  academic_period: number
  class_group: number
  enrolled_at: string
  is_active: boolean
}

export interface LecturerCourseAssignment {
  id: number
  lecturer: number
  course: number
  academic_period: number
  class_group: number
  assigned_at: string
  is_active: boolean
}

export type AcademicEntity =
  | Campus
  | Faculty
  | Department
  | Programme
  | AcademicPeriod
  | Course
  | ClassGroup
  | StudentCourseEnrolment
  | LecturerCourseAssignment

export interface PaginatedResponse<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export type ListParams = Record<string, string | number | boolean | undefined>
